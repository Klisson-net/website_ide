import { createRecordId, isProfileId, isRecordId } from "@klisson/core";
import type { ProfileId, RandomSource, RecordId } from "@klisson/core";
import type { BackendProvider, StorageBackend } from "./backend";
import { encodeRecord, type RecordEnvelope, type RecordIssue } from "./envelope";
import { StorageError } from "./errors";
import type { JsonValue } from "./json";
import { findNonJson } from "./json";
import {
  decodeRecord,
  type DecodedRecord,
  type KindCatalogue,
  type ReadOnlyRecord,
  type RecordKind,
} from "./kinds";
import type { StoreDescriptor, StoreInventory } from "./inventory";
import { bytesEqual } from "./utf8";
import { isKlissonVersion, type KlissonVersion } from "./version";

export interface RecordStoreOptions {
  /** The data inventory; the store must be listed in it. */
  readonly inventory: StoreInventory;
  /** ID of the store to open, such as `ide.settings`. */
  readonly store: string;
  /** Opens the platform store for a registered entry. */
  readonly backends: BackendProvider;
  /** The record kinds this release knows. Must define every kind the store lists. */
  readonly catalogue: KindCatalogue;
  /** This release's Klisson version, written into every record it writes. */
  readonly writer: string;
  /** The local profile, for a profile-scoped store; none for a device-scoped one. */
  readonly profile?: ProfileId;
  /** Source of new record IDs, such as `globalThis.crypto`. */
  readonly random: RandomSource;
}

/** A record that cannot be opened for writing, with its stored bytes, untouched. */
export type ReadOnlyResult = ReadOnlyRecord & { readonly bytes: Uint8Array };

export type ReadResult =
  | {
      readonly status: "ok";
      readonly record: RecordEnvelope;
      /** The format version it had before this read migrated it, if it did. */
      readonly migratedFrom?: number;
    }
  | { readonly status: "missing" }
  /** The record kept changing while this release tried to migrate it. Try again later. */
  | { readonly status: "conflict" }
  | ReadOnlyResult;

export type WriteResult =
  | { readonly status: "ok"; readonly record: RecordEnvelope }
  | { readonly status: "missing" }
  /**
   * Someone else wrote the record since the caller read it, such as another tab. Nothing was
   * written. `revision` is the stored revision, when it could be read.
   */
  | { readonly status: "conflict"; readonly revision?: number }
  /** The new body is not valid for its kind. Nothing was written. */
  | { readonly status: "invalid-body"; readonly issues: readonly RecordIssue[] }
  | ReadOnlyResult;

export interface MigrationReport {
  /** Records already in their current format. */
  readonly current: readonly RecordId[];
  /** Records this run migrated and committed. */
  readonly migrated: readonly {
    readonly id: RecordId;
    readonly from: number;
    readonly to: number;
  }[];
  /** Records kept as they are, with the reason. Their bytes were not changed. */
  readonly readOnly: readonly (ReadOnlyRecord & { readonly id: RecordId })[];
  /** Records that kept changing during the run. */
  readonly busy: readonly RecordId[];
  /** Keys under this store's namespace that are not records or journals of this store. */
  readonly unexpectedKeys: readonly string[];
}

/** The records of one registered store, for one profile or for the device. */
export interface RecordStore {
  readonly descriptor: StoreDescriptor;
  readonly profile: ProfileId | null;
  /** Stores a new record with a new random ID and revision 1. */
  create<B extends JsonValue>(kind: RecordKind<B>, body: B): Promise<WriteResult>;
  /**
   * Reads a record. An older one is migrated and committed first, through a journal that keeps
   * its original bytes until the migrated copy is in place.
   */
  read(id: RecordId): Promise<ReadResult>;
  /** Replaces a record's body if its revision is still `expectedRevision`. */
  update(id: RecordId, expectedRevision: number, body: JsonValue): Promise<WriteResult>;
  /** Removes a record if its revision is still `expectedRevision`. */
  remove(id: RecordId, expectedRevision: number): Promise<WriteResult>;
  /** IDs of the stored records, in key order. */
  list(): Promise<RecordId[]>;
  /** Finishes or undoes any migration a crash interrupted, without migrating anything else. */
  recover(): Promise<void>;
  /** Migrates every record that needs it and reports each one. */
  migrateAll(): Promise<MigrationReport>;
}

/** How often a read retries a migration that lost a race with another writer. */
const MIGRATION_ATTEMPTS = 3;
/** How often `create` draws a new ID after an (astronomically unlikely) collision. */
const CREATE_ATTEMPTS = 3;

/**
 * Opens a store listed in the inventory. Throws a `StorageError` if the store is not registered
 * (`unregistered-store`), holds no records (`not-a-record-store`), lists a kind the catalogue does
 * not define (`unregistered-kind`), is opened with the wrong profile (`profile-required`,
 * `profile-not-allowed`) or if the writer is not a version (`invalid-writer`).
 */
export function openRecordStore(options: RecordStoreOptions): RecordStore {
  const descriptor = options.inventory.require(options.store);
  if (descriptor.kinds.length === 0) {
    throw new StorageError(
      "not-a-record-store",
      `Store "${descriptor.id}" holds no record kinds, only opaque bytes.`,
    );
  }
  const missing = descriptor.kinds.filter((kind) => options.catalogue.get(kind) === undefined);
  if (missing.length > 0) {
    throw new StorageError(
      "unregistered-kind",
      `Store "${descriptor.id}" lists record kinds that this release does not define.`,
      missing,
    );
  }
  if (!isKlissonVersion(options.writer)) {
    throw new StorageError(
      "invalid-writer",
      `"${options.writer}" is not a Klisson version such as 1.2.0.`,
    );
  }
  let profile: ProfileId | null = null;
  if (descriptor.scope === "profile") {
    if (!isProfileId(options.profile)) {
      throw new StorageError(
        "profile-required",
        `Store "${descriptor.id}" belongs to a profile; open it with a valid profile ID.`,
      );
    }
    profile = options.profile;
  } else if (options.profile !== undefined) {
    throw new StorageError(
      "profile-not-allowed",
      `Store "${descriptor.id}" is shared by the whole device; open it without a profile ID.`,
    );
  }
  return new BackedRecordStore(
    descriptor,
    profile,
    options.backends(descriptor),
    options.catalogue,
    options.writer,
    options.random,
  );
}

type Loaded =
  | {
      readonly status: "ok";
      readonly record: RecordEnvelope;
      readonly bytes: Uint8Array;
      readonly migratedFrom?: number;
    }
  | { readonly status: "missing" }
  | { readonly status: "conflict" }
  | ReadOnlyResult;

class BackedRecordStore implements RecordStore {
  private readonly namespace: string;

  constructor(
    readonly descriptor: StoreDescriptor,
    readonly profile: ProfileId | null,
    private readonly backend: StorageBackend,
    private readonly catalogue: KindCatalogue,
    private readonly writer: KlissonVersion,
    private readonly random: RandomSource,
  ) {
    // Every key of a profile-scoped store starts with its profile, so that one profile's data can
    // be listed, exported or erased by prefix alone.
    this.namespace = profile === null ? "device/" : `profiles/${profile}/`;
  }

  async create<B extends JsonValue>(kind: RecordKind<B>, body: B): Promise<WriteResult> {
    this.requireKind(kind);
    const issues = bodyIssues(kind, body);
    if (issues.length > 0) {
      return { status: "invalid-body", issues };
    }
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt += 1) {
      const record: RecordEnvelope = {
        format: "klisson-record",
        envelope: 0,
        kind: kind.kind,
        formatVersion: kind.formatVersion,
        id: createRecordId(this.random),
        revision: 1,
        writer: this.writer,
        profile: this.profile,
        body,
      };
      if (await this.backend.swap(this.recordKey(record.id), undefined, encodeRecord(record))) {
        return { status: "ok", record };
      }
    }
    return { status: "conflict" };
  }

  async read(id: RecordId): Promise<ReadResult> {
    const loaded = await this.load(id);
    if (loaded.status !== "ok") {
      return loaded;
    }
    const { record, migratedFrom } = loaded;
    return migratedFrom === undefined
      ? { status: "ok", record }
      : { status: "ok", record, migratedFrom };
  }

  async update(id: RecordId, expectedRevision: number, body: JsonValue): Promise<WriteResult> {
    const loaded = await this.load(id);
    if (loaded.status !== "ok") {
      return loaded;
    }
    const { record, bytes } = loaded;
    if (record.revision !== expectedRevision) {
      return { status: "conflict", revision: record.revision };
    }
    const kind = this.catalogue.get(record.kind);
    if (kind === undefined) {
      // load() only returns "ok" for kinds the catalogue defines.
      throw new StorageError("unregistered-kind", `Record kind "${record.kind}" is not defined.`);
    }
    const issues = bodyIssues(kind, body);
    if (issues.length > 0) {
      return { status: "invalid-body", issues };
    }
    const next: RecordEnvelope = {
      ...record,
      revision: nextRevision(record),
      writer: this.writer,
      body,
    };
    return (await this.backend.swap(this.recordKey(id), bytes, encodeRecord(next)))
      ? { status: "ok", record: next }
      : { status: "conflict" };
  }

  async remove(id: RecordId, expectedRevision: number): Promise<WriteResult> {
    const loaded = await this.load(id);
    if (loaded.status !== "ok") {
      return loaded;
    }
    if (loaded.record.revision !== expectedRevision) {
      return { status: "conflict", revision: loaded.record.revision };
    }
    return (await this.backend.swap(this.recordKey(id), loaded.bytes, undefined))
      ? { status: "ok", record: loaded.record }
      : { status: "conflict" };
  }

  async list(): Promise<RecordId[]> {
    const prefix = this.recordKey("");
    return (await this.backend.list(prefix))
      .map((key) => key.slice(prefix.length))
      .filter((id) => isRecordId(id));
  }

  async recover(): Promise<void> {
    const prefix = this.journalKey("");
    for (const key of await this.backend.list(prefix)) {
      const id = key.slice(prefix.length);
      if (isRecordId(id)) {
        await this.recoverJournal(id);
      }
    }
  }

  async migrateAll(): Promise<MigrationReport> {
    await this.recover();
    const current: RecordId[] = [];
    const migrated: { id: RecordId; from: number; to: number }[] = [];
    const readOnly: (ReadOnlyRecord & { id: RecordId })[] = [];
    const busy: RecordId[] = [];
    for (const id of await this.list()) {
      const loaded = await this.load(id);
      switch (loaded.status) {
        case "ok":
          if (loaded.migratedFrom === undefined) {
            current.push(id);
          } else {
            migrated.push({ id, from: loaded.migratedFrom, to: loaded.record.formatVersion });
          }
          break;
        case "missing":
          // Removed by someone else since the listing.
          break;
        case "conflict":
          busy.push(id);
          break;
        default:
          readOnly.push({ ...withoutBytes(loaded), id });
      }
    }
    const records = this.recordKey("");
    const journals = this.journalKey("");
    const unexpectedKeys = (await this.backend.list(this.namespace)).filter(
      (key) =>
        !(key.startsWith(records) && isRecordId(key.slice(records.length))) &&
        !(key.startsWith(journals) && isRecordId(key.slice(journals.length))),
    );
    return { current, migrated, readOnly, busy, unexpectedKeys };
  }

  /** Reads, recovers and, if needed, migrates one record. */
  private async load(id: RecordId): Promise<Loaded> {
    // The ID becomes part of a platform key, so nothing else, such as "../x", may get that far.
    if (!isRecordId(id)) {
      throw new StorageError("invalid-record-id", `${JSON.stringify(id)} is not a record ID.`);
    }
    for (let attempt = 0; attempt < MIGRATION_ATTEMPTS; attempt += 1) {
      await this.recoverJournal(id);
      const bytes = await this.backend.read(this.recordKey(id));
      if (bytes === undefined) {
        return { status: "missing" };
      }
      const decoded = this.placed(decodeRecord(bytes, this.catalogue), id);
      if (decoded.status === "current") {
        return { status: "ok", record: decoded.record, bytes };
      }
      if (decoded.status !== "older") {
        return { ...decoded, bytes };
      }
      const record: RecordEnvelope = {
        ...decoded.record,
        revision: nextRevision(decoded.record),
        writer: this.writer,
      };
      const next = encodeRecord(record);
      if (await this.commitMigration(id, bytes, next)) {
        return { status: "ok", record, bytes: next, migratedFrom: decoded.from };
      }
    }
    return { status: "conflict" };
  }

  /**
   * Replaces `original` with `migrated` so that the original bytes exist, at every moment, either
   * under the record's key or in its journal, until the migrated copy is in place:
   *
   * 1. copy the original bytes into the journal;
   * 2. swap the record from the original bytes to the migrated ones;
   * 3. remove the journal.
   *
   * A crash after step 1 leaves the journal for `recoverJournal` to finish or undo.
   */
  private async commitMigration(
    id: RecordId,
    original: Uint8Array,
    migrated: Uint8Array,
  ): Promise<boolean> {
    const journal = this.journalKey(id);
    if (!(await this.backend.swap(journal, undefined, original))) {
      // Another writer is migrating this record; the next attempt recovers or sees its result.
      return false;
    }
    const committed = await this.backend.swap(this.recordKey(id), original, migrated);
    await this.backend.swap(journal, original, undefined);
    return committed;
  }

  /**
   * Finishes a migration that a crash interrupted. The journal holds the original bytes:
   *
   * - no record: the record was lost mid-write, so the original is put back;
   * - a record that is not valid: a write was torn, so the original is put back;
   * - the original itself, or any valid record: nothing to restore.
   *
   * The journal is removed only after that, so the original is never lost.
   */
  private async recoverJournal(id: RecordId): Promise<void> {
    const journalKey = this.journalKey(id);
    const journal = await this.backend.read(journalKey);
    if (journal === undefined) {
      return;
    }
    const recordKey = this.recordKey(id);
    const current = await this.backend.read(recordKey);
    if (current === undefined) {
      await this.backend.swap(recordKey, undefined, journal);
    } else if (
      !bytesEqual(current, journal) &&
      decodeRecord(current, this.catalogue).status === "invalid"
    ) {
      await this.backend.swap(recordKey, current, journal);
    }
    await this.backend.swap(journalKey, journal, undefined);
  }

  /** Checks that a decoded record belongs under this key, profile and store. */
  private placed(decoded: DecodedRecord, id: RecordId): DecodedRecord {
    if (decoded.status !== "current" && decoded.status !== "older") {
      return decoded;
    }
    const { record } = decoded;
    const problems: RecordIssue[] = [];
    if (record.id !== id) {
      problems.push({
        code: "wrong-store",
        message: `The record says its ID is ${record.id}, but it is stored as ${id}.`,
        pointer: "/id",
      });
    }
    if (record.profile !== this.profile) {
      problems.push({
        code: "wrong-store",
        message: `The record belongs to profile ${String(record.profile)}, not to ${String(this.profile)}.`,
        pointer: "/profile",
      });
    }
    if (!this.descriptor.kinds.includes(record.kind)) {
      problems.push({
        code: "wrong-store",
        message: `Store "${this.descriptor.id}" does not hold "${record.kind}" records.`,
        pointer: "/kind",
      });
    }
    return problems.length === 0
      ? decoded
      : {
          status: "invalid",
          kind: record.kind,
          formatVersion: record.formatVersion,
          writer: record.writer,
          issues: problems,
        };
  }

  private requireKind(kind: RecordKind): void {
    if (!this.descriptor.kinds.includes(kind.kind) || this.catalogue.get(kind.kind) !== kind) {
      throw new StorageError(
        "unregistered-kind",
        `Store "${this.descriptor.id}" does not hold "${kind.kind}" records of this definition.`,
      );
    }
  }

  private recordKey(id: string): string {
    return `${this.namespace}records/${id}`;
  }

  private journalKey(id: string): string {
    return `${this.namespace}journal/${id}`;
  }
}

function bodyIssues(kind: RecordKind, body: JsonValue): readonly RecordIssue[] {
  const at = findNonJson(body, "/body");
  if (at !== undefined) {
    return [{ code: "invalid-body", message: "The body is not plain JSON.", pointer: at }];
  }
  return kind.check(body).map((issue) => ({ ...issue, pointer: `/body${issue.pointer ?? ""}` }));
}

/** The report part of a read-only result, without its bytes. */
function withoutBytes(result: ReadOnlyResult): ReadOnlyRecord {
  const { status, kind, formatVersion, writer, issues } = result;
  return {
    status,
    ...(kind === undefined ? {} : { kind }),
    ...(formatVersion === undefined ? {} : { formatVersion }),
    ...(writer === undefined ? {} : { writer }),
    issues,
  };
}

function nextRevision(record: RecordEnvelope): number {
  if (record.revision >= Number.MAX_SAFE_INTEGER) {
    throw new StorageError(
      "revision-overflow",
      `Record ${record.id} has reached the highest revision.`,
    );
  }
  return record.revision + 1;
}
