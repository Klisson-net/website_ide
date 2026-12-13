/**
 * The program's memory, limited from outside the program (WEB-08).
 *
 * A WebAssembly program's memory can grow until the program's own declared
 * maximum, and clang declares none: left alone, a program allocating in a
 * loop could grow to 4 GiB and take the page down with it. So programs are
 * linked with `--import-memory` (profile.ts): instead of defining a memory,
 * the program asks the runner for one, and the runner creates it with the
 * run's memory limit as its maximum size. The browser then refuses to grow it
 * any further: `memory.grow` fails, so `malloc` returns NULL, as on a
 * computer that has run out of memory.
 *
 * The runner has to know how many pages the program needs at start (its
 * stack and its global and static variables), which the JavaScript API does
 * not tell, so this module reads it from the module's import section. A
 * program that does not import exactly one memory, in the form the profile
 * produces, is refused: a memory of its own would not be limited.
 *
 * Nothing here touches the page or a worker, so the same code runs in the
 * runner worker and in Node.js tests.
 */
import { WASM_PAGE } from "./limits.ts";

/** The program's memory cannot be limited: it is malformed or not in the expected form. */
export class ProgramMemoryError extends Error {
  override name = "ProgramMemoryError";
}

/** The memory a program imports, read from its import section. */
export interface MemoryImport {
  /** The pages the program needs to start: its stack and its global and static variables. */
  readonly initialPages: number;
  /** The most pages the program itself allows, or null when it sets no maximum. */
  readonly maximumPages: number | null;
}

/** Where the profile's programs import their memory from: `env.memory`, wasm-ld's default. */
export const MEMORY_IMPORT = Object.freeze({ module: "env", name: "memory" });

const SECTION_IMPORT = 2;
const SECTION_MEMORY = 5;
const KIND_FUNCTION = 0x00;
const KIND_TABLE = 0x01;
const KIND_MEMORY = 0x02;
const KIND_GLOBAL = 0x03;
const KIND_TAG = 0x04;
/** Reference types written with a heap type after them: `(ref null ht)` and `(ref ht)`. */
const REF_NULL = 0x63;
const REF = 0x64;
/** Limits flags: bit 0, a maximum follows; bit 1, shared; bit 2, 64-bit; bit 3, custom page size. */
const HAS_MAXIMUM = 0x01;
/** The most pages a 32-bit memory can have: 4 GiB. */
const MAX_PAGES = 65_536;

/** Reads a WebAssembly binary, refusing to read past its end. */
class Reader {
  readonly #bytes: Uint8Array;
  #position: number;
  readonly #end: number;

  constructor(bytes: Uint8Array, start: number, end: number) {
    this.#bytes = bytes;
    this.#position = start;
    this.#end = end;
  }

  get position(): number {
    return this.#position;
  }

  get done(): boolean {
    return this.#position >= this.#end;
  }

  byte(): number {
    if (this.#position >= this.#end) throw malformed("it ends too early");
    return this.#bytes[this.#position++] ?? 0;
  }

  /** An unsigned LEB128 number of up to 32 bits. */
  u32(): number {
    let result = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const byte = this.byte();
      result += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) {
        if (result > 0xffff_ffff) throw malformed("a number is too large");
        return result;
      }
    }
    throw malformed("a number is too long");
  }

  /** A signed LEB128 number of up to 33 bits, skipped: a heap type. */
  skipS33(): void {
    for (let count = 0; count < 5; count++) {
      if ((this.byte() & 0x80) === 0) return;
    }
    throw malformed("a number is too long");
  }

  skip(count: number): void {
    if (count > this.#end - this.#position) throw malformed("it ends too early");
    this.#position += count;
  }

  /** A name: its length, then its UTF-8 bytes. */
  name(): string {
    const length = this.u32();
    const start = this.#position;
    this.skip(length);
    return new TextDecoder().decode(this.#bytes.subarray(start, start + length));
  }
}

const malformed = (why: string): ProgramMemoryError =>
  new ProgramMemoryError(`Klisson runtime: the program's module is malformed: ${why}.`);

const refused = (why: string): ProgramMemoryError =>
  new ProgramMemoryError(`Klisson runtime: the program's memory cannot be limited: ${why}.`);

/** A value type: one byte, or a reference type with its heap type. */
function skipValueType(reader: Reader): void {
  const type = reader.byte();
  if (type === REF_NULL || type === REF) reader.skipS33();
}

/**
 * A table's or memory's limits: a minimum and, if present, a maximum. Limits
 * that are shared, 64-bit or have pages of another size are refused rather
 * than read, as the profile never produces them.
 */
function readLimits(reader: Reader, of: string): { minimum: number; maximum: number | null } {
  const flags = reader.byte();
  if ((flags & ~HAS_MAXIMUM) !== 0) {
    throw refused(`its ${of} is shared, 64-bit or has pages of another size`);
  }
  const minimum = reader.u32();
  const maximum = (flags & HAS_MAXIMUM) !== 0 ? reader.u32() : null;
  return { minimum, maximum };
}

/**
 * The memory `wasm` imports. Throws a ProgramMemoryError unless the module
 * imports exactly one memory, from `env.memory`, 32-bit, not shared, with
 * normal 64 KiB pages, and defines none of its own. Call it on a module that
 * `WebAssembly.compile` accepted, which has already checked the binary.
 */
export function readMemoryImport(wasm: Uint8Array): MemoryImport {
  const reader = new Reader(wasm, 8, wasm.length);
  let found: MemoryImport | null = null;
  while (!reader.done) {
    const id = reader.byte();
    const size = reader.u32();
    const end = reader.position + size;
    if (end > wasm.length) throw malformed("a section ends after the module");
    const section = new Reader(wasm, reader.position, end);
    if (id === SECTION_IMPORT) {
      const count = section.u32();
      for (let index = 0; index < count; index++) {
        const module = section.name();
        const name = section.name();
        const kind = section.byte();
        switch (kind) {
          case KIND_FUNCTION:
            section.u32();
            break;
          case KIND_TABLE:
            skipValueType(section);
            readLimits(section, "imported table");
            break;
          case KIND_MEMORY: {
            const limits = readLimits(section, "memory");
            if (found !== null) throw refused("it imports more than one memory");
            if (module !== MEMORY_IMPORT.module || name !== MEMORY_IMPORT.name) {
              throw refused(`it imports its memory as ${module}.${name}, not env.memory`);
            }
            if (limits.minimum > MAX_PAGES) throw refused("it needs more than 4 GiB to start");
            found = { initialPages: limits.minimum, maximumPages: limits.maximum };
            break;
          }
          case KIND_GLOBAL:
            skipValueType(section);
            section.byte();
            break;
          case KIND_TAG:
            section.byte();
            section.u32();
            break;
          default:
            throw malformed(`an import has an unknown kind, ${String(kind)}`);
        }
      }
    } else if (id === SECTION_MEMORY && section.u32() > 0) {
      throw refused("it defines a memory of its own");
    }
    reader.skip(size);
  }
  if (found === null) throw refused("it imports no memory");
  return found;
}

/** The memory a run gives its program, or how much the program would need to start. */
export type ProgramMemory =
  | { readonly kind: "created"; readonly memory: WebAssembly.Memory }
  /** The program needs more than the limit before it runs a single instruction. */
  | { readonly kind: "too-large"; readonly neededBytes: number };

/**
 * Creates the memory for `wasm`, with as many pages as it needs to start and
 * `limitBytes` (a whole number of pages) as its maximum, or less if the
 * program itself asks for less. Throws a ProgramMemoryError for a module
 * whose memory cannot be limited (see readMemoryImport).
 */
export function programMemory(wasm: Uint8Array, limitBytes: number): ProgramMemory {
  const { initialPages, maximumPages } = readMemoryImport(wasm);
  const limitPages = Math.floor(limitBytes / WASM_PAGE);
  if (initialPages > limitPages) {
    return { kind: "too-large", neededBytes: initialPages * WASM_PAGE };
  }
  const maximum = maximumPages === null ? limitPages : Math.min(limitPages, maximumPages);
  return {
    kind: "created",
    memory: new WebAssembly.Memory({ initial: initialPages, maximum }),
  };
}
