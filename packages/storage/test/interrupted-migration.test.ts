import type { RecordId } from "@klisson/core";
import { describe, expect, it } from "vitest";
import { decodeRecord, memoryBackend, openRecordStore, type StorageBackend } from "../src/index";
import {
  catalogue,
  countingRandom,
  crashingBackend,
  fixture,
  inventory,
  journalKey,
  noteKey,
  PROFILE,
  SimulatedCrash,
} from "./helpers";

const V0 = "rec_00000000000000000000000000000a00" as RecordId;

const open = (backend: StorageBackend) =>
  openRecordStore({
    inventory,
    store: "test.notes",
    backends: () => backend,
    catalogue,
    writer: "0.3.0",
    profile: PROFILE,
    random: countingRandom(),
  });

const sameBytes = (a: Uint8Array | undefined, b: Uint8Array): boolean =>
  a !== undefined && a.length === b.length && a.every((byte, index) => byte === b[index]);

/** Swaps one migration makes: journal written, record swapped, journal removed. */
const MIGRATION_SWAPS = 3;

describe("a migration interrupted by a crash", () => {
  const plans = [false, true].flatMap((torn) =>
    Array.from({ length: MIGRATION_SWAPS }, (_, after) => ({ after, torn })),
  );

  it.each(plans)(
    "keeps the original bytes until the migrated copy is committed (crash at swap $after, torn: $torn)",
    async (plan) => {
      const original = fixture("note-v0.json");
      const memory = memoryBackend([[noteKey(V0), original]]);
      const crashing = crashingBackend(memory, plan);

      await expect(open(crashing).read(V0)).rejects.toBeInstanceOf(SimulatedCrash);

      // At every moment, the original is under the record's key or in the journal, unless the
      // record already holds a valid migrated copy.
      for (const state of crashing.history) {
        const entries = new Map(state);
        const record = entries.get(noteKey(V0));
        const committed =
          record !== undefined && decodeRecord(record, catalogue).status === "current";
        const originalKept =
          sameBytes(record, original) || sameBytes(entries.get(journalKey(V0)), original);
        expect(committed || originalKept, JSON.stringify([...entries.keys()])).toBe(true);
      }

      // The next session recovers first: the record is then either exactly the original or the
      // committed migration, and no journal is left.
      const nextSession = open(memory);
      await nextSession.recover();
      const keys = memory.entries().map(([key]) => key);
      expect(keys).toEqual([noteKey(V0)]);
      const recovered = await memory.read(noteKey(V0));
      const status =
        recovered === undefined ? "missing" : decodeRecord(recovered, catalogue).status;
      if (status === "older") {
        expect(recovered).toEqual(original);
      } else {
        expect(status).toBe("current");
      }

      // Reading it then gives the fully migrated record, whatever point the crash hit.
      expect(await nextSession.read(V0)).toMatchObject({
        status: "ok",
        record: {
          formatVersion: 2,
          revision: 4,
          body: { title: "Première note ✓", tags: [] },
        },
      });
    },
  );

  it("leaves the original byte for byte when the crash comes before the commit", async () => {
    const original = fixture("note-v0.json");
    for (const torn of [false, true]) {
      const memory = memoryBackend([[noteKey(V0), original]]);
      // Swap 1 is the commit itself: torn, it leaves half a record behind.
      await expect(open(crashingBackend(memory, { after: 1, torn })).read(V0)).rejects.toThrow();

      await open(memory).recover();

      expect(memory.entries()).toEqual([[noteKey(V0), original]]);
    }
  });

  it("migrates every record of a store after a crash in the middle of the run", async () => {
    const memory = memoryBackend([
      [noteKey(V0), fixture("note-v0.json")],
      [noteKey("rec_00000000000000000000000000000a01"), fixture("note-v1.json")],
    ]);
    // Swaps 0-2 migrate the first record; swap 4 is the second record's commit.
    await expect(
      open(crashingBackend(memory, { after: 4, torn: true })).migrateAll(),
    ).rejects.toThrow();

    const report = await open(memory).migrateAll();

    expect(report.current).toEqual([V0]);
    expect(report.migrated).toEqual([
      { id: "rec_00000000000000000000000000000a01", from: 1, to: 2 },
    ]);
    expect(report.readOnly).toEqual([]);
    expect(memory.entries().every(([key]) => key.includes("/records/"))).toBe(true);
  });
});
