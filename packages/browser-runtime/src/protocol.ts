/**
 * Messages between the page and the two workers. Every message carries the
 * run's ID, so a message that arrives late from an earlier run is ignored.
 */
import type { BundleErrorCode, BundleProgress } from "@klisson/toolchain";
import type { RunLimits } from "./limits.ts";
import type { RunResult } from "./run.ts";
import type { OutputChunk, StreamCounts } from "./streams.ts";
import type { VirtualFile } from "./virtual-files.ts";

/** Page to compiler worker: build one C file. */
export interface BuildRequest {
  readonly kind: "build";
  readonly runId: number;
  /** Where the bundle folders are served, e.g. "https://example.org/toolchain/". */
  readonly bundleBaseUrl: string;
  /** The bytes of main.c, captured when Run was pressed. */
  readonly source: Uint8Array;
}

/** Compiler worker to page. */
export type CompilerMessage =
  /** The toolchain is downloading, or being checked from the browser cache. */
  | { readonly kind: "progress"; readonly runId: number; readonly progress: BundleProgress }
  /**
   * "starting": the verified toolchain is being activated and its WebAssembly
   * compiled, once per worker. "compiling": clang is building main.c.
   */
  | { readonly kind: "stage"; readonly runId: number; readonly stage: "starting" | "compiling" }
  | {
      readonly kind: "built";
      readonly runId: number;
      readonly diagnostics: string;
      readonly wasm: Uint8Array;
    }
  | { readonly kind: "build-failed"; readonly runId: number; readonly diagnostics: string }
  /** The toolchain could not be downloaded or verified (WEB-02, WEB-03). */
  | {
      readonly kind: "toolchain-failed";
      readonly runId: number;
      readonly code: BundleErrorCode;
      readonly file: string;
      readonly message: string;
      readonly retryable: boolean;
    }
  /** Anything else that went wrong in the worker. */
  | { readonly kind: "failed"; readonly runId: number; readonly message: string };

/** Page to runner worker: run a linked program. */
export interface RunRequest {
  readonly kind: "run";
  readonly runId: number;
  readonly wasm: Uint8Array;
  /** Standard input, already checked against `limits.stdin`. */
  readonly stdin: Uint8Array;
  /** The files in the program's directory when it starts, already checked against the file limits. */
  readonly files: readonly VirtualFile[];
  /**
   * The run's limits, already checked. The runner applies the output,
   * memory and file limits; the page applies the time limits by terminating it.
   */
  readonly limits: RunLimits;
}

/** How the program ended, without its output: the page has it from the "output" messages. */
export type ProgramEnded = RunResult extends infer Result
  ? Result extends unknown
    ? Omit<Result, "output">
    : never
  : never;

/**
 * `result` without its output, for the "ran" message; every other field is
 * kept. Its files' buffers are the runner's own copies, so the runner can
 * transfer them (`transferables`).
 */
export function programEnded(result: RunResult): ProgramEnded {
  const ended: Record<string, unknown> = { ...result };
  delete ended["output"];
  return ended as ProgramEnded;
}

/** Runner worker to page. */
export type RunnerMessage =
  /**
   * Output written since the last message, in order, and the counts so far.
   * Sent while the program runs (see forward.ts); `chunks` can be empty when
   * only the counts changed.
   */
  | {
      readonly kind: "output";
      readonly runId: number;
      readonly chunks: readonly OutputChunk[];
      readonly counts: StreamCounts;
    }
  /**
   * The program ended, leaving its directory as `result.files`. Every
   * "output" message was sent before this one.
   */
  | { readonly kind: "ran"; readonly runId: number; readonly result: ProgramEnded };

/** The buffers a "ran" message can hand over instead of copying: those of the program's files. */
export function transferables(ended: ProgramEnded): ArrayBuffer[] {
  return ended.files.map((file) => file.data.buffer as ArrayBuffer);
}
