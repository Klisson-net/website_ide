// Reading a program's memory import and creating its limited memory (WEB-08),
// with small modules written byte by byte.
import { describe, expect, it } from "vitest";
import { WASM_PAGE } from "../src/limits.ts";
import { programMemory, ProgramMemoryError, readMemoryImport } from "../src/memory.ts";
import { bytes } from "./helpers.ts";

/** An unsigned LEB128 number. */
function u32(value: number): number[] {
  const out: number[] = [];
  let rest = value;
  do {
    const byte = rest % 128;
    rest = Math.floor(rest / 128);
    out.push(rest > 0 ? byte | 0x80 : byte);
  } while (rest > 0);
  return out;
}
const name = (text: string): number[] => [...u32(bytes(text).length), ...bytes(text)];
const vec = (items: number[][]): number[] => [...u32(items.length), ...items.flat()];
const section = (id: number, content: number[]): number[] => [
  id,
  ...u32(content.length),
  ...content,
];
const wasm = (...sections: number[][]): Uint8Array<ArrayBuffer> =>
  new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...sections.flat()]);

/** One function type, `(func)`, for function and tag imports to refer to. */
const types = section(1, vec([[0x60, 0x00, 0x00]]));
const functionImport = (module: string, field: string): number[] => [
  ...name(module),
  ...name(field),
  0x00,
  0x00,
];
const memoryImport = (minimum: number, maximum?: number, field = "memory"): number[] => [
  ...name("env"),
  ...name(field),
  0x02,
  ...(maximum === undefined ? [0x00, ...u32(minimum)] : [0x01, ...u32(minimum), ...u32(maximum)]),
];
const imports = (...entries: number[][]): number[] => section(2, vec(entries));

describe("readMemoryImport", () => {
  it("reads the pages a program needs to start, and its own maximum if it sets one", () => {
    const plain = wasm(
      types,
      imports(functionImport("wasi_snapshot_preview1", "fd_write"), memoryImport(17)),
    );
    const bounded = wasm(imports(memoryImport(2, 10)));

    expect(WebAssembly.validate(plain)).toBe(true);
    expect(readMemoryImport(plain)).toEqual({ initialPages: 17, maximumPages: null });
    expect(readMemoryImport(bounded)).toEqual({ initialPages: 2, maximumPages: 10 });
  });

  it("skips custom sections and every other kind of import", () => {
    const module = wasm(
      section(0, [...name("producers"), 1, 2, 3]),
      types,
      imports(
        functionImport("wasi_snapshot_preview1", "proc_exit"),
        // A table of function references, at least 1 entry.
        [...name("env"), ...name("table"), 0x01, 0x70, 0x00, 0x01],
        // An immutable i32 global, then a nullable function reference.
        [...name("env"), ...name("g"), 0x03, 0x7f, 0x00],
        [...name("env"), ...name("r"), 0x03, 0x63, 0x70, 0x00],
        // An exception tag of type 0.
        [...name("env"), ...name("tag"), 0x04, 0x00, 0x00],
        memoryImport(3),
      ),
      section(0, [...name("name"), 0xff]),
    );

    expect(WebAssembly.validate(module)).toBe(true);
    expect(readMemoryImport(module)).toEqual({ initialPages: 3, maximumPages: null });
  });

  it.each([
    ["no memory", wasm(types, imports(functionImport("env", "f"))), "it imports no memory"],
    [
      "a memory of its own",
      wasm(imports(memoryImport(1)), section(5, vec([[0x00, 0x01]]))),
      "it defines a memory of its own",
    ],
    [
      "two memories",
      wasm(imports(memoryImport(1), memoryImport(1))),
      "it imports more than one memory",
    ],
    [
      "a memory under another name",
      wasm(imports(memoryImport(1, undefined, "mem"))),
      "it imports its memory as env.mem, not env.memory",
    ],
    [
      "a shared memory",
      wasm(imports([...name("env"), ...name("memory"), 0x02, 0x03, 0x01, 0x02])),
      "its memory is shared, 64-bit or has pages of another size",
    ],
    [
      "a 64-bit memory",
      wasm(imports([...name("env"), ...name("memory"), 0x02, 0x04, 0x01])),
      "its memory is shared, 64-bit or has pages of another size",
    ],
    [
      "more than 4 GiB to start",
      wasm(imports(memoryImport(65_537))),
      "it needs more than 4 GiB to start",
    ],
  ])("refuses a module with %s, whose memory could not be limited", (_, module, why) => {
    expect(() => readMemoryImport(module)).toThrow(ProgramMemoryError);
    expect(() => readMemoryImport(module)).toThrow(
      `Klisson runtime: the program's memory cannot be limited: ${why}.`,
    );
  });

  it.each([
    ["cut short", wasm(imports(memoryImport(17))).subarray(0, 20)],
    ["a section longer than the module", wasm([2, 50, 1])],
    ["a number that never ends", wasm([2, 0x80, 0x80, 0x80, 0x80, 0x80, 0x01])],
    ["an unknown kind of import", wasm(imports([...name("env"), ...name("x"), 0x07]))],
  ])("refuses a malformed module: %s", (_, module) => {
    expect(() => readMemoryImport(module)).toThrow(
      /^Klisson runtime: the program's module is malformed: /,
    );
  });
});

describe("programMemory", () => {
  const program = (minimum: number, maximum?: number): Uint8Array =>
    wasm(imports(memoryImport(minimum, maximum)));

  it("starts the memory at the pages the program needs and lets it grow to the limit, no further", () => {
    const result = programMemory(program(17), 32 * WASM_PAGE);
    if (result.kind !== "created") throw new Error("expected a memory");
    const { memory } = result;

    expect(memory.buffer.byteLength).toBe(17 * WASM_PAGE);
    expect(memory.grow(15)).toBe(17);
    expect(memory.buffer.byteLength).toBe(32 * WASM_PAGE);
    // At the limit, growing fails: inside the program, memory.grow returns -1.
    expect(() => memory.grow(1)).toThrow(RangeError);
  });

  it("keeps the program's own maximum when it is smaller than the limit", () => {
    const result = programMemory(program(1, 4), 32 * WASM_PAGE);
    if (result.kind !== "created") throw new Error("expected a memory");

    expect(result.memory.grow(3)).toBe(1);
    expect(() => result.memory.grow(1)).toThrow(RangeError);
  });

  it("starts a program that needs exactly the limit, with no room to grow", () => {
    const result = programMemory(program(8), 8 * WASM_PAGE);
    if (result.kind !== "created") throw new Error("expected a memory");

    expect(result.memory.buffer.byteLength).toBe(8 * WASM_PAGE);
    expect(() => result.memory.grow(1)).toThrow(RangeError);
  });

  it("reports how much a program needs to start when that is more than the limit", () => {
    expect(programMemory(program(9), 8 * WASM_PAGE)).toEqual({
      kind: "too-large",
      neededBytes: 9 * WASM_PAGE,
    });
  });

  it("refuses a program whose memory could not be limited", () => {
    expect(() => programMemory(wasm(types), 8 * WASM_PAGE)).toThrow(ProgramMemoryError);
  });
});
