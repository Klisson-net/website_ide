import { describe, expect, it } from "vitest";
import {
  checkEnvelope,
  encodeRecord,
  findNonJson,
  isKlissonVersion,
  readHeader,
  StorageError,
  type RecordEnvelope,
} from "../src/index";
import { fixture } from "./helpers";

const decode = (bytes: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(bytes));

describe("record envelope", () => {
  it("writes a record deterministically, so that rewriting a current record keeps its bytes", () => {
    const stored = fixture("note-v2.json");
    const record = decode(stored) as RecordEnvelope;

    expect(encodeRecord(record)).toEqual(stored);
    // Field order in the object passed in does not matter.
    const shuffled = Object.fromEntries(Object.entries(record).reverse()) as RecordEnvelope;
    expect(encodeRecord(shuffled)).toEqual(stored);
  });

  it("writes UTF-8 without a byte-order mark and ends with a newline", () => {
    const record = decode(fixture("note-v2.json")) as RecordEnvelope;
    const bytes = encodeRecord({ ...record, body: { title: "λ 中文 🙂", text: "", tags: [] } });

    expect([...bytes.slice(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.at(-1)).toBe(0x0a);
    expect(new TextDecoder().decode(bytes)).toContain('"title": "λ 中文 🙂"');
  });

  it("accepts every fixture written in the current envelope", () => {
    for (const name of ["note-v0.json", "note-v1.json", "note-v2.json", "note-v3-future.json"]) {
      expect(checkEnvelope(decode(fixture(name)) as Record<string, unknown>), name).toEqual([]);
    }
  });

  it("reports every problem of a damaged envelope with a code and a pointer", () => {
    const issues = checkEnvelope({
      format: "klisson-record",
      envelope: 0,
      kind: "Test Note",
      formatVersion: -1,
      id: "rec_42",
      revision: 0,
      writer: "latest",
      profile: "default",
      body: { when: new Date(0) },
      extra: true,
    });

    expect(issues.map(({ code, pointer }) => [code, pointer])).toEqual([
      ["unknown-field", "/extra"],
      ["invalid-kind", "/kind"],
      ["invalid-format-version", "/formatVersion"],
      ["invalid-record-id", "/id"],
      ["invalid-revision", "/revision"],
      ["invalid-writer", "/writer"],
      ["invalid-profile", "/profile"],
      ["invalid-body", "/body/when"],
    ]);
  });

  it("reports missing fields", () => {
    const issues = checkEnvelope({ format: "klisson-record", envelope: 0 });

    expect(issues.filter((issue) => issue.code === "missing-field").map((i) => i.pointer)).toEqual([
      "/kind",
      "/formatVersion",
      "/id",
      "/revision",
      "/writer",
      "/profile",
      "/body",
    ]);
  });

  it("refuses to write a record that breaks the rules", () => {
    const record = decode(fixture("note-v2.json")) as RecordEnvelope;

    expect(() => encodeRecord({ ...record, revision: 0 })).toThrow(StorageError);
    expect(() => encodeRecord({ ...record, body: { n: Number.NaN } })).toThrow(
      expect.objectContaining({ code: "invalid-record" }),
    );
  });

  it("reads the frozen header of a newer envelope without judging the rest", () => {
    const result = readHeader(decode(fixture("envelope-v1-future.json")));

    expect(result.ok && result.header).toEqual({
      envelope: 1,
      kind: "test.note",
      formatVersion: 2,
      writer: "10.0.0",
    });
  });

  it.each([
    ["an array", [], "not-an-object"],
    ["another format", { format: "klisson-project" }, "unsupported-format"],
    ["a negative envelope", { format: "klisson-record", envelope: -1 }, "invalid-envelope-version"],
    [
      "a fractional envelope",
      { format: "klisson-record", envelope: 0.5 },
      "invalid-envelope-version",
    ],
  ])("refuses a header that is %s", (_, data, code) => {
    const result = readHeader(data);

    expect(result.ok ? undefined : result.issues[0]?.code).toBe(code);
  });
});

/** An array whose first two elements are holes. */
function holey(): unknown[] {
  const array: unknown[] = [];
  array[2] = 3;
  return array;
}

describe("plain JSON check", () => {
  it("accepts JSON values", () => {
    expect(findNonJson({ a: [1, "x", null, true, { b: -0.5 }] })).toBeUndefined();
    expect(findNonJson(Object.assign(Object.create(null) as object, { a: 1 }))).toBeUndefined();
  });

  it.each([
    ["undefined", { a: undefined }, "/a"],
    ["a function", { a: () => 1 }, "/a"],
    ["NaN", [1, Number.NaN], "/1"],
    ["an infinity", { "x/y": Infinity }, "/x~1y"],
    ["a bigint", { a: 1n }, "/a"],
    ["a date", { a: new Date(0) }, "/a"],
    ["a map", { a: new Map() }, "/a"],
    ["a typed array", { a: new Uint8Array(1) }, "/a"],
    ["an array hole", { a: holey() }, "/a/0"],
  ])("finds %s", (_, value, pointer) => {
    expect(findNonJson(value)).toBe(pointer);
  });

  it("stops at a cycle instead of overflowing the stack", () => {
    const cycle: Record<string, unknown> = {};
    cycle["self"] = cycle;

    expect(findNonJson(cycle)).toMatch(/^(\/self)+$/);
  });
});

describe("Klisson versions", () => {
  it.each(["0.1.0", "1.0.0", "12.34.56", "1.0.0-beta.2", "1.0.0+build.7", "1.0.0-rc.1+abc"])(
    "accept %s",
    (version) => {
      expect(isKlissonVersion(version)).toBe(true);
    },
  );

  it.each([
    "1.0",
    "v1.0.0",
    "01.0.0",
    "1.0.0-",
    "1.0.0 ",
    "latest",
    "",
    1,
    `1.0.0-${"a".repeat(64)}`,
  ])("reject %j", (version) => {
    expect(isKlissonVersion(version)).toBe(false);
  });
});
