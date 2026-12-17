import { describe, expect, it } from "vitest";
import { createFileId, sourceMapper, type DiagnosticSource } from "../src/index";

const file: DiagnosticSource = {
  id: createFileId(crypto),
  path: "src/é.c",
  text: "\uFEFFa\r\n\té中🌍x\rthird\n",
};
const at = (line: number, byteColumn: number) => ({ line, byteColumn });

describe("sourceMapper", () => {
  const map = sourceMapper([file]);

  it.each([
    // Line, UTF-8 byte column, UTF-16 column, UTF-16 offset.
    [1, 1, 1, 0],
    [1, 4, 2, 1], // BOM
    [1, 5, 3, 2], // end of line before CRLF
    [2, 1, 1, 4],
    [2, 2, 2, 5], // tab is one unit, regardless of tab stops
    [2, 4, 3, 6], // é
    [2, 7, 4, 7], // 中
    [2, 11, 6, 9], // 🌍 occupies two UTF-16 units
    [2, 12, 7, 10],
    [3, 1, 1, 11],
    [4, 1, 1, 17], // final empty line
  ])("maps line %i, byte column %i to a caret", (line, byteColumn, column, offset) => {
    const point = { line, column, offset };
    expect(map(file.path, at(line, byteColumn))).toEqual({
      fileId: file.id,
      start: point,
      end: point,
    });
  });

  it("maps a half-open range over line endings and an astral character", () => {
    const range = map(file.path, at(1, 4), at(2, 11));
    expect(range).toEqual({
      fileId: file.id,
      start: { line: 1, column: 2, offset: 1 },
      end: { line: 2, column: 6, offset: 9 },
    });
    expect(file.text.slice(range?.start.offset, range?.end.offset)).toBe("a\r\n\té中🌍");
  });

  it.each([
    [0, 1],
    [1, 0],
    [1, -1],
    [NaN, 1],
    [1, Infinity],
    [1.5, 1],
    [1, 1.5],
    [1, 2],
    [1, 3],
    [2, 3],
    [2, 5],
    [2, 6],
    [2, 8],
    [2, 9],
    [2, 10],
    [1, 6],
    [2, 13],
    [4, 2],
    [5, 1],
    [Number.MAX_SAFE_INTEGER, 1],
  ])("never rounds or clamps line %i, byte column %i", (line, column) => {
    expect(map(file.path, at(line, column))).toBeNull();
    expect(map(file.path, at(1, 1), at(line, column))).toBeNull();
  });

  it("rejects a backwards range or invalid text before a column", () => {
    expect(map(file.path, at(3, 1), at(2, 1))).toBeNull();
    expect(sourceMapper([{ ...file, text: "\ud800x" }])(file.path, at(1, 4))).toBeNull();
  });

  it("distinguishes directories, case and normalization, even in reverse diagnostic order", () => {
    const other = { ...file, id: createFileId(crypto), path: "old/é.c", text: "x" };
    const resolve = sourceMapper([file, other]);
    expect(resolve(other.path, at(1, 1))?.fileId).toBe(other.id);
    expect(resolve(file.path, at(4, 1))?.fileId).toBe(file.id);
    expect(resolve(file.path, at(1, 4))?.fileId).toBe(file.id);
    for (const path of ["é.c", "src/É.c", "src/e\u0301.c", "main.c"]) {
      expect(resolve(path, at(1, 1))).toBeNull();
    }
  });

  it("refuses ambiguous paths", () => {
    const resolve = sourceMapper([file, { ...file, id: createFileId(crypto) }]);
    expect(resolve(file.path, at(1, 1))).toBeNull();
  });

  it.each(["", "/a.c", "src/../a.c", "a//b.c", "./a.c", "C:/a.c", "a\\b.c", "a\0b.c", "a\nb.c"])(
    "refuses %j even if supplied by a caller",
    (path) => {
      expect(sourceMapper([{ ...file, path }])(path, at(1, 1))).toBeNull();
    },
  );
});
