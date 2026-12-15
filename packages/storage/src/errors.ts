/**
 * Codes of the errors that storage code throws. A thrown error means a programming or set-up
 * mistake, such as opening a store the inventory does not list. Problems in stored data are never
 * thrown: they are returned as results, so that the caller can keep the bytes and report them.
 */
export type StorageErrorCode =
  /** The store ID is not in the inventory, so the store cannot be opened. */
  | "unregistered-store"
  /** The inventory itself breaks a rule, such as two stores with one ID. */
  | "invalid-inventory"
  /** A record kind's definition breaks a rule, such as a gap in its migrations. */
  | "invalid-kind-definition"
  /** The kind catalogue has two definitions of one kind. */
  | "duplicate-kind"
  /** The store does not list this record kind, or the catalogue has no definition for it. */
  | "unregistered-kind"
  /** A profile-scoped store was opened without a profile ID, or an invalid one. */
  | "profile-required"
  /** A device-scoped store was opened with a profile ID. */
  | "profile-not-allowed"
  /** The Klisson version given as the writer is not a valid version string. */
  | "invalid-writer"
  /** A store that keeps opaque bytes only was opened as a record store. */
  | "not-a-record-store"
  /** Code passed a string that is not a record ID where one is needed. */
  | "invalid-record-id"
  /** Code tried to write a record that breaks the envelope rules. */
  | "invalid-record"
  /** A record's revision cannot grow any more. */
  | "revision-overflow";

/** An error with a stable code. The message is for developers; interfaces show the code. */
export class StorageError extends Error {
  override readonly name = "StorageError";

  constructor(
    readonly code: StorageErrorCode,
    message: string,
    readonly details: readonly string[] = [],
  ) {
    super(details.length > 0 ? `${message}\n- ${details.join("\n- ")}` : message);
  }
}
