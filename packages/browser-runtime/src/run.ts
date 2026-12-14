/**
 * Runs a linked WASI program with @bjorn3/browser_wasi_shim, in whatever
 * thread calls it: the runner worker in the browser, Node.js in tests.
 *
 * The program gets its name as its only argument, no environment variables,
 * the standard input it is given and one directory, `/`, holding the run's
 * input files (WEB-09, virtual-files.ts). Its standard output and error are
 * captured apart, each up to a limit (WEB-07, see streams.ts).
 *
 * Before it starts, its imports are checked (WEB-09, capabilities.ts): a
 * program that asks for anything beyond its memory and the granted WASI
 * functions is refused, and the import object holds nothing else anyway
 * (host.ts).
 *
 * The program's memory and output are limited from outside it (WEB-08): its
 * memory is created here with the run's memory limit as its maximum size
 * (memory.ts), and the write that would take its output past the output
 * limit stops it (streams.ts). Its files are limited the same way, by the
 * directory that holds them (file-system.ts). Its running time cannot be
 * limited from the thread it runs in: BrowserRuntime does that by
 * terminating the runner worker.
 */
import { refusedImports, type RefusedImport } from "./capabilities.ts";
import { VirtualFileSystem } from "./file-system.ts";
import { WasiHost } from "./host.ts";
import { runLimits, type RunLimits } from "./limits.ts";
import { programMemory } from "./memory.ts";
import { PROGRAM_NAME } from "./profile.ts";
import {
  InputFd,
  OutputCapture,
  OutputLimitExceeded,
  type CaptureListener,
  type OutputChunk,
  type StreamCounts,
} from "./streams.ts";
import { checkVirtualFiles, type FilesAfterRun, type VirtualFile } from "./virtual-files.ts";

export type { OutputChunk } from "./streams.ts";

/**
 * What every result of a program carries: its kept output, how much it
 * wrote, and its directory as the program left it (`files`, `fileLimit`).
 */
interface ProgramOutput extends FilesAfterRun {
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
    } & ProgramOutput)
  /**
   * The program asks for something no program is given (WEB-09): `imports`
   * lists every import the runner refused, with the capability it belongs
   * to. It did not start, so it wrote nothing and its files are the input
   * files.
   */
  | ({ readonly kind: "refused"; readonly imports: readonly RefusedImport[] } & ProgramOutput);

export interface ProgramOptions {
  /** The program's standard input, read as given; empty by default. */
  readonly stdin?: Uint8Array;
  /**
   * The files in the program's directory when it starts; none by default.
   * They are copied: the program's changes never reach these arrays.
   */
  readonly files?: readonly VirtualFile[];
  /**
   * Overrides DEFAULT_RUN_LIMITS. The output, memory and file limits apply here;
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
 * invalid limit and a VirtualFilesError (a RangeError) for input files that
 * break the rules or the file limits; every other failure is a result.
 */
export async function runProgram(
  wasm: Uint8Array,
  options: ProgramOptions = {},
): Promise<RunResult> {
  const { stdin = new Uint8Array(0), files = [], onOutput } = options;
  const limits = runLimits(options.limits);
  checkVirtualFiles(files, limits);
  const capture = new OutputCapture(limits, onOutput);
  const directory = new VirtualFileSystem(files, limits);
  const ended = (): ProgramOutput => ({
    output: capture.chunks,
    counts: capture.counts,
    files: directory.files(),
    fileLimit: directory.limitReached,
  });
  try {
    const module = await WebAssembly.compile(wasm as BufferSource);
    const refused = refusedImports(module);
    if (refused.length > 0) return { kind: "refused", imports: refused, ...ended() };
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
    const stdio = [new InputFd(stdin), capture.fd("stdout"), capture.fd("stderr")] as const;
    const host = new WasiHost([PROGRAM_NAME], stdio, directory, memory.memory);
    const instance = await WebAssembly.instantiate(module, host.imports);
    const exitCode = host.start(instance);
    return { kind: "exited", exitCode, ...ended() };
  } catch (error) {
    if (error instanceof OutputLimitExceeded) {
      return { kind: "limit-exceeded", limit: "output", bytes: error.limit, ...ended() };
    }
    return { kind: "runtime-failure", message: describeError(error), ...ended() };
  }
}
