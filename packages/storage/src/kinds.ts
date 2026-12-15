import {
  checkEnvelope,
  ENVELOPE_VERSION,
  isKind,
  isVersionNumber,
  readHeader,
  type RecordEnvelope,
  type RecordIssue,
} from "./envelope";
import { StorageError } from "./errors";
import { findNonJson, type JsonValue } from "./json";
import { decodeUtf8 } from "./utf8";
import type { KlissonVersion } from "./version";

/** Turns a body of format version `from` into a body of version `from + 1`. */
export interface RecordMigration {
  readonly from: number;
  /**
   * Must be pure and synchronous. It receives a freshly parsed copy that it may change, and the
   * stored bytes stay untouched until the whole migrated record has been checked and committed.
   * Throwing reports the record as `migration-failed` and leaves it as it is.
   */
  readonly migrate: (body: JsonValue) => JsonValue;
}

declare const bodyType: unique symbol;

/** What a record kind's body looks like, in its current version, and how older versions migrate. */
export interface RecordKind<B extends JsonValue = JsonValue> {
  readonly kind: string;
  /** The version this release writes. */
  readonly formatVersion: number;
  /** The oldest version this release can still migrate; older records are kept, not opened. */
  readonly oldestSupported: number;
  /** One migration for each version from `oldestSupported` to `formatVersion - 1`, in order. */
  readonly migrations: readonly RecordMigration[];
  /**
   * Checks a body of the current version. Returns no issue if it is valid, which makes it a `B`.
   * Issue pointers are relative to the body: `""` is the body itself, `/name` one of its fields.
   */
  readonly check: (body: JsonValue) => readonly RecordIssue[];
  /** Type only: the body type that `check` accepts. Never set. */
  readonly [bodyType]?: B;
}

export interface RecordKindDefinition {
  readonly kind: string;
  readonly formatVersion: number;
  readonly oldestSupported?: number;
  readonly migrations?: readonly RecordMigration[];
  /** Checks a body of the current version; see `RecordKind.check`. */
  readonly check: (body: JsonValue) => readonly RecordIssue[];
}

/**
 * Defines a record kind after checking that its migrations form one unbroken chain from the oldest
 * supported version to the current one. Throws a `StorageError` with code
 * `invalid-kind-definition` otherwise, so that a release cannot ship with a gap.
 */
export function defineRecordKind<B extends JsonValue>(
  definition: RecordKindDefinition,
): RecordKind<B> {
  const { kind, formatVersion, oldestSupported = 0, migrations = [], check } = definition;
  const problems: string[] = [];
  if (!isKind(kind)) {
    problems.push(`${JSON.stringify(kind)} is not a valid kind ID.`);
  }
  if (!isVersionNumber(formatVersion)) {
    problems.push("The format version must be a whole number from 0.");
  }
  if (!isVersionNumber(oldestSupported) || oldestSupported > formatVersion) {
    problems.push("The oldest supported version must be from 0 up to the format version.");
  }
  const expected = Array.from(
    { length: Math.max(0, formatVersion - oldestSupported) },
    (_, index) => oldestSupported + index,
  );
  const actual = migrations.map((migration) => migration.from);
  if (actual.length !== expected.length || actual.some((from, index) => from !== expected[index])) {
    problems.push(
      `Expected migrations from versions [${expected.join(", ")}] in order, found [${actual.join(", ")}].`,
    );
  }
  if (problems.length > 0) {
    throw new StorageError(
      "invalid-kind-definition",
      `Record kind "${kind}" is not valid.`,
      problems,
    );
  }
  return Object.freeze({
    kind,
    formatVersion,
    oldestSupported,
    migrations: Object.freeze([...migrations]),
    check,
  });
}

/** The record kinds one release knows. */
export interface KindCatalogue {
  readonly kinds: readonly RecordKind[];
  get(kind: string): RecordKind | undefined;
}

/** Throws a `StorageError` with code `duplicate-kind` if a kind appears twice. */
export function defineKindCatalogue(kinds: readonly RecordKind[]): KindCatalogue {
  const byKind = new Map<string, RecordKind>();
  for (const definition of kinds) {
    if (byKind.has(definition.kind)) {
      throw new StorageError(
        "duplicate-kind",
        `Record kind "${definition.kind}" is defined twice.`,
      );
    }
    byKind.set(definition.kind, definition);
  }
  return Object.freeze({
    kinds: Object.freeze([...kinds]),
    get: (kind: string) => byKind.get(kind),
  });
}

/** Why a record cannot be opened for writing. Its bytes are always kept as they are. */
export type ReadOnlyReason =
  /** Written by a newer release: a higher envelope or kind format version. */
  | "newer"
  /** A kind this release does not know, probably added by a newer release. */
  | "unknown-kind"
  /** Older than the oldest version this release can migrate. */
  | "unsupported-old"
  /** Damaged or not a valid record. */
  | "invalid"
  /** A migration threw or produced a body that its kind rejects. */
  | "migration-failed";

/** What a release can tell about a record that it cannot open. */
export interface ReadOnlyRecord {
  readonly status: ReadOnlyReason;
  readonly kind?: string;
  readonly formatVersion?: number;
  /** The release that wrote it, so that a message can say which one is needed. */
  readonly writer?: KlissonVersion;
  readonly issues: readonly RecordIssue[];
}

export type DecodedRecord =
  | { readonly status: "current"; readonly record: RecordEnvelope }
  /**
   * An older record, migrated in memory to the current format version. Its revision and writer are
   * still those of the stored record: a store that commits the migration bumps them.
   */
  | { readonly status: "older"; readonly record: RecordEnvelope; readonly from: number }
  | ReadOnlyRecord;

/**
 * Decodes a stored record or an exchanged file and, when it is older, migrates it in memory.
 * Never throws for bad data and never changes `bytes`.
 */
export function decodeRecord(bytes: Uint8Array, catalogue: KindCatalogue): DecodedRecord {
  const text = decodeUtf8(bytes);
  if (text === undefined) {
    return invalid({ code: "invalid-utf8", message: "The record is not valid UTF-8." });
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return invalid({ code: "invalid-json", message: `The record is not valid JSON: ${detail}` });
  }
  const read = readHeader(data);
  if (!read.ok) {
    return { status: "invalid", issues: read.issues };
  }
  const { header } = read;
  const known = {
    ...(header.kind === undefined ? {} : { kind: header.kind }),
    ...(header.formatVersion === undefined ? {} : { formatVersion: header.formatVersion }),
    ...(header.writer === undefined ? {} : { writer: header.writer }),
  };
  if (header.envelope > ENVELOPE_VERSION) {
    return {
      status: "newer",
      ...known,
      issues: [
        {
          code: "invalid-envelope-version",
          message: `Envelope version ${String(header.envelope)} is newer than this release reads (${String(ENVELOPE_VERSION)}).`,
          pointer: "/envelope",
        },
      ],
    };
  }

  const envelopeIssues = checkEnvelope(read.data);
  if (header.kind === undefined || header.formatVersion === undefined) {
    return { status: "invalid", ...known, issues: envelopeIssues };
  }
  const definition = catalogue.get(header.kind);
  if (definition === undefined) {
    return {
      status: "unknown-kind",
      ...known,
      issues: [
        {
          code: "invalid-kind",
          message: `This release does not know record kind "${header.kind}".`,
          pointer: "/kind",
        },
      ],
    };
  }
  if (header.formatVersion > definition.formatVersion) {
    return {
      status: "newer",
      ...known,
      issues: [
        {
          code: "invalid-format-version",
          message: `Format version ${String(header.formatVersion)} of "${header.kind}" is newer than this release reads (${String(definition.formatVersion)}).`,
          pointer: "/formatVersion",
        },
      ],
    };
  }
  if (header.formatVersion < definition.oldestSupported) {
    return {
      status: "unsupported-old",
      ...known,
      issues: [
        {
          code: "invalid-format-version",
          message: `Format version ${String(header.formatVersion)} of "${header.kind}" is older than this release can migrate (${String(definition.oldestSupported)}).`,
          pointer: "/formatVersion",
        },
      ],
    };
  }
  if (envelopeIssues.length > 0) {
    return { status: "invalid", ...known, issues: envelopeIssues };
  }

  // The envelope is valid, so every field has its declared type.
  const stored = read.data as unknown as RecordEnvelope;
  if (header.formatVersion === definition.formatVersion) {
    const bodyIssues = definition.check(stored.body).map((issue) => underBody(issue));
    return bodyIssues.length > 0
      ? { status: "invalid", ...known, issues: bodyIssues }
      : { status: "current", record: stored };
  }

  const migrated = migrateBody(stored.body, header.formatVersion, definition);
  if (!migrated.ok) {
    return { status: "migration-failed", ...known, issues: migrated.issues };
  }
  return {
    status: "older",
    from: header.formatVersion,
    record: { ...stored, formatVersion: definition.formatVersion, body: migrated.body },
  };
}

type MigrationResult =
  | { readonly ok: true; readonly body: JsonValue }
  | { readonly ok: false; readonly issues: readonly RecordIssue[] };

function migrateBody(body: JsonValue, from: number, definition: RecordKind): MigrationResult {
  let current = body;
  for (const migration of definition.migrations) {
    if (migration.from < from) {
      continue;
    }
    try {
      current = migration.migrate(current);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return failed(`The migration from version ${String(migration.from)} threw: ${detail}`);
    }
    const at = findNonJson(current, "/body");
    if (at !== undefined) {
      return failed(
        `The migration from version ${String(migration.from)} produced a body that is not plain JSON at ${at}.`,
      );
    }
  }
  const issues = definition.check(current);
  if (issues.length > 0) {
    return {
      ok: false,
      issues: issues.map((issue) =>
        underBody({
          ...issue,
          code: "migration-failed",
          message: `The migrated body is not valid: ${issue.message}`,
        }),
      ),
    };
  }
  return { ok: true, body: current };
}

function failed(message: string): MigrationResult {
  return { ok: false, issues: [{ code: "migration-failed", message, pointer: "/body" }] };
}

function underBody(issue: RecordIssue): RecordIssue {
  return { ...issue, pointer: `/body${issue.pointer ?? ""}` };
}

function invalid(issue: RecordIssue): DecodedRecord {
  return { status: "invalid", issues: [issue] };
}
