import type { StoreDescriptor } from "./inventory";
import { bytesEqual } from "./utf8";

/**
 * The few operations a record store needs from a platform store. An adapter implements it for
 * IndexedDB or the origin private file system (IDE-21), or for the desktop host's files.
 *
 * Keys are strings made of `/`-separated parts; each adapter maps them to its own names.
 */
export interface StorageBackend {
  /** The bytes stored under `key`, or `undefined` if there are none. */
  read(key: string): Promise<Uint8Array | undefined>;
  /** Every key that starts with `prefix`, in code-unit order. */
  list(prefix: string): Promise<readonly string[]>;
  /**
   * Replaces the bytes under `key` with `next` (or removes the key if `next` is `undefined`), but
   * only if they still equal `expected` (or the key is absent, if `expected` is `undefined`).
   * Returns whether it did.
   *
   * The comparison and the write form one atomic step: another tab or worker sees either the old
   * bytes or the new ones, never a mix, and two concurrent swaps from the same bytes cannot both
   * succeed. IndexedDB gets this from one read-write transaction, the origin private file system
   * from a Web Lock held around the read and the write.
   *
   * Record stores keep working even if a crash breaks this promise and leaves a key half-written:
   * their migration journal restores the original bytes.
   */
  swap(
    key: string,
    expected: Uint8Array | undefined,
    next: Uint8Array | undefined,
  ): Promise<boolean>;
}

/**
 * Gives the backend of a registered store. Record stores obtain their backend only through this,
 * with the store's inventory entry, so platform storage is never opened for an unregistered store.
 */
export type BackendProvider = (store: StoreDescriptor) => StorageBackend;

/** A backend in memory, for tests and for stores whose retention is `session`. */
export interface MemoryBackend extends StorageBackend {
  /** A copy of every key and its bytes, in key order. */
  entries(): [string, Uint8Array][];
}

export function memoryBackend(initial: Iterable<[string, Uint8Array]> = []): MemoryBackend {
  const data = new Map<string, Uint8Array>();
  for (const [key, bytes] of initial) {
    data.set(key, bytes.slice());
  }
  return {
    read(key) {
      return Promise.resolve(data.get(key)?.slice());
    },
    list(prefix) {
      return Promise.resolve([...data.keys()].filter((key) => key.startsWith(prefix)).sort());
    },
    swap(key, expected, next) {
      const current = data.get(key);
      const matches =
        current === undefined || expected === undefined
          ? current === expected
          : bytesEqual(current, expected);
      if (!matches) {
        return Promise.resolve(false);
      }
      if (next === undefined) {
        data.delete(key);
      } else {
        data.set(key, next.slice());
      }
      return Promise.resolve(true);
    },
    entries() {
      return [...data.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, bytes]) => [key, bytes.slice()]);
    },
  };
}
