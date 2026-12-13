/**
 * Runs a linked WASI program with @bjorn3/browser_wasi_shim, in whatever
 * thread calls it: the runner worker in the browser, Node.js in tests.
 *
 * The program gets its name as its only argument, no environment variables,
 * the standard input it is given and no files or directories. Its standard
 * output and error are captured apart, each up to a limit (WEB-07, see
 * streams.ts). Only the `wasi_snapshot_preview1` functions and the program's
 * memory are offered: a module that imports anything else fails to
 * instantiate.
 *
 * The program's memory and output are limited from outside it (WEB-08): its
 * memory is created here with the run's memory limit as its maximum size
 * (memory.ts), and the write that would take its output past the output
 * limit stops it (streams.ts). Its running time cannot be limited from the
 * thread it runs in: BrowserRuntime does that by terminating the runner
 * worker. Checking imports before instantiation and virtual files are WEB-09.
 */
import { WASI, wasi as wasiDefs } from "@bjorn3/browser_wasi_shim";
import { runLimits, type RunLimits } from "./limits.ts";
import { MEMORY_IMPORT, programMemory } from "./memory.ts";
import { PROGRAM_NAME } from "./profile.ts";
import {
  InputFd,
  OutputCapture,
  OutputLimitExceeded,
  StreamFd,
  type CaptureListener,
  type OutputChunk,
  type StreamCounts,
} from "./streams.ts";

export type { OutputChunk } from "./streams.ts";

/** What every result of a program carries: its kept output and how much it wrote. */
interface ProgramOutput {
  /** The kept output, in the order it was written. */
  readonly output: readonly OutputChunk[];
  /** How much was written to each stream and how much was kept. */
  readonly counts: StreamCounts;
}

export type RunResult =
  /** The program ended normally: `main` returned or it called `exit`. */
  | ({ readonly kind: "exited"; readonly exitCode: number } & ProgramOutput)
  /**
   * The program was stopped by an error: a WebAssembly trap (for example
   * `abort()`, an integer division by zero or a stack overflow) or a module
   * that could not be instantiated. `output` holds what it wrote before.
   */
  | ({ readonly kind: "runtime-failure"; readonly message: string } & ProgramOutput)
  /**
   * The program wrote as much as its output limit allows (`bytes`) and was
   * stopped by its next write. `output` and `counts` include the part of
   * that write within the limit.
   */
  | ({
      readonly kind: "limit-exceeded";
      readonly limit: "output";
      readonly bytes: number;
    } & ProgramOutput)
  /**
   * The program needs more memory to start, `neededBytes`, than its memory
   * limit, `bytes`: its stack and its global and static variables do not
   * fit. It did not start.
   */
  | ({
      readonly kind: "limit-exceeded";
      readonly limit: "memory";
      readonly bytes: number;
      readonly neededBytes: number;
    } & ProgramOutput);

export interface ProgramOptions {
  /** The program's standard input, read as given; empty by default. */
  readonly stdin?: Uint8Array;
  /**
   * Overrides DEFAULT_RUN_LIMITS. The output and memory limits apply here;
   * `stdin` is checked by the caller (see BrowserRuntime.run), and the time
   * limits only by BrowserRuntime, which can terminate the thread.
   */
  readonly limits?: Partial<RunLimits>;
  /** Called for each write, as it happens: see OutputCapture. */
  readonly onOutput?: CaptureListener;
}

/** "RuntimeError: unreachable" for an error; the text itself for anything else thrown. */
export const describeError = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

/**
 * Runs `wasm`, a program built with the profile (profile.ts), to its end, or
 * until it writes past its output limit. Rejects with a RangeError for an
 * invalid limit; every other failure is a result.
 */
export async function runProgram(
  wasm: Uint8Array,
  options: ProgramOptions = {},
): Promise<RunResult> {
  const { stdin = new Uint8Array(0), onOutput } = options;
  const limits = runLimits(options.limits);
  const capture = new OutputCapture(limits, onOutput);
  const ended = (): ProgramOutput => ({ output: capture.chunks, counts: capture.counts });
  const wasi = new WASI(
    [PROGRAM_NAME],
    [],
    [new InputFd(stdin), capture.fd("stdout"), capture.fd("stderr")],
    // Without this, the shim logs every WASI call to the console.
    { debug: false },
  );
  gatherWrites(wasi);
  try {
    const module = await WebAssembly.compile(wasm as BufferSource);
    const memory = programMemory(wasm, limits.memory);
    if (memory.kind === "too-large") {
      const { neededBytes } = memory;
      return {
        kind: "limit-exceeded",
        limit: "memory",
        bytes: limits.memory,
        neededBytes,
        ...ended(),
      };
    }
    const instance = await WebAssembly.instantiate(module, {
      [MEMORY_IMPORT.module]: { [MEMORY_IMPORT.name]: memory.memory },
      wasi_snapshot_preview1: wasi.wasiImport,
    });
    const exitCode = wasi.start(instance as unknown as Parameters<typeof wasi.start>[0]);
    return { kind: "exited", exitCode, ...ended() };
  } catch (error) {
    if (error instanceof OutputLimitExceeded) {
      return { kind: "limit-exceeded", limit: "output", bytes: error.limit, ...ended() };
    }
    return { kind: "runtime-failure", message: describeError(error), ...ended() };
  }
}

/**
 * Makes each `fd_write` call one write. The shim hands each part of a
 * gathered write (an iovec) to the file descriptor on its own, and wasi-libc
 * writes a line of standard output as two parts, the buffered text and the
 * newline, so the program's output would arrive in twice as many pieces as
 * it wrote. Joined, a line is one chunk, as one `write` on a real system is.
 *
 * A standard stream is given the write's length and copies only the bytes it
 * keeps (StreamFd), so the runner never holds more of the program's output
 * than the limits allow, however large the write (WEB-08).
 */
function gatherWrites(wasi: WASI): void {
  wasi.wasiImport.fd_write = (
    fd: number,
    iovsPtr: number,
    iovsLen: number,
    nwrittenPtr: number,
  ): number => {
    const target = wasi.fds[fd];
    if (target === undefined) return wasiDefs.ERRNO_BADF;
    const { buffer } = wasi.inst.exports.memory;
    const view = new DataView(buffer);
    const memory = new Uint8Array(buffer);
    const parts = wasiDefs.Ciovec.read_bytes_array(view, iovsPtr, iovsLen);
    let length = 0;
    for (const part of parts) {
      if (part.buf + part.buf_len > memory.length) return wasiDefs.ERRNO_FAULT;
      length += part.buf_len;
    }
    // A copy: the file descriptor may keep it after the program's memory changes.
    const copy = (count: number): Uint8Array => {
      const data = new Uint8Array(count);
      let offset = 0;
      for (const part of parts) {
        if (offset === count) break;
        const take = Math.min(part.buf_len, count - offset);
        data.set(memory.subarray(part.buf, part.buf + take), offset);
        offset += take;
      }
      return data;
    };
    const { ret, nwritten } =
      target instanceof StreamFd ? target.write(length, copy) : target.fd_write(copy(length));
    view.setUint32(nwrittenPtr, nwritten, true);
    return ret;
  };
}
