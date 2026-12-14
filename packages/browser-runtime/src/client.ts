/**
 * The page's side of the browser runtime: builds a C file in the compiler
 * worker, then runs the program in a fresh runner worker. Compiling and
 * running happen off the page's main thread, so the page stays usable
 * meanwhile (WEB-06).
 *
 * A run can be stopped at any stage. Stopping terminates the worker that is
 * busy, which is the only way to interrupt clang or a WebAssembly program, and
 * so releases its memory at once.
 *
 * The program reads the standard input given with the run, and its output
 * reaches the page while it runs, each stream kept up to its limit (WEB-07).
 *
 * Limits end a run by themselves (WEB-08): the page stops a build or a
 * program that takes longer than its time limit, the same way Stop does, and
 * the runner stops a program that writes more than its output limit or needs
 * more memory than its memory limit to start (limits.ts).
 *
 * The program gets only the capabilities the runner grants, and a directory
 * holding the run's input files (WEB-09). A program that asks for more is
 * refused before it starts. The directory is thrown away with the runner
 * worker; the outcome carries the files it held at the end.
 */
import type { BundleErrorCode, BundleProgress } from "@klisson/toolchain";
import type { RefusedImport } from "./capabilities.ts";
import type { OutputBatch } from "./forward.ts";
import { runLimits, type RunLimits } from "./limits.ts";
import type {
  BuildRequest,
  CompilerMessage,
  ProgramEnded,
  RunnerMessage,
  RunRequest,
} from "./protocol.ts";
import { NO_OUTPUT, type OutputChunk, type StreamCounts } from "./streams.ts";
import { checkVirtualFiles, type FileLimitName, type VirtualFile } from "./virtual-files.ts";

/** The parts of a Worker the runtime uses, so tests can supply their own. */
export interface WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

export interface BrowserRuntimeOptions {
  /** Where the toolchain bundle folders are served, e.g. "https://example.org/toolchain/". */
  readonly bundleBaseUrl: string;
  /** For tests: creates the compiler worker. Defaults to compiler-worker.ts. */
  readonly createCompilerWorker?: () => WorkerLike;
  /** For tests: creates a runner worker. Defaults to runner-worker.ts. */
  readonly createRunnerWorker?: () => WorkerLike;
}

export interface RunOptions {
  /**
   * The program's standard input, given in full before it starts: reading
   * past its end gives end of file. Empty by default. The caller passes a
   * copy it no longer changes. Longer than `limits.stdin`, the run is refused.
   */
  readonly stdin?: Uint8Array;
  /**
   * The files in the program's directory when it starts; none by default.
   * The program works on copies, so these are never changed. Files that
   * break the path rules or the file limits refuse the run (see
   * checkVirtualFiles).
   */
  readonly files?: readonly VirtualFile[];
  /**
   * Overrides DEFAULT_RUN_LIMITS for this run: the stream limits, the build
   * and run time limits, and the program's memory, output and file limits.
   */
  readonly limits?: Partial<RunLimits>;
  /** Called each time the run reaches a stage, and for download progress. */
  readonly onStage?: (stage: RunStage) => void;
  /**
   * Called with the program's output while it runs, in the order written:
   * the kept chunks since the last call (possibly none) and the counts so far.
   * Adjacent writes to the same stream may share a chunk.
   */
  readonly onOutput?: (batch: OutputBatch) => void;
  /**
   * Aborting it stops the run: the busy worker is terminated and `run`
   * resolves with a "stopped" outcome straight away. A signal that is
   * already aborted stops the run before any worker starts.
   */
  readonly signal?: AbortSignal;
}

/** Where a run is. Download progress is reported as often as data arrives. */
export type RunStage =
  /** The toolchain is downloading, or being checked from the browser cache. */
  | { readonly stage: "toolchain"; readonly progress: BundleProgress }
  /** The verified compiler is being prepared, once per page. */
  | { readonly stage: "starting" }
  | { readonly stage: "compiling" }
  | { readonly stage: "running" };

/** The name of a stage: "toolchain", "starting", "compiling" or "running". */
export type RunStageName = RunStage["stage"];

/**
 * How a run ended. Provisional: CORE-05 defines the shared result contract.
 *
 * Whenever the program ran, `output` holds its kept output in the order it was
 * written and `counts` how many bytes each stream received and kept: a stream
 * that reached its limit has `written > kept`. `files` holds the files its
 * directory held at the end and `fileLimit` the first file limit it reached
 * (see ProgramOutcome).
 */
export type RunOutcome =
  /** The program ended normally, with an exit code. */
  | ({ readonly kind: "exited"; readonly exitCode: number } & EndedOutcome)
  /** The program was stopped by a trap or could not start. */
  | ({ readonly kind: "runtime-failure"; readonly message: string } & EndedOutcome)
  /**
   * The program asks for something no program is given, such as network
   * access, and did not start (WEB-09). `imports` lists what it asked for.
   */
  | ({ readonly kind: "refused"; readonly imports: readonly RefusedImport[] } & EndedOutcome)
  /** The compiler or linker reported errors; nothing ran. */
  | { readonly kind: "build-failed"; readonly diagnostics: string }
  /** The toolchain could not be downloaded or verified; running again retries. */
  | {
      readonly kind: "toolchain-failed";
      readonly code: BundleErrorCode;
      readonly file: string;
      readonly message: string;
      readonly retryable: boolean;
    }
  /**
   * The program was stopped while running. It produced no exit code.
   * `output` and `counts` are what reached the page before it was stopped;
   * `diagnostics` holds the build's warnings. Its files went with its worker.
   */
  | ({ readonly kind: "stopped"; readonly during: "running" } & StoppedOutcome)
  /**
   * The run was stopped before its program started: while the toolchain was
   * loading or starting, while compiling, or (`null`) before any stage began.
   */
  | {
      readonly kind: "stopped";
      readonly during: Exclude<RunStageName, "running"> | null;
    }
  /**
   * A limit ended the run (WEB-08). "build-time": clang took longer than
   * `ms` to compile and link main.c and was stopped with its worker, so
   * nothing ran.
   */
  | { readonly kind: "limit-exceeded"; readonly limit: "build-time"; readonly ms: number }
  /**
   * "run-time": the program ran longer than `ms` and its runner worker was
   * terminated, with its files. "output": it had written as much as `bytes`
   * allows, and its next write stopped it. "memory": it needs `neededBytes`
   * to start, more than `bytes`, and did not start. Each carries the build's
   * warnings, and the output and counts that reached the page.
   */
  | ({
      readonly kind: "limit-exceeded";
      readonly limit: "run-time";
      readonly ms: number;
    } & StoppedOutcome)
  | ({
      readonly kind: "limit-exceeded";
      readonly limit: "output";
      readonly bytes: number;
    } & EndedOutcome)
  | ({
      readonly kind: "limit-exceeded";
      readonly limit: "memory";
      readonly bytes: number;
      readonly neededBytes: number;
    } & EndedOutcome)
  /** The runtime itself failed, for example a worker that could not start. */
  | { readonly kind: "failed"; readonly message: string };

/** What an outcome carries whenever the program was built: see RunOutcome. */
export interface ProgramOutcome {
  /** Compiler warnings, if any. */
  readonly diagnostics: string;
  readonly output: readonly OutputChunk[];
  readonly counts: StreamCounts;
  /**
   * The files in the program's directory when it ended, input files
   * included, or null when it was stopped from outside (Stop or the run
   * time limit): its directory went with its worker.
   */
  readonly files: readonly VirtualFile[] | null;
  /**
   * The first file limit the program reached (a write or creation then
   * failed with ENOSPC), or null; null too when its files are unknown.
   */
  readonly fileLimit: FileLimitName | null;
}

/** A program that ended in its runner, which sent back its files. */
type EndedOutcome = ProgramOutcome & { readonly files: readonly VirtualFile[] };

/** A program stopped from outside: its files went with its worker. */
type StoppedOutcome = ProgramOutcome & { readonly files: null; readonly fileLimit: null };

type Built = { readonly kind: "built"; readonly diagnostics: string; readonly wasm: Uint8Array };
/** How the compiler worker's part of a run can end. */
type BuildEnd =
  Built | Extract<RunOutcome, { kind: "build-failed" | "toolchain-failed" | "failed" }>;
/** How the runner worker's part of a run can end. */
type ProgramEnd = ProgramEnded | Extract<RunOutcome, { kind: "failed" }>;
/** What reached the page from the program, kept whether it ended or was stopped. */
interface Received {
  readonly output: OutputChunk[];
  counts: StreamCounts;
}
/** The stages the compiler worker reports. */
type BuildStage = Exclude<RunStage, { stage: "running" }>;

/** What a phase of a run resolves with when the run was stopped. */
const STOPPED = Symbol("stopped");
type Stopped = typeof STOPPED;
/** What a phase of a run resolves with when its time limit passed first. */
const TIMED_OUT = Symbol("timed out");
type TimedOut = typeof TIMED_OUT;

const noop = (): void => undefined;

const compilerWorker = (): WorkerLike =>
  new Worker(new URL("./compiler-worker.ts", import.meta.url), {
    type: "module",
    name: "klisson-compiler",
  });

const runnerWorker = (): WorkerLike =>
  new Worker(new URL("./runner-worker.ts", import.meta.url), {
    type: "module",
    name: "klisson-runner",
  });

const workerError = (event: ErrorEvent, which: string): string =>
  event.message ? `The ${which} stopped: ${event.message}` : `The ${which} stopped unexpectedly.`;

export class BrowserRuntime {
  readonly #bundleBaseUrl: string;
  readonly #createCompilerWorker: () => WorkerLike;
  readonly #createRunnerWorker: () => WorkerLike;
  #compiler: WorkerLike | null = null;
  #runId = 0;
  /** Aborted to stop the current run; null when no run is in progress. */
  #stop: AbortController | null = null;

  constructor(options: BrowserRuntimeOptions) {
    this.#bundleBaseUrl = options.bundleBaseUrl;
    this.#createCompilerWorker = options.createCompilerWorker ?? compilerWorker;
    this.#createRunnerWorker = options.createRunnerWorker ?? runnerWorker;
  }

  /** True from the start of `run` until its outcome is known. */
  get busy(): boolean {
    return this.#stop !== null;
  }

  /**
   * Builds `source`, the bytes of main.c, as strict C17 and runs it with
   * `options.stdin` and `options.files`. The caller passes copies it no
   * longer changes: edits made during the run do not affect it. One run at a
   * time; `options.signal` stops it, and `options.limits` bound it.
   *
   * Rejects with a RangeError, before anything starts, for an invalid limit,
   * a standard input longer than its limit, or input files that break the
   * path rules or the file limits (a VirtualFilesError).
   */
  async run(source: Uint8Array, options: RunOptions = {}): Promise<RunOutcome> {
    if (this.#stop !== null) throw new Error("Klisson runtime: a run is already in progress.");
    const { onStage = noop, onOutput = noop, signal, stdin = new Uint8Array(0) } = options;
    const { files = [] } = options;
    const limits = runLimits(options.limits);
    if (stdin.length > limits.stdin) {
      throw new RangeError(
        `Klisson runtime: the standard input is ${String(stdin.length)} bytes, more than the ${String(limits.stdin)}-byte limit.`,
      );
    }
    checkVirtualFiles(files, limits);
    // The run's own controller, so that dispose() can stop it too.
    const stop = new AbortController();
    const forward = (): void => {
      stop.abort(signal?.reason);
    };
    if (signal?.aborted === true) forward();
    else signal?.addEventListener("abort", forward);
    this.#stop = stop;
    const runId = ++this.#runId;
    let during: BuildStage["stage"] | null = null;
    try {
      const built = await this.#build(runId, source, stop.signal, limits.buildTime, (stage) => {
        during = stage.stage;
        onStage(stage);
      });
      if (built === STOPPED) return { kind: "stopped", during };
      if (built === TIMED_OUT)
        return { kind: "limit-exceeded", limit: "build-time", ms: limits.buildTime };
      if (built.kind !== "built") return built;
      onStage({ stage: "running" });
      const received: Received = { output: [], counts: NO_OUTPUT };
      const ran = await this.#runProgram(
        runId,
        { kind: "run", runId, wasm: built.wasm, stdin, files, limits },
        stop.signal,
        (batch) => {
          received.output.push(...batch.chunks);
          received.counts = batch.counts;
          onOutput(batch);
        },
      );
      const { diagnostics } = built;
      // A program stopped from outside leaves no files: they were in its worker.
      const gone = { diagnostics, ...received, files: null, fileLimit: null } as const;
      if (ran === STOPPED) return { kind: "stopped", during: "running", ...gone };
      if (ran === TIMED_OUT) {
        return { kind: "limit-exceeded", limit: "run-time", ms: limits.runTime, ...gone };
      }
      if (ran.kind === "failed") return ran;
      // The program's final counts include writes past a limit made after the last batch.
      return { ...ran, diagnostics, output: received.output };
    } finally {
      signal?.removeEventListener("abort", forward);
      this.#stop = null;
    }
  }

  /**
   * Stops the current run, if any, and ends the compiler worker, releasing
   * the compiler's memory. The runtime stays usable: a later run starts a new
   * compiler worker, which loads the toolchain again (from the browser cache
   * when it is there).
   */
  dispose(): void {
    this.#stop?.abort();
    if (this.#compiler !== null) this.#endCompiler(this.#compiler);
  }

  #endCompiler(compiler: WorkerLike): void {
    compiler.terminate();
    if (this.#compiler === compiler) this.#compiler = null;
  }

  #build(
    runId: number,
    source: Uint8Array,
    signal: AbortSignal,
    buildTime: number,
    onStage: (stage: BuildStage) => void,
  ): Promise<BuildEnd | Stopped | TimedOut> {
    if (signal.aborted) return Promise.resolve(STOPPED);
    const compiler = (this.#compiler ??= this.#createCompilerWorker());
    // A build cannot be interrupted inside clang, so stopping it, or its time
    // limit, ends the compiler worker; the next run starts a new one.
    return phase<BuildEnd>(
      compiler,
      signal,
      () => {
        this.#endCompiler(compiler);
      },
      (settle, startClock) => {
        compiler.onmessage = (event) => {
          const message = event.data as CompilerMessage;
          if (message.runId !== runId) return;
          switch (message.kind) {
            case "progress":
              onStage({ stage: "toolchain", progress: message.progress });
              return;
            case "stage":
              // Only clang's own work counts against the build time limit.
              if (message.stage === "compiling") startClock(buildTime);
              onStage({ stage: message.stage });
              return;
            case "built":
              settle({ kind: "built", diagnostics: message.diagnostics, wasm: message.wasm });
              return;
            case "build-failed":
              settle({ kind: "build-failed", diagnostics: message.diagnostics });
              return;
            case "toolchain-failed": {
              const { code, file, message: text, retryable } = message;
              settle({ kind: "toolchain-failed", code, file, message: text, retryable });
              return;
            }
            case "failed":
              settle({ kind: "failed", message: message.message });
              return;
          }
        };
        compiler.onerror = (event) => {
          // The worker could not start or failed outside a build: replace it.
          event.preventDefault();
          this.#endCompiler(compiler);
          settle({ kind: "failed", message: workerError(event, "compiler") });
        };
        compiler.postMessage({
          kind: "build",
          runId,
          bundleBaseUrl: this.#bundleBaseUrl,
          source,
        } satisfies BuildRequest);
      },
    );
  }

  #runProgram(
    runId: number,
    request: RunRequest,
    signal: AbortSignal,
    onOutput: (batch: OutputBatch) => void,
  ): Promise<ProgramEnd | Stopped | TimedOut> {
    if (signal.aborted) return Promise.resolve(STOPPED);
    const runner = this.#createRunnerWorker();
    const end = (): void => {
      // The program's memory goes with its worker.
      runner.terminate();
    };
    return phase<ProgramEnd>(runner, signal, end, (settle, startClock) => {
      runner.onmessage = (event) => {
        const message = event.data as RunnerMessage;
        if (message.runId !== runId) return;
        if (message.kind === "output") {
          onOutput({ chunks: message.chunks, counts: message.counts });
        } else {
          settle(message.result);
        }
      };
      runner.onerror = (event) => {
        event.preventDefault();
        settle({ kind: "failed", message: workerError(event, "program runner") });
      };
      runner.postMessage(request);
      // A WebAssembly program never gives its worker a turn, so only the
      // page can measure its time, and only terminating the worker stops it.
      startClock(request.limits.runTime);
    }).finally(end);
  }
}

/**
 * One phase of a run in `worker`. `start` sets the worker's handlers and
 * posts the request; they call `settle` with the phase's result. Aborting
 * `signal` first calls `stop`, which terminates the worker, then settles with
 * STOPPED. `start` may call `startClock(ms)` once to give the phase a time
 * limit: if the phase has not settled `ms` milliseconds later, `stop` is
 * called the same way and the phase settles with TIMED_OUT. Whatever ends
 * the phase, the clock is cleared and the worker's handlers are removed
 * afterwards, so the worker no longer holds this run's callbacks, and a late
 * message is ignored.
 */
function phase<T>(
  worker: WorkerLike,
  signal: AbortSignal,
  stop: () => void,
  start: (settle: (result: T) => void, startClock: (ms: number) => void) => void,
): Promise<T | Stopped | TimedOut> {
  return new Promise((resolve) => {
    let settled = false;
    let clock: ReturnType<typeof setTimeout> | undefined;
    const settle = (result: T | Stopped | TimedOut): void => {
      if (settled) return;
      settled = true;
      clearTimeout(clock);
      signal.removeEventListener("abort", onAbort);
      worker.onmessage = null;
      worker.onerror = null;
      resolve(result);
    };
    const end = (result: Stopped | TimedOut): void => {
      stop();
      settle(result);
    };
    const onAbort = (): void => {
      end(STOPPED);
    };
    const startClock = (ms: number): void => {
      if (settled || clock !== undefined) return;
      clock = setTimeout(() => {
        end(TIMED_OUT);
      }, ms);
    };
    signal.addEventListener("abort", onAbort);
    start(settle, startClock);
  });
}
