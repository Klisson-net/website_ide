import { isProfileId, isRecordId, type ProfileId, type RecordId } from "@klisson/core";
import { StorageError } from "./errors";
import { escapePointer, findNonJson, isPlainObject, type JsonValue } from "./json";
import { encodeUtf8 } from "./utf8";
import { isKlissonVersion, type KlissonVersion } from "./version";

/** Value of the `format` field of every stored record and exchanged file. */
export const RECORD_FORMAT = "klisson-record";

/**
 * Version of the envelope layout itself. A record with a higher envelope version comes from a newer
 * Klisson; it is kept as it is and reported, never rewritten.
 */
export const ENVELOPE_VERSION = 0;

/** Kind IDs are lowercase, dotted and start with their owner: `ide.settings`, `academy.progress`. */
export const KIND_PATTERN = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/;
export const MAX_KIND_LENGTH = 64;

/**
 * The envelope that every record Klisson stores, and every file it exports, is written in.
 *
 * The first five fields (`format`, `envelope`, `kind`, `formatVersion`, `writer`) are frozen: every
 * later envelope version keeps them with the same meaning, so that any release can tell what a
 * record is, whether it can read it and which release wrote it, even when it cannot read the rest.
 */
export interface RecordEnvelope<B extends JsonValue = JsonValue> {
  readonly format: typeof RECORD_FORMAT;
  readonly envelope: typeof ENVELOPE_VERSION;
  /** What the body holds, such as `ide.settings`. Each kind has its own format versions. */
  readonly kind: string;
  /** Version of the kind's body format, from 0. */
  readonly formatVersion: number;
  /** Random stable ID, never a storage counter. */
  readonly id: RecordId;
  /** 1 for a new record, one more on every write. */
  readonly revision: number;
  /** The Klisson release that last wrote the record. */
  readonly writer: KlissonVersion;
  /** The local profile the record belongs to, or `null` for a device-wide record. */
  readonly profile: ProfileId | null;
  readonly body: B;
}

export type RecordIssueCode =
  | "invalid-utf8"
  | "invalid-json"
  | "not-an-object"
  | "unsupported-format"
  | "invalid-envelope-version"
  | "missing-field"
  | "unknown-field"
  | "invalid-kind"
  | "invalid-format-version"
  | "invalid-record-id"
  | "invalid-revision"
  | "invalid-writer"
  | "invalid-profile"
  | "invalid-body"
  | "migration-failed"
  | "wrong-store";

/** A problem found in a record. The message is for developers; interfaces show the code. */
export interface RecordIssue {
  readonly code: RecordIssueCode;
  readonly message: string;
  /** JSON Pointer (RFC 6901) to the value concerned, when there is one. */
  readonly pointer?: string;
}

/** The order in which fields are written. Changing it changes every record's bytes. */
const ENVELOPE_FIELDS = [
  "format",
  "envelope",
  "kind",
  "formatVersion",
  "id",
  "revision",
  "writer",
  "profile",
  "body",
] as const;

/** The frozen fields, as far as they could be read. */
export interface RecordHeader {
  readonly envelope: number;
  readonly kind: string | undefined;
  readonly formatVersion: number | undefined;
  readonly writer: KlissonVersion | undefined;
}

export type HeaderResult =
  | { readonly ok: true; readonly header: RecordHeader; readonly data: Record<string, unknown> }
  | { readonly ok: false; readonly issues: readonly RecordIssue[] };

/**
 * Reads the frozen fields of a parsed record. A record with a newer envelope version still
 * succeeds, so that the caller can report which release wrote it; its other fields are not
 * checked, because their meaning may have changed.
 */
export function readHeader(data: unknown): HeaderResult {
  if (!isPlainObject(data)) {
    return failure("not-an-object", "A record must be a JSON object.", "");
  }
  if (data["format"] !== RECORD_FORMAT) {
    return failure(
      "unsupported-format",
      `Expected "format": "${RECORD_FORMAT}"; this is not a Klisson record.`,
      "/format",
    );
  }
  const envelope = data["envelope"];
  if (!isVersionNumber(envelope)) {
    return failure(
      "invalid-envelope-version",
      "The envelope version must be a whole number from 0.",
      "/envelope",
    );
  }
  const { kind, formatVersion, writer } = data;
  return {
    ok: true,
    data,
    header: {
      envelope,
      kind: isKind(kind) ? kind : undefined,
      formatVersion: isVersionNumber(formatVersion) ? formatVersion : undefined,
      writer: isKlissonVersion(writer) ? writer : undefined,
    },
  };
}

/**
 * Checks every field of a record in the current envelope version, without looking inside the body
 * beyond checking that it is JSON. All problems are reported together. Unknown fields are rejected
 * rather than dropped, because the next save would lose them.
 */
export function checkEnvelope(data: Record<string, unknown>): readonly RecordIssue[] {
  const issues: RecordIssue[] = [];
  for (const field of ENVELOPE_FIELDS) {
    if (!(field in data)) {
      issues.push({
        code: "missing-field",
        message: `The record has no "${field}" field.`,
        pointer: `/${field}`,
      });
    }
  }
  for (const field of Object.keys(data)) {
    if (!(ENVELOPE_FIELDS as readonly string[]).includes(field)) {
      issues.push({
        code: "unknown-field",
        message: `Unknown field "${field}".`,
        pointer: `/${escapePointer(field)}`,
      });
    }
  }
  const { envelope, kind, formatVersion, id, revision, writer, profile, body } = data;
  if ("envelope" in data && envelope !== ENVELOPE_VERSION) {
    issues.push({
      code: "invalid-envelope-version",
      message: `This release writes envelope version ${String(ENVELOPE_VERSION)}.`,
      pointer: "/envelope",
    });
  }
  if ("kind" in data && !isKind(kind)) {
    issues.push({
      code: "invalid-kind",
      message: `The kind must be lowercase dotted words of at most ${String(MAX_KIND_LENGTH)} characters, such as "ide.settings".`,
      pointer: "/kind",
    });
  }
  if ("formatVersion" in data && !isVersionNumber(formatVersion)) {
    issues.push({
      code: "invalid-format-version",
      message: "The format version must be a whole number from 0.",
      pointer: "/formatVersion",
    });
  }
  if ("id" in data && !isRecordId(id)) {
    issues.push({
      code: "invalid-record-id",
      message: 'The record ID must be "rec_" followed by 32 lowercase hexadecimal digits.',
      pointer: "/id",
    });
  }
  if ("revision" in data && !isRevision(revision)) {
    issues.push({
      code: "invalid-revision",
      message: "The revision must be a whole number from 1.",
      pointer: "/revision",
    });
  }
  if ("writer" in data && !isKlissonVersion(writer)) {
    issues.push({
      code: "invalid-writer",
      message: "The writer must be a Klisson version such as 1.2.0.",
      pointer: "/writer",
    });
  }
  if ("profile" in data && profile !== null && !isProfileId(profile)) {
    issues.push({
      code: "invalid-profile",
      message: 'The profile must be null or "prf_" followed by 32 lowercase hexadecimal digits.',
      pointer: "/profile",
    });
  }
  if ("body" in data) {
    const at = findNonJson(body, "/body");
    if (at !== undefined) {
      issues.push({ code: "invalid-body", message: "The body is not plain JSON.", pointer: at });
    }
  }
  return issues;
}

/**
 * Writes a record deterministically: fixed field order, two-space indentation, a final newline and
 * UTF-8 without a byte-order mark. Writing an unchanged record reproduces the same bytes.
 *
 * Throws a `StorageError` with code `invalid-record` if the envelope breaks a rule, so that a
 * programming mistake can never store a record that the next release would refuse.
 */
export function encodeRecord(record: RecordEnvelope): Uint8Array {
  const ordered: Record<string, unknown> = {};
  for (const field of ENVELOPE_FIELDS) {
    ordered[field] = record[field];
  }
  // A caller may pass an object with extra fields; they are not written, but they are reported.
  const issues = checkEnvelope({ ...record, ...ordered });
  if (issues.length > 0) {
    throw new StorageError(
      "invalid-record",
      "Refusing to write a record that breaks the envelope rules.",
      issues.map((issue) => `${issue.pointer ?? ""}: ${issue.message}`),
    );
  }
  return encodeUtf8(`${JSON.stringify(ordered, null, 2)}\n`);
}

export function isKind(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_KIND_LENGTH && KIND_PATTERN.test(value);
}

export function isVersionNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function failure(code: RecordIssueCode, message: string, pointer: string): HeaderResult {
  return { ok: false, issues: [{ code, message, pointer }] };
}
