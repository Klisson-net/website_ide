import { describe, expect, it } from "vitest";
import {
  decodeRecord,
  defineKindCatalogue,
  defineRecordKind,
  StorageError,
  type JsonValue,
  type RecordMigration,
} from "../src/index";
import { catalogue, fixture, noteKind, olderCatalogue } from "./helpers";

const check = (): [] => [];

describe("record kind definitions", () => {
  it("accept an unbroken chain of migrations to the current version", () => {
    expect(noteKind.formatVersion).toBe(2);
    expect(noteKind.migrations.map((migration) => migration.from)).toEqual([0, 1]);
  });

  it.each([
    ["a missing migration", 2, 0, [0]],
    ["a gap", 3, 0, [0, 2]],
    ["migrations out of order", 2, 0, [1, 0]],
    ["a migration to a version that does not exist", 1, 0, [0, 1]],
    ["a migration below the oldest supported version", 2, 1, [0, 1]],
  ])("refuse %s", (_, formatVersion, oldestSupported, froms) => {
    const migrations: RecordMigration[] = froms.map((from) => ({ from, migrate: (b) => b }));

    expect(() =>
      defineRecordKind({ kind: "test.chain", formatVersion, oldestSupported, migrations, check }),
    ).toThrow(expect.objectContaining({ code: "invalid-kind-definition" }));
  });

  it.each([
    ["an invalid kind ID", { kind: "Notes", formatVersion: 0 }],
    ["a negative version", { kind: "test.x", formatVersion: -1 }],
    [
      "an oldest version above the current one",
      { kind: "test.x", formatVersion: 0, oldestSupported: 1 },
    ],
  ])("refuse %s", (_, definition) => {
    expect(() => defineRecordKind({ ...definition, check })).toThrow(StorageError);
  });

  it("refuse a catalogue that defines one kind twice", () => {
    expect(() => defineKindCatalogue([noteKind, noteKind])).toThrow(
      expect.objectContaining({ code: "duplicate-kind" }),
    );
  });
});

describe("decoding records and exchanged files", () => {
  it("opens a record in the current format as it is", () => {
    const decoded = decodeRecord(fixture("note-v2.json"), catalogue);

    expect(decoded.status).toBe("current");
    expect(decoded.status === "current" && decoded.record.body).toEqual({
      title: "Pointeurs",
      text: "*p = 42;",
      tags: ["c17", "pointers"],
    });
  });

  it("migrates a version 0 record written by Klisson 0.1.0 through every step", () => {
    const decoded = decodeRecord(fixture("note-v0.json"), catalogue);

    expect(decoded).toMatchObject({ status: "older", from: 0 });
    if (decoded.status !== "older") throw new Error("expected an older record");
    expect(decoded.record.formatVersion).toBe(2);
    expect(decoded.record.body).toEqual({
      title: "Première note ✓",
      text: "Première note ✓\nC'est écrit en UTF-8: λ, 中文, 🙂",
      tags: [],
    });
    // Decoding alone does not claim a new write.
    expect(decoded.record).toMatchObject({ revision: 3, writer: "0.1.0" });
  });

  it("migrates a version 1 record with only the steps it needs", () => {
    const decoded = decodeRecord(fixture("note-v1.json"), catalogue);

    expect(decoded).toMatchObject({
      status: "older",
      from: 1,
      record: { body: { title: "Boucles", text: "for, while, do while", tags: [] } },
    });
  });

  it("reports a newer format version with the release that wrote it", () => {
    expect(decodeRecord(fixture("note-v3-future.json"), catalogue)).toMatchObject({
      status: "newer",
      kind: "test.note",
      formatVersion: 3,
      writer: "9.0.0",
    });
  });

  it("reports a newer envelope even though its fields are unknown here", () => {
    expect(decodeRecord(fixture("envelope-v1-future.json"), catalogue)).toMatchObject({
      status: "newer",
      writer: "10.0.0",
      issues: [{ code: "invalid-envelope-version" }],
    });
  });

  it("sees a version 2 note as newer from an older release that reads up to version 1", () => {
    expect(decodeRecord(fixture("note-v2.json"), olderCatalogue)).toMatchObject({
      status: "newer",
      formatVersion: 2,
      writer: "0.3.0",
    });
  });

  it("keeps a kind this release does not know", () => {
    expect(decodeRecord(fixture("unknown-kind.json"), catalogue)).toMatchObject({
      status: "unknown-kind",
      kind: "academy.badge",
      writer: "9.1.0",
    });
  });

  it("refuses to open a version older than the oldest supported one", () => {
    const modern = defineKindCatalogue([
      defineRecordKind({
        kind: "test.note",
        formatVersion: 2,
        oldestSupported: 1,
        migrations: [noteKind.migrations[1] as RecordMigration],
        check: noteKind.check,
      }),
    ]);

    expect(decodeRecord(fixture("note-v0.json"), modern)).toMatchObject({
      status: "unsupported-old",
      formatVersion: 0,
      writer: "0.1.0",
    });
  });

  it.each([
    ["cut in half", fixture("note-v1-truncated.json"), "invalid-json"],
    ["not UTF-8", new Uint8Array([0x7b, 0xff, 0x7d]), "invalid-utf8"],
    ["empty", new Uint8Array(), "invalid-json"],
    [
      "a project manifest",
      new TextEncoder().encode('{"format":"klisson-project"}'),
      "unsupported-format",
    ],
  ])("reports a record that is %s as invalid", (_, bytes, code) => {
    expect(decodeRecord(bytes, catalogue)).toMatchObject({ status: "invalid", issues: [{ code }] });
  });

  it("checks the body of a current record against its kind", () => {
    const record = JSON.parse(new TextDecoder().decode(fixture("note-v2.json"))) as Record<
      string,
      unknown
    >;
    const bytes = new TextEncoder().encode(JSON.stringify({ ...record, body: { title: 1 } }));

    expect(decodeRecord(bytes, catalogue)).toMatchObject({
      status: "invalid",
      issues: [
        { code: "invalid-body", pointer: "/body/title" },
        { code: "invalid-body", pointer: "/body/text" },
        { code: "invalid-body", pointer: "/body/tags" },
      ],
    });
  });

  describe("a migration that fails", () => {
    const failing = (migrate: (body: JsonValue) => JsonValue) =>
      defineKindCatalogue([
        defineRecordKind({
          kind: "test.note",
          formatVersion: 2,
          migrations: [noteKind.migrations[0] as RecordMigration, { from: 1, migrate }],
          check: noteKind.check,
        }),
      ]);

    it.each([
      [
        "by throwing",
        () => {
          throw new Error("boom");
        },
        /threw: boom/,
      ],
      [
        "by returning something that is not JSON",
        () => ({ when: new Date(0) }) as never,
        /not plain JSON/,
      ],
      ["by returning an invalid body", () => ({ title: "t" }), /migrated body is not valid/],
    ])("reports it %s and leaves the bytes alone", (_, migrate, message) => {
      const bytes = fixture("note-v0.json");
      const before = bytes.slice();
      const decoded = decodeRecord(bytes, failing(migrate));

      expect(decoded).toMatchObject({
        status: "migration-failed",
        formatVersion: 0,
        writer: "0.1.0",
      });
      expect(decoded.status === "migration-failed" && decoded.issues[0]?.message).toMatch(message);
      expect(bytes).toEqual(before);
    });
  });
});
