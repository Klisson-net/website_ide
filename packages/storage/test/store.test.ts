import type { ProfileId, RecordId } from "@klisson/core";
import { describe, expect, it, vi } from "vitest";
import {
  memoryBackend,
  openRecordStore,
  type BackendProvider,
  type MemoryBackend,
  type RecordStoreOptions,
} from "../src/index";
import {
  backendWith,
  catalogue,
  countingRandom,
  fixture,
  inventory,
  journalKey,
  layoutKind,
  noteKey,
  noteKind,
  olderCatalogue,
  OTHER_PROFILE,
  PROFILE,
} from "./helpers";

const V0 = "rec_00000000000000000000000000000a00" as RecordId;
const V1 = "rec_00000000000000000000000000000a01" as RecordId;
const V2 = "rec_00000000000000000000000000000a02" as RecordId;
const FUTURE = "rec_00000000000000000000000000000a03" as RecordId;
const FUTURE_ENVELOPE = "rec_00000000000000000000000000000a04" as RecordId;
const UNKNOWN = "rec_00000000000000000000000000000a05" as RecordId;

function open(backend: MemoryBackend, options: Partial<RecordStoreOptions> = {}) {
  return openRecordStore({
    inventory,
    store: "test.notes",
    backends: () => backend,
    catalogue,
    writer: "0.3.0",
    profile: PROFILE,
    random: countingRandom(),
    ...options,
  });
}

const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

describe("opening a record store", () => {
  it("rejects a store that is not in the inventory, before any platform storage is opened", () => {
    const backends = vi.fn<BackendProvider>(() => memoryBackend());

    expect(() => open(memoryBackend(), { store: "ide.drafts", backends })).toThrow(
      expect.objectContaining({ code: "unregistered-store" }),
    );
    expect(backends).not.toHaveBeenCalled();
  });

  it("gives the backend provider the store's inventory entry", () => {
    const backends = vi.fn<BackendProvider>(() => memoryBackend());
    open(memoryBackend(), { backends });

    expect(backends).toHaveBeenCalledWith(inventory.get("test.notes"));
  });

  const valid = (): RecordStoreOptions => ({
    inventory,
    store: "test.notes",
    backends: () => memoryBackend(),
    catalogue,
    writer: "0.3.0",
    profile: PROFILE,
    random: countingRandom(),
  });
  const withoutProfile = (options: RecordStoreOptions): RecordStoreOptions => {
    const copy = { ...options };
    delete copy.profile;
    return copy;
  };

  it.each<[string, () => RecordStoreOptions, string]>([
    [
      "a store of opaque bytes",
      () => ({ ...withoutProfile(valid()), store: "test.assets" }),
      "not-a-record-store",
    ],
    [
      "a kind the release does not define",
      () => ({ ...valid(), catalogue: emptyCatalogue() }),
      "unregistered-kind",
    ],
    ["no profile for a profile store", () => withoutProfile(valid()), "profile-required"],
    [
      "an invalid profile",
      () => ({ ...valid(), profile: "prf_x" as ProfileId }),
      "profile-required",
    ],
    [
      "a profile for a device store",
      () => ({ ...valid(), store: "test.device" }),
      "profile-not-allowed",
    ],
    ["an invalid writer version", () => ({ ...valid(), writer: "dev" }), "invalid-writer"],
  ])("refuses %s", (_, options, code) => {
    expect(() => openRecordStore(options())).toThrow(expect.objectContaining({ code }));
  });
});

function emptyCatalogue(): RecordStoreOptions["catalogue"] {
  return { kinds: [], get: () => undefined };
}

describe("writing and reading records", () => {
  it("creates a record with a random ID, revision 1, the writer and the profile", async () => {
    const backend = memoryBackend();
    const store = open(backend);
    const created = await store.create(noteKind, { title: "t", text: "x", tags: [] });

    expect(created).toMatchObject({
      status: "ok",
      record: {
        kind: "test.note",
        formatVersion: 2,
        id: "rec_101112131415161718191a1b1c1d1e1f",
        revision: 1,
        writer: "0.3.0",
        profile: PROFILE,
      },
    });
    expect(backend.entries().map(([key]) => key)).toEqual([
      noteKey("rec_101112131415161718191a1b1c1d1e1f"),
    ]);
    expect(await store.read("rec_101112131415161718191a1b1c1d1e1f" as RecordId)).toEqual({
      status: "ok",
      record: created.status === "ok" ? created.record : undefined,
    });
  });

  it("keeps a device record outside every profile", async () => {
    const backend = memoryBackend();
    const device = openRecordStore({
      inventory,
      store: "test.device",
      backends: () => backend,
      catalogue,
      writer: "0.3.0",
      random: countingRandom(),
    });
    const created = await device.create(layoutKind, { columns: 2 });

    expect(created).toMatchObject({ status: "ok", record: { profile: null } });
    expect(backend.entries()[0]?.[0]).toMatch(/^device\/records\/rec_/);
  });

  it("refuses a kind that the store does not hold", async () => {
    const store = open(memoryBackend());

    await expect(store.create(layoutKind, { columns: 1 })).rejects.toMatchObject({
      code: "unregistered-kind",
    });
  });

  it("refuses an invalid body and writes nothing", async () => {
    const backend = memoryBackend();
    const store = open(backend);

    expect(await store.create(noteKind, { title: "t" } as never)).toMatchObject({
      status: "invalid-body",
      issues: [{ pointer: "/body/text" }, { pointer: "/body/tags" }],
    });
    expect(
      await store.create(noteKind, { title: "t", text: "x", tags: [], n: Number.NaN }),
    ).toMatchObject({
      status: "invalid-body",
      issues: [{ pointer: "/body/n" }],
    });
    expect(backend.entries()).toEqual([]);
  });

  it("bumps the revision and the writer on every update", async () => {
    const backend = backendWith("note-v2.json");
    const store = open(backend, { writer: "0.3.1" });
    const updated = await store.update(V2, 1, { title: "Pointeurs", text: "p = &x;", tags: [] });

    expect(updated).toMatchObject({ status: "ok", record: { revision: 2, writer: "0.3.1" } });
    expect(await store.read(V2)).toMatchObject({
      record: { revision: 2, body: { text: "p = &x;" } },
    });
  });

  it("refuses an update from a stale revision, as from a second tab, and keeps the newer write", async () => {
    const backend = backendWith("note-v2.json");
    const firstTab = open(backend);
    const secondTab = open(backend);

    expect(await firstTab.update(V2, 1, { title: "a", text: "first", tags: [] })).toMatchObject({
      status: "ok",
    });
    expect(await secondTab.update(V2, 1, { title: "b", text: "second", tags: [] })).toEqual({
      status: "conflict",
      revision: 2,
    });
    expect(await secondTab.read(V2)).toMatchObject({ record: { body: { text: "first" } } });
  });

  it("detects a write that lands between reading and swapping", async () => {
    const backend = backendWith("note-v2.json");
    const racing: MemoryBackend = {
      ...backend,
      async swap(key, expected, next) {
        // Another tab writes first.
        await backend.swap(key, await backend.read(key), new TextEncoder().encode("{}"));
        return backend.swap(key, expected, next);
      },
    };
    const racy = open(backend, { backends: () => racing });

    expect(await racy.update(V2, 1, { title: "t", text: "x", tags: [] })).toEqual({
      status: "conflict",
    });
  });

  it("removes a record only at the expected revision", async () => {
    const backend = backendWith("note-v2.json");
    const store = open(backend);

    expect(await store.remove(V2, 5)).toEqual({ status: "conflict", revision: 1 });
    expect(await store.remove(V2, 1)).toMatchObject({ status: "ok" });
    expect(await store.read(V2)).toEqual({ status: "missing" });
    expect(await store.update(V2, 1, { title: "t", text: "x", tags: [] })).toEqual({
      status: "missing",
    });
  });

  it.each(["../rec_00000000000000000000000000000a02", "", "rec_A"])(
    "refuses %j as a record ID before it reaches the backend",
    async (id) => {
      const store = open(backendWith("note-v2.json"));

      await expect(store.read(id as RecordId)).rejects.toMatchObject({ code: "invalid-record-id" });
      await expect(store.update(id as RecordId, 1, {})).rejects.toMatchObject({
        code: "invalid-record-id",
      });
    },
  );

  it("does not open another profile's records", async () => {
    const backend = backendWith("note-v2.json");
    const other = open(backend, { profile: OTHER_PROFILE });

    expect(await other.list()).toEqual([]);
    expect(await other.read(V2)).toEqual({ status: "missing" });
  });

  it("reports a record copied under the wrong profile or ID, without changing it", async () => {
    const bytes = fixture("note-v2.json");
    const backend = memoryBackend([
      [noteKey(V2, OTHER_PROFILE), bytes],
      [noteKey(V1), bytes],
    ]);

    expect(await open(backend, { profile: OTHER_PROFILE }).read(V2)).toMatchObject({
      status: "invalid",
      issues: [{ code: "wrong-store", pointer: "/profile" }],
      bytes,
    });
    expect(await open(backend).read(V1)).toMatchObject({
      status: "invalid",
      issues: [{ code: "wrong-store", pointer: "/id" }],
    });
  });
});

describe("migrating older records", () => {
  it("migrates a record written by Klisson 0.1.0 on first read and commits it", async () => {
    const backend = backendWith("note-v0.json");
    const store = open(backend);
    const result = await store.read(V0);

    expect(result).toMatchObject({
      status: "ok",
      migratedFrom: 0,
      record: {
        formatVersion: 2,
        revision: 4,
        writer: "0.3.0",
        body: { title: "Première note ✓", tags: [] },
      },
    });
    // The migrated copy replaced the original and no journal is left behind.
    expect(backend.entries().map(([key]) => key)).toEqual([noteKey(V0)]);
    expect(JSON.parse(text(await backend.read(noteKey(V0))))).toMatchObject({
      formatVersion: 2,
      revision: 4,
    });
    // A second read finds it current.
    expect(await store.read(V0)).not.toHaveProperty("migratedFrom");
  });

  it("migrates every record and reports each one", async () => {
    const backend = backendWith(
      "note-v0.json",
      "note-v1.json",
      "note-v2.json",
      "note-v3-future.json",
      "envelope-v1-future.json",
      "unknown-kind.json",
    );
    await backend.swap(noteKey("stray"), undefined, new Uint8Array([1]));
    const report = await open(backend).migrateAll();

    expect(report.current).toEqual([V2]);
    expect(report.migrated).toEqual([
      { id: V0, from: 0, to: 2 },
      { id: V1, from: 1, to: 2 },
    ]);
    expect(report.readOnly.map(({ id, status, writer }) => [id, status, writer])).toEqual([
      [FUTURE, "newer", "9.0.0"],
      [FUTURE_ENVELOPE, "newer", "10.0.0"],
      [UNKNOWN, "unknown-kind", "9.1.0"],
    ]);
    expect(report.busy).toEqual([]);
    expect(report.unexpectedKeys).toEqual([noteKey("stray")]);
  });
});

describe("records from a newer release", () => {
  const cases: [string, string, RecordId][] = [
    ["a newer format version", "note-v3-future.json", FUTURE],
    ["a newer envelope", "envelope-v1-future.json", FUTURE_ENVELOPE],
    ["an unknown kind", "unknown-kind.json", UNKNOWN],
  ];

  it.each(cases)("keeps %s byte for byte and reports it", async (_, name, id) => {
    const original = fixture(name);
    const backend = backendWith(name);
    const store = open(backend);

    const read = await store.read(id);
    expect(read).toMatchObject({ bytes: original });
    expect(read.status).toMatch(/^(newer|unknown-kind)$/);
    expect(await store.update(id, 12, { title: "t", text: "x", tags: [] })).toMatchObject({
      status: read.status,
    });
    expect(await store.remove(id, 12)).toMatchObject({ status: read.status });
    await store.migrateAll();
    await store.recover();

    expect(backend.entries()).toEqual([[noteKey(id), original]]);
  });

  it("keeps a note written by Klisson 0.3.0 when an older 0.2.0 tab opens it", async () => {
    const original = fixture("note-v2.json");
    const backend = backendWith("note-v2.json");
    const oldTab = open(backend, { catalogue: olderCatalogue, writer: "0.2.0" });

    expect(await oldTab.read(V2)).toMatchObject({
      status: "newer",
      formatVersion: 2,
      writer: "0.3.0",
    });
    expect(await oldTab.update(V2, 1, { title: "t", text: "x" })).toMatchObject({
      status: "newer",
    });
    expect(backend.entries()).toEqual([[noteKey(V2), original]]);
  });

  it("keeps a damaged record byte for byte", async () => {
    const original = fixture("note-v1-truncated.json");
    const backend = memoryBackend([[noteKey(V1), original]]);
    const store = open(backend);

    expect(await store.read(V1)).toMatchObject({ status: "invalid", bytes: original });
    await store.migrateAll();
    expect(backend.entries()).toEqual([[noteKey(V1), original]]);
  });
});

describe("journal recovery", () => {
  it("puts the original back when a crash left the record missing", async () => {
    const original = fixture("note-v0.json");
    const backend = memoryBackend([[journalKey(V0), original]]);
    await open(backend).recover();

    expect(backend.entries()).toEqual([[noteKey(V0), original]]);
  });

  it("keeps a committed migration and drops the journal", async () => {
    const migrated = fixture("note-v2.json");
    const backend = memoryBackend([
      [noteKey(V2), migrated],
      [journalKey(V2), fixture("note-v1.json")],
    ]);
    await open(backend).recover();

    expect(backend.entries()).toEqual([[noteKey(V2), migrated]]);
  });
});
