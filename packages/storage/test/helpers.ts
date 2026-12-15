import { readFileSync } from "node:fs";
import type { ProfileId, RandomSource } from "@klisson/core";
import {
  defineKindCatalogue,
  defineRecordKind,
  defineStoreInventory,
  memoryBackend,
  type JsonValue,
  type MemoryBackend,
  type RecordIssue,
  type StorageBackend,
} from "../src/index";

function isPlainObjectForTests(value: JsonValue): value is Record<string, JsonValue> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The profile every fixture belongs to. */
export const PROFILE = "prf_5e1f0c2a9b8d4e3f7a6b5c4d3e2f1a0b" as ProfileId;
export const OTHER_PROFILE = "prf_ffffffffffffffffffffffffffffffff" as ProfileId;

export function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`../fixtures/records/${name}`, import.meta.url)));
}

/** Gives 0x00, 0x01, ... then 0x10, 0x11, ... so that each new ID is predictable and distinct. */
export function countingRandom(): RandomSource {
  let call = 0;
  return {
    getRandomValues(array) {
      call += 1;
      array.forEach((_, index) => {
        array[index] = (call * 16 + index) % 256;
      });
      return array;
    },
  };
}

export interface Note {
  readonly title: string;
  readonly text: string;
  readonly tags: readonly string[];
  readonly [key: string]: JsonValue;
}

function checkNote(body: JsonValue): readonly RecordIssue[] {
  if (!isPlainObjectForTests(body)) {
    return [{ code: "invalid-body", message: "A note is an object.", pointer: "" }];
  }
  const issues: RecordIssue[] = [];
  for (const field of ["title", "text"]) {
    if (typeof body[field] !== "string") {
      issues.push({ code: "invalid-body", message: `${field} is text.`, pointer: `/${field}` });
    }
  }
  const tags = body["tags"];
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string")) {
    issues.push({ code: "invalid-body", message: "tags is a list of text.", pointer: "/tags" });
  }
  const extra = Object.keys(body).filter((key) => !["title", "text", "tags"].includes(key));
  for (const key of extra) {
    issues.push({ code: "invalid-body", message: `Unknown field ${key}.`, pointer: `/${key}` });
  }
  return issues;
}

/**
 * A note as three releases wrote it:
 * - version 0 (Klisson 0.1.0): `{ text }`;
 * - version 1 (0.2.0): `{ title, text }`, the title being the first line of the old text;
 * - version 2 (0.3.0, current): `{ title, text, tags }`.
 */
export const noteKind = defineRecordKind<Note>({
  kind: "test.note",
  formatVersion: 2,
  migrations: [
    {
      from: 0,
      migrate(body) {
        const { text } = body as { text: string };
        return { title: text.split("\n")[0] ?? "", text };
      },
    },
    {
      from: 1,
      migrate(body) {
        return { ...(body as Record<string, JsonValue>), tags: [] };
      },
    },
  ],
  check: checkNote,
});

export interface Layout {
  readonly columns: number;
  readonly [key: string]: JsonValue;
}

/** A device-wide record, such as the window layout. */
export const layoutKind = defineRecordKind<Layout>({
  kind: "test.layout",
  formatVersion: 0,
  check: (body) =>
    isPlainObjectForTests(body) && typeof body["columns"] === "number"
      ? []
      : [{ code: "invalid-body", message: "columns is a number.", pointer: "/columns" }],
});

export const catalogue = defineKindCatalogue([noteKind, layoutKind]);

/** The catalogue of an older release (Klisson 0.2.0), which knows notes up to version 1 only. */
export const olderNoteKind = defineRecordKind({
  kind: "test.note",
  formatVersion: 1,
  migrations: [noteKind.migrations[0] as (typeof noteKind.migrations)[number]],
  check: (body) =>
    isPlainObjectForTests(body) &&
    typeof body["title"] === "string" &&
    typeof body["text"] === "string"
      ? []
      : [{ code: "invalid-body", message: "Not a version 1 note." }],
});
export const olderCatalogue = defineKindCatalogue([olderNoteKind, layoutKind]);

export const inventory = defineStoreInventory([
  {
    id: "test.notes",
    name: "klisson-test-notes",
    location: "indexeddb",
    content: "user-data",
    scope: "profile",
    retention: "until-erased",
    kinds: ["test.note"],
    opaqueBytes: false,
  },
  {
    id: "test.device",
    name: "klisson-test-device",
    location: "indexeddb",
    content: "user-data",
    scope: "device",
    retention: "until-erased",
    kinds: ["test.layout"],
    opaqueBytes: false,
  },
  {
    id: "test.assets",
    name: "klisson-test-assets",
    location: "cache-storage",
    content: "cache",
    scope: "device",
    retention: "until-evicted",
    kinds: [],
    opaqueBytes: true,
  },
]);

/** The key a profile-scoped record is stored under. */
export function noteKey(id: string, profile: string = PROFILE): string {
  return `profiles/${profile}/records/${id}`;
}

export function journalKey(id: string, profile: string = PROFILE): string {
  return `profiles/${profile}/journal/${id}`;
}

/** A memory backend holding the given fixtures under their record IDs. */
export function backendWith(...names: string[]): MemoryBackend {
  return memoryBackend(
    names.map((name) => {
      const bytes = fixture(name);
      const { id } = JSON.parse(new TextDecoder().decode(bytes)) as { id: string };
      return [noteKey(id), bytes];
    }),
  );
}

export interface CrashPlan {
  /** Number of swaps that succeed before the crash. */
  readonly after: number;
  /**
   * Whether the crashing swap leaves half of its new bytes behind, as a write torn by a power cut
   * would, breaking the backend's atomicity promise.
   */
  readonly torn: boolean;
}

export class SimulatedCrash extends Error {}

/**
 * Wraps a backend so that the swap numbered `plan.after` (from 0) crashes, and records a copy of
 * the whole store after every change, for invariant checks.
 */
export function crashingBackend(
  inner: MemoryBackend,
  plan: CrashPlan,
): StorageBackend & { readonly history: [string, Uint8Array][][] } {
  let swaps = 0;
  const history: [string, Uint8Array][][] = [inner.entries()];
  return {
    history,
    read: (key) => inner.read(key),
    list: (prefix) => inner.list(prefix),
    async swap(key, expected, next) {
      if (swaps === plan.after) {
        swaps += 1;
        if (plan.torn && next !== undefined) {
          const current = await inner.read(key);
          await inner.swap(key, current, next.slice(0, Math.floor(next.length / 2)));
          history.push(inner.entries());
        }
        throw new SimulatedCrash(`Simulated crash during swap ${String(plan.after)} on ${key}`);
      }
      swaps += 1;
      const done = await inner.swap(key, expected, next);
      history.push(inner.entries());
      return done;
    },
  };
}
