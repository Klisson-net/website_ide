declare const idKind: unique symbol;

/**
 * Stable, opaque identifier of a project. It does not change when the project or its files are
 * renamed or moved.
 */
export type ProjectId = string & { readonly [idKind]: "ProjectId" };

/**
 * Stable, opaque identifier of a file within a project. It survives renames and moves, so
 * diagnostics, notebook cells and exercises can refer to a file whatever its current path.
 */
export type FileId = string & { readonly [idKind]: "FileId" };

/**
 * Stable, opaque identifier of a stored record or exchanged file (F-13), such as a settings record
 * or a progress backup. It is random, never a storage auto-increment number, so records from
 * different devices and exports never collide.
 */
export type RecordId = string & { readonly [idKind]: "RecordId" };

/**
 * Identifier of a local profile (F-13). All of a learner's data lives under a profile ID, even while
 * a device has only one profile, so that export, erase and shared classroom computers need no move.
 */
export type ProfileId = string & { readonly [idKind]: "ProfileId" };

/** A source of cryptographically strong random bytes, such as `globalThis.crypto`. */
export interface RandomSource {
  getRandomValues(array: Uint8Array<ArrayBuffer>): unknown;
}

const RANDOM_BYTES = 16;
const PROJECT_ID_PATTERN = /^prj_[0-9a-f]{32}$/;
const FILE_ID_PATTERN = /^fil_[0-9a-f]{32}$/;
const RECORD_ID_PATTERN = /^rec_[0-9a-f]{32}$/;
const PROFILE_ID_PATTERN = /^prf_[0-9a-f]{32}$/;

/** Creates a new project ID: `prj_` followed by 128 random bits in lowercase hexadecimal. */
export function createProjectId(random: RandomSource): ProjectId {
  return `prj_${randomHex(random)}` as ProjectId;
}

/** Creates a new file ID: `fil_` followed by 128 random bits in lowercase hexadecimal. */
export function createFileId(random: RandomSource): FileId {
  return `fil_${randomHex(random)}` as FileId;
}

/** Creates a new record ID: `rec_` followed by 128 random bits in lowercase hexadecimal. */
export function createRecordId(random: RandomSource): RecordId {
  return `rec_${randomHex(random)}` as RecordId;
}

/** Creates a new profile ID: `prf_` followed by 128 random bits in lowercase hexadecimal. */
export function createProfileId(random: RandomSource): ProfileId {
  return `prf_${randomHex(random)}` as ProfileId;
}

export function isProjectId(value: unknown): value is ProjectId {
  return typeof value === "string" && PROJECT_ID_PATTERN.test(value);
}

export function isFileId(value: unknown): value is FileId {
  return typeof value === "string" && FILE_ID_PATTERN.test(value);
}

export function isRecordId(value: unknown): value is RecordId {
  return typeof value === "string" && RECORD_ID_PATTERN.test(value);
}

export function isProfileId(value: unknown): value is ProfileId {
  return typeof value === "string" && PROFILE_ID_PATTERN.test(value);
}

function randomHex(random: RandomSource): string {
  const bytes = new Uint8Array(RANDOM_BYTES);
  random.getRandomValues(bytes);
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}
