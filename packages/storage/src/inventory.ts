import { isKind } from "./envelope";
import { StorageError } from "./errors";

/** Where a store lives. Each value maps to one platform storage API. */
export type StoreLocation =
  /** IndexedDB database named `name`. */
  | "indexeddb"
  /** Origin private file system folder named `name`. */
  | "opfs"
  /** Cache Storage cache named `name`. */
  | "cache-storage"
  /** Web Storage (the browser's local storage), keys starting with `name`. */
  | "local-storage"
  /** Memory only, gone when the page or worker ends. */
  | "memory";

/**
 * - `user-data`: something the learner made or chose. Export-everything includes it, and it is
 *   removed only by an explicit erase.
 * - `cache`: a replaceable copy of something that can be fetched or rebuilt. Losing it costs time,
 *   never work.
 */
export type StoreContent = "user-data" | "cache";

/**
 * - `device`: shared by everyone using this browser or computer, such as downloaded toolchains or
 *   the window layout.
 * - `profile`: belongs to one local profile. Keys start with the profile ID, so that one profile's
 *   data can be exported or erased without touching another's.
 */
export type StoreScope = "device" | "profile";

/**
 * How long the data is meant to stay. This is Klisson's policy; a browser may still evict
 * non-persistent storage under pressure, which IDE-16 reports.
 *
 * - `until-erased`: kept until the learner erases it.
 * - `until-evicted`: may be dropped by the browser or by Klisson at any time.
 * - `session`: gone when the page or worker ends.
 */
export type StoreRetention = "until-erased" | "until-evicted" | "session";

/** One entry of the data inventory: a place where Klisson keeps data. */
export interface StoreDescriptor {
  /** Stable ID, dotted lowercase with its owner first, such as `toolchain.bundles`. */
  readonly id: string;
  /**
   * The name the platform knows it by: database, folder or cache name, or key prefix. It starts
   * with `klisson`, so that Klisson's stores can be told apart from those of other apps on the
   * same origin.
   */
  readonly name: string;
  readonly location: StoreLocation;
  readonly content: StoreContent;
  readonly scope: StoreScope;
  readonly retention: StoreRetention;
  /** The record kinds this store holds, each in the shared envelope. Each kind has one store. */
  readonly kinds: readonly string[];
  /**
   * Whether the store also holds bytes that are not records: verified toolchain files, or the
   * contents of a project's files that a record lists. A store must hold records, bytes or both.
   */
  readonly opaqueBytes: boolean;
}

/** The registry of every store. Code opens a store only through its entry here. */
export interface StoreInventory {
  readonly stores: readonly StoreDescriptor[];
  get(id: string): StoreDescriptor | undefined;
  /** Throws a `StorageError` with code `unregistered-store` if the store is not listed. */
  require(id: string): StoreDescriptor;
  /** The store that holds a record kind, if any. */
  storeOf(kind: string): StoreDescriptor | undefined;
}

const NAME_PATTERN = /^klisson[A-Za-z0-9._-]{0,64}$/;

const LOCATIONS: readonly StoreLocation[] = [
  "indexeddb",
  "opfs",
  "cache-storage",
  "local-storage",
  "memory",
];
const CONTENTS: readonly StoreContent[] = ["user-data", "cache"];
const SCOPES: readonly StoreScope[] = ["device", "profile"];
const RETENTIONS: readonly StoreRetention[] = ["until-erased", "until-evicted", "session"];

/**
 * Builds an inventory after checking every entry. All problems are reported together in one
 * `StorageError` with code `invalid-inventory`.
 */
export function defineStoreInventory(stores: readonly StoreDescriptor[]): StoreInventory {
  const problems: string[] = [];
  const byId = new Map<string, StoreDescriptor>();
  const byPlace = new Map<string, string>();
  const byKind = new Map<string, StoreDescriptor>();

  for (const store of stores) {
    const label = `Store "${store.id}"`;
    if (!isKind(store.id)) {
      problems.push(`${label}: the ID must be dotted lowercase words, such as "ide.drafts".`);
    }
    if (byId.has(store.id)) {
      problems.push(`${label} is listed twice.`);
    }
    if (!NAME_PATTERN.test(store.name)) {
      problems.push(
        `${label}: the name must start with "klisson" and use only letters, digits, ".", "-" and "_".`,
      );
    }
    if (!LOCATIONS.includes(store.location)) {
      problems.push(`${label}: unknown location ${describe(store.location)}.`);
    }
    if (!CONTENTS.includes(store.content)) {
      problems.push(`${label}: unknown content ${describe(store.content)}.`);
    }
    if (!SCOPES.includes(store.scope)) {
      problems.push(`${label}: unknown scope ${describe(store.scope)}.`);
    }
    if (!RETENTIONS.includes(store.retention)) {
      problems.push(`${label}: unknown retention ${describe(store.retention)}.`);
    }
    if (store.content === "user-data" && store.retention === "until-evicted") {
      problems.push(`${label}: user data must never be dropped without the learner's action.`);
    }
    if (store.location === "memory" && store.retention !== "session") {
      problems.push(`${label}: a memory store cannot outlive the session.`);
    }
    if (store.kinds.length === 0 && !store.opaqueBytes) {
      problems.push(`${label} holds neither records nor bytes.`);
    }
    const place = `${store.location}:${store.name}`;
    const other = byPlace.get(place);
    if (other !== undefined) {
      problems.push(`${label} uses the same ${store.location} name as "${other}".`);
    }
    for (const kind of store.kinds) {
      if (!isKind(kind)) {
        problems.push(`${label}: ${describe(kind)} is not a valid kind ID.`);
      }
      const holder = byKind.get(kind);
      if (holder !== undefined) {
        problems.push(`Record kind "${kind}" is in both "${holder.id}" and "${store.id}".`);
      }
      byKind.set(kind, store);
    }
    byId.set(store.id, store);
    byPlace.set(place, store.id);
  }
  if (problems.length > 0) {
    throw new StorageError("invalid-inventory", "The store inventory is not valid.", problems);
  }

  const frozen = Object.freeze(
    stores.map((store) => Object.freeze({ ...store, kinds: Object.freeze([...store.kinds]) })),
  );
  const frozenById = new Map(frozen.map((store) => [store.id, store]));
  return Object.freeze({
    stores: frozen,
    get: (id: string) => frozenById.get(id),
    require(id: string): StoreDescriptor {
      const store = frozenById.get(id);
      if (store === undefined) {
        throw new StorageError(
          "unregistered-store",
          `Store "${id}" is not in the data inventory. Add it there before opening it, so that export and erase include it.`,
        );
      }
      return store;
    },
    storeOf: (kind: string) => {
      const holder = byKind.get(kind);
      return holder === undefined ? undefined : frozenById.get(holder.id);
    },
  });
}

/** Shows a value from an entry that failed its type check, whatever it turned out to be. */
function describe(value: unknown): string {
  return typeof value === "string" ? `"${value}"` : String(value);
}

/**
 * Klisson's data inventory: every place the browser IDE keeps data. A task that adds a store adds
 * its entry here, in the same change, and the repository test fails if code reaches a platform
 * storage API from a file that no entry accounts for.
 */
export const KLISSON_STORES: StoreInventory = defineStoreInventory([
  {
    // WEB-04: verified C toolchain files, by bundle ID. Old bundles stay until WEB-15 prunes them.
    id: "toolchain.bundles",
    name: "klisson-toolchain",
    location: "cache-storage",
    content: "cache",
    scope: "device",
    retention: "until-evicted",
    kinds: [],
    opaqueBytes: true,
  },
]);
