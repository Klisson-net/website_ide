// The page side of the runtime, with scripted workers in place of real ones.
import type { BundleProgress } from "@klisson/toolchain";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BrowserRuntime,
  type RunOptions,
  type RunOutcome,
  type RunStage,
  type WorkerLike,
} from "../src/client.ts";
import type {
  BuildRequest,
  CompilerMessage,
  ProgramEnded,
  RunnerMessage,
  RunRequest,
} from "../src/protocol.ts";
import { DEFAULT_RUN_LIMITS, type RunLimits } from "../src/limits.ts";
import { NO_OUTPUT, type StreamCounts } from "../src/streams.ts";

/** A worker whose replies the test writes: `reply` is called with each posted message. */
class ScriptedWorker implements WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  readonly posted: unknown[] = [];
  terminated = false;

  constructor(private readonly reply: (message: unknown, worker: ScriptedWorker) => void) {}

  postMessage(message: unknown): void {
    this.posted.push(message);
    // Like a real worker, answer after the current task.
    queueMicrotask(() => {
      this.reply(message, this);
    });
  }

  terminate(): void {
    this.terminated = true;
  }

  send(data: CompilerMessage | RunnerMessage): void {
    this.onmessage?.({ data } as MessageEvent);
  }

  fail(message: string): void {
    this.onerror?.({ message, preventDefault: () => undefined } as ErrorEvent);
  }
}

const progress: BundleProgress = {
  file: "llvm.core.wasm",
  attempt: 1,
  doneBytes: 10,
  totalBytes: 100,
  source: "network",
};
const wasm = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
const hello = new TextEncoder().encode('int main(void) { puts("hi"); }\n');
const hi = { stream: "stdout", bytes: new TextEncoder().encode("hi\n") } as const;
const afterHi: StreamCounts = { stdout: { written: 3, kept: 3 }, stderr: { written: 0, kept: 0 } };
/** A program that left no files: none were given, and it wrote none. */
const NO_FILES = { files: [], fileLimit: null } as const;
const exited: ProgramEnded = { kind: "exited", exitCode: 0, counts: afterHi, ...NO_FILES };

/** A compiler that downloads, starts, compiles and succeeds; and a runner that exits. */
function setup(
  compile: (request: BuildRequest, worker: ScriptedWorker) => void = (request, worker) => {
    const { runId } = request;
    worker.send({ kind: "progress", runId, progress });
    worker.send({ kind: "stage", runId, stage: "starting" });
    worker.send({ kind: "stage", runId, stage: "compiling" });
    worker.send({ kind: "built", runId, diagnostics: "a warning\n", wasm });
  },
  run: (request: RunRequest, worker: ScriptedWorker) => void = (request, worker) => {
    worker.send({ kind: "output", runId: request.runId, chunks: [hi], counts: afterHi });
    worker.send({ kind: "ran", runId: request.runId, result: exited });
  },
) {
  const compilers: ScriptedWorker[] = [];
  const runners: ScriptedWorker[] = [];
  const runtime = new BrowserRuntime({
    bundleBaseUrl: "https://ide.example/toolchain/",
    createCompilerWorker: () => {
      const worker = new ScriptedWorker((message, self) => {
        compile(message as BuildRequest, self);
      });
      compilers.push(worker);
      return worker;
    },
    createRunnerWorker: () => {
      const worker = new ScriptedWorker((message, self) => {
        run(message as RunRequest, self);
      });
      runners.push(worker);
      return worker;
    },
  });
  return { runtime, compilers, runners };
}

describe("BrowserRuntime", () => {
  it("builds in the compiler worker, runs in a new runner worker, then ends that runner", async () => {
    const { runtime, compilers, runners } = setup();
    const stages: RunStage[] = [];

    const outcome = await runtime.run(hello, { onStage: (stage) => stages.push(stage) });

    expect(outcome).toEqual({ ...exited, diagnostics: "a warning\n", output: [hi] });
    expect(stages).toEqual([
      { stage: "toolchain", progress },
      { stage: "starting" },
      { stage: "compiling" },
      { stage: "running" },
    ]);
    expect(compilers[0]?.posted).toEqual([
      { kind: "build", runId: 1, bundleBaseUrl: "https://ide.example/toolchain/", source: hello },
    ]);
    expect(runners[0]?.posted).toEqual([
      {
        kind: "run",
        runId: 1,
        wasm,
        stdin: new Uint8Array(0),
        files: [],
        limits: DEFAULT_RUN_LIMITS,
      },
    ]);
    expect(runners[0]?.terminated).toBe(true);
    expect(compilers[0]?.terminated).toBe(false);
    expect(runtime.busy).toBe(false);
  });

  it("keeps the compiler worker for the next run, and uses a new runner each time", async () => {
    const { runtime, compilers, runners } = setup();

    await runtime.run(hello);
    await runtime.run(hello);

    expect(compilers).toHaveLength(1);
    expect(compilers[0]?.posted).toMatchObject([{ runId: 1 }, { runId: 2 }]);
    expect(runners.map((runner) => runner.terminated)).toEqual([true, true]);
  });

  it("runs nothing when the build fails", async () => {
    const { runtime, runners } = setup((request, worker) => {
      worker.send({ kind: "build-failed", runId: request.runId, diagnostics: "main.c:1:1: error" });
    });

    await expect(runtime.run(hello)).resolves.toEqual({
      kind: "build-failed",
      diagnostics: "main.c:1:1: error",
    });
    expect(runners).toHaveLength(0);
  });

  it("reports a toolchain download failure, and the next run asks the same worker again", async () => {
    let attempts = 0;
    const { runtime, compilers } = setup((request, worker) => {
      attempts += 1;
      const { runId } = request;
      if (attempts === 1) {
        worker.send({
          kind: "toolchain-failed",
          runId,
          code: "download",
          file: "sysroot-c.tar",
          message: "sysroot-c.tar: HTTP 503",
          retryable: true,
        });
      } else {
        worker.send({ kind: "built", runId, diagnostics: "", wasm });
      }
    });

    await expect(runtime.run(hello)).resolves.toEqual({
      kind: "toolchain-failed",
      code: "download",
      file: "sysroot-c.tar",
      message: "sysroot-c.tar: HTTP 503",
      retryable: true,
    });
    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
    expect(compilers).toHaveLength(1);
  });

  it("ignores messages that belong to an earlier run", async () => {
    const { runtime } = setup((request, worker) => {
      const { runId } = request;
      worker.send({ kind: "build-failed", runId: runId - 1, diagnostics: "stale" });
      worker.send({ kind: "built", runId, diagnostics: "", wasm });
    });

    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
  });

  it("refuses a second run while one is in progress", async () => {
    const { runtime } = setup();

    const first = runtime.run(hello);
    expect(runtime.busy).toBe(true);
    await expect(runtime.run(hello)).rejects.toThrow("a run is already in progress");
    await expect(first).resolves.toMatchObject({ kind: "exited" });
  });

  it("passes on a program's runtime failure with the build's diagnostics", async () => {
    const trapped: ProgramEnded = {
      kind: "runtime-failure",
      message: "RuntimeError: unreachable",
      counts: NO_OUTPUT,
      ...NO_FILES,
    };
    const { runtime } = setup(undefined, (request, worker) => {
      worker.send({ kind: "ran", runId: request.runId, result: trapped });
    });

    await expect(runtime.run(hello)).resolves.toEqual({
      ...trapped,
      diagnostics: "a warning\n",
      output: [],
    });
  });

  it("replaces a compiler worker that failed", async () => {
    let attempts = 0;
    const { runtime, compilers } = setup((request, worker) => {
      attempts += 1;
      if (attempts === 1) worker.fail("SyntaxError: bad chunk");
      else worker.send({ kind: "built", runId: request.runId, diagnostics: "", wasm });
    });

    await expect(runtime.run(hello)).resolves.toEqual({
      kind: "failed",
      message: "The compiler stopped: SyntaxError: bad chunk",
    });
    expect(compilers[0]?.terminated).toBe(true);
    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
    expect(compilers).toHaveLength(2);
  });

  it("reports a runner worker that failed, and ends it", async () => {
    const { runtime, runners } = setup(undefined, (_request, worker) => {
      worker.fail("");
    });

    await expect(runtime.run(hello)).resolves.toEqual({
      kind: "failed",
      message: "The program runner stopped unexpectedly.",
    });
    expect(runners[0]?.terminated).toBe(true);
  });

  it("ends the compiler worker on dispose", async () => {
    const { runtime, compilers } = setup();
    await runtime.run(hello);

    runtime.dispose();

    expect(compilers[0]?.terminated).toBe(true);
  });

  it("removes a finished run's handlers from the kept compiler worker", async () => {
    const { runtime, compilers, runners } = setup();

    await runtime.run(hello, { onStage: () => undefined });

    // The compiler worker no longer refers to the run or its callbacks.
    expect(compilers[0]?.onmessage).toBeNull();
    expect(compilers[0]?.onerror).toBeNull();
    expect(runners[0]?.onmessage).toBeNull();
  });
});

/** A compiler that reports `stage` for the run, then waits for ever. */
const stalls =
  (stage: CompilerMessage) =>
  (request: BuildRequest, worker: ScriptedWorker): void => {
    worker.send({ ...stage, runId: request.runId });
  };
const builds = (request: BuildRequest, worker: ScriptedWorker): void => {
  worker.send({ kind: "built", runId: request.runId, diagnostics: "a warning\n", wasm });
};
/** A program that never ends: its runner never answers. */
const neverEnds = (): void => undefined;

/** Resolves once `stages` has received `stage`. */
function reached(stages: RunStage[], stage: RunStage["stage"]): Promise<void> {
  return vi.waitFor(() => {
    expect(stages.map((entry) => entry.stage)).toContain(stage);
  });
}

describe("BrowserRuntime: stopping a run", () => {
  it("stops a toolchain download by ending the compiler worker; the next run starts a new one", async () => {
    let attempts = 0;
    const { runtime, compilers } = setup((request, worker) => {
      attempts += 1;
      if (attempts === 1) stalls({ kind: "progress", runId: 0, progress })(request, worker);
      else builds(request, worker);
    });
    const stop = new AbortController();
    const stages: RunStage[] = [];

    const outcome = runtime.run(hello, { signal: stop.signal, onStage: (s) => stages.push(s) });
    await reached(stages, "toolchain");
    stop.abort();

    await expect(outcome).resolves.toEqual({ kind: "stopped", during: "toolchain" });
    expect(compilers[0]?.terminated).toBe(true);
    expect(compilers[0]?.onmessage).toBeNull();
    expect(runtime.busy).toBe(false);

    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
    expect(compilers).toHaveLength(2);
    expect(compilers[1]?.terminated).toBe(false);
  });

  it("stops a build while clang compiles by ending the compiler worker", async () => {
    const { runtime, compilers, runners } = setup(
      stalls({ kind: "stage", runId: 0, stage: "compiling" }),
    );
    const stop = new AbortController();
    const stages: RunStage[] = [];

    const outcome = runtime.run(hello, { signal: stop.signal, onStage: (s) => stages.push(s) });
    await reached(stages, "compiling");
    stop.abort();

    await expect(outcome).resolves.toEqual({ kind: "stopped", during: "compiling" });
    expect(compilers[0]?.terminated).toBe(true);
    expect(runners).toHaveLength(0);
  });

  it("stops a program that never ends by ending its runner, and keeps the compiler", async () => {
    const { runtime, compilers, runners } = setup(builds, neverEnds);
    const stop = new AbortController();
    const stages: RunStage[] = [];

    const outcome = runtime.run(hello, { signal: stop.signal, onStage: (s) => stages.push(s) });
    await reached(stages, "running");
    await vi.waitFor(() => {
      expect(runners[0]?.posted).toHaveLength(1);
    });
    expect(runners[0]?.terminated).toBe(false);
    stop.abort();

    // The build's warnings are kept; the compiler stays for the next run.
    await expect(outcome).resolves.toEqual({
      kind: "stopped",
      during: "running",
      diagnostics: "a warning\n",
      output: [],
      counts: NO_OUTPUT,
      files: null,
      fileLimit: null,
    });
    expect(runners[0]?.terminated).toBe(true);
    expect(runners[0]?.onmessage).toBeNull();
    expect(compilers[0]?.terminated).toBe(false);
    expect(runtime.busy).toBe(false);
  });

  it("resolves at once when stopped, without waiting for the worker", async () => {
    const { runtime } = setup(builds, neverEnds);
    const stop = new AbortController();

    const outcome = runtime.run(hello, {
      signal: stop.signal,
      onStage: (stage) => {
        if (stage.stage === "running")
          queueMicrotask(() => {
            stop.abort();
          });
      },
    });

    await expect(outcome).resolves.toMatchObject({ kind: "stopped", during: "running" });
  });

  it("starts no worker when the signal is already aborted", async () => {
    const { runtime, compilers, runners } = setup();

    const outcome = await runtime.run(hello, { signal: AbortSignal.abort() });

    expect(outcome).toEqual({ kind: "stopped", during: null });
    expect(compilers).toHaveLength(0);
    expect(runners).toHaveLength(0);
    expect(runtime.busy).toBe(false);
  });

  it("starts no runner when the run is stopped as the build ends", async () => {
    const { runtime, compilers, runners } = setup();
    const stop = new AbortController();

    const outcome = await runtime.run(hello, {
      signal: stop.signal,
      onStage: (stage) => {
        // Stopped by the "running" report itself, before the runner exists.
        if (stage.stage === "running") stop.abort();
      },
    });

    expect(outcome).toEqual({
      kind: "stopped",
      during: "running",
      diagnostics: "a warning\n",
      output: [],
      counts: NO_OUTPUT,
      files: null,
      fileLimit: null,
    });
    expect(runners).toHaveLength(0);
    expect(compilers[0]?.terminated).toBe(false);
  });

  it("ignores a message the stopped worker sends afterwards", async () => {
    const { runtime, runners } = setup(builds, neverEnds);
    const stop = new AbortController();
    const stages: RunStage[] = [];

    const outcome = runtime.run(hello, { signal: stop.signal, onStage: (s) => stages.push(s) });
    await reached(stages, "running");
    stop.abort();
    await expect(outcome).resolves.toMatchObject({ kind: "stopped" });

    // A terminated worker sends nothing, but nothing would listen if it did.
    const runner = runners[0];
    expect(runner?.onmessage).toBeNull();
    expect(() => {
      runner?.send({ kind: "ran", runId: 1, result: exited });
    }).not.toThrow();
  });

  it("does nothing when the signal is aborted after the run ended", async () => {
    const { runtime, compilers } = setup();
    const stop = new AbortController();

    await runtime.run(hello, { signal: stop.signal });
    stop.abort();

    expect(compilers[0]?.terminated).toBe(false);
    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
    expect(compilers).toHaveLength(1);
  });

  it("lets a new run start as soon as the stopped one has resolved", async () => {
    let attempts = 0;
    const { runtime, runners } = setup(builds, (request, worker) => {
      attempts += 1;
      if (attempts > 1) worker.send({ kind: "ran", runId: request.runId, result: exited });
    });
    const stop = new AbortController();
    const stages: RunStage[] = [];

    const first = runtime.run(hello, { signal: stop.signal, onStage: (s) => stages.push(s) });
    await reached(stages, "running");
    stop.abort();
    await first;

    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
    expect(runners.map((runner) => runner.terminated)).toEqual([true, true]);
  });

  it("stops the current run on dispose and ends both workers", async () => {
    const { runtime, compilers, runners } = setup(builds, neverEnds);
    const stages: RunStage[] = [];

    const outcome = runtime.run(hello, { onStage: (s) => stages.push(s) });
    await reached(stages, "running");
    runtime.dispose();

    await expect(outcome).resolves.toMatchObject({ kind: "stopped", during: "running" });
    expect(runners[0]?.terminated).toBe(true);
    expect(compilers[0]?.terminated).toBe(true);
    expect(runtime.busy).toBe(false);
  });
});

describe("BrowserRuntime: standard input and output (WEB-07)", () => {
  const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
  const counts = (stdout: number, stderr: number): StreamCounts => ({
    stdout: { written: stdout, kept: stdout },
    stderr: { written: stderr, kept: stderr },
  });

  it("sends the standard input and the limits to the runner", async () => {
    const { runtime, runners } = setup();
    const stdin = bytesOf("3 4\n");

    await runtime.run(hello, { stdin, limits: { stdout: 10 } });

    expect(runners[0]?.posted).toEqual([
      {
        kind: "run",
        runId: 1,
        wasm,
        stdin,
        files: [],
        limits: { ...DEFAULT_RUN_LIMITS, stdout: 10 },
      },
    ]);
  });

  it("refuses an input longer than its limit before starting any worker", async () => {
    const { runtime, compilers } = setup();

    await expect(
      runtime.run(hello, { stdin: bytesOf("12345"), limits: { stdin: 4 } }),
    ).rejects.toThrow(RangeError);
    await expect(
      runtime.run(hello, { stdin: bytesOf("12345"), limits: { stdin: 4 } }),
    ).rejects.toThrow("the standard input is 5 bytes, more than the 4-byte limit");
    expect(compilers).toHaveLength(0);
    expect(runtime.busy).toBe(false);
    // An input exactly at the limit is fine.
    await expect(
      runtime.run(hello, { stdin: bytesOf("1234"), limits: { stdin: 4 } }),
    ).resolves.toMatchObject({ kind: "exited" });
  });

  it.each([-1, 1.5, Number.NaN, 64 * 1024 * 1024 + 1])(
    "refuses an invalid limit (%s) before starting any worker",
    async (limit) => {
      const { runtime, compilers } = setup();

      await expect(runtime.run(hello, { limits: { stderr: limit } })).rejects.toThrow(
        "the stderr limit must be a whole number of bytes",
      );
      expect(compilers).toHaveLength(0);
    },
  );

  it("passes output on as it arrives, and gathers it in order in the outcome", async () => {
    const a = { stream: "stdout", bytes: bytesOf("a\n") } as const;
    const b = { stream: "stderr", bytes: bytesOf("b\n") } as const;
    const c = { stream: "stdout", bytes: bytesOf("c") } as const;
    const { runtime } = setup(undefined, (request, worker) => {
      const { runId } = request;
      worker.send({ kind: "output", runId, chunks: [a], counts: counts(2, 0) });
      worker.send({ kind: "output", runId, chunks: [b, c], counts: counts(3, 2) });
      worker.send({
        kind: "ran",
        runId,
        result: { kind: "exited", exitCode: 0, counts: counts(3, 2), ...NO_FILES },
      });
    });
    const batches: unknown[] = [];

    const outcome = await runtime.run(hello, { onOutput: (batch) => batches.push(batch) });

    expect(batches).toEqual([
      { chunks: [a], counts: counts(2, 0) },
      { chunks: [b, c], counts: counts(3, 2) },
    ]);
    expect(outcome).toMatchObject({ kind: "exited", output: [a, b, c], counts: counts(3, 2) });
  });

  it("keeps the output that arrived before a program was stopped", async () => {
    const { runtime, runners } = setup(builds, (request, worker) => {
      worker.send({ kind: "output", runId: request.runId, chunks: [hi], counts: afterHi });
      // ...then the program runs for ever.
    });
    const stop = new AbortController();
    const batches: unknown[] = [];

    const outcome = runtime.run(hello, {
      signal: stop.signal,
      onOutput: (batch) => {
        batches.push(batch);
        stop.abort();
      },
    });

    await expect(outcome).resolves.toEqual({
      kind: "stopped",
      during: "running",
      diagnostics: "a warning\n",
      output: [hi],
      counts: afterHi,
      files: null,
      fileLimit: null,
    });
    expect(batches).toHaveLength(1);
    expect(runners[0]?.terminated).toBe(true);
  });

  it("takes the final counts from the program's end, which includes writes past a limit", async () => {
    const cut: StreamCounts = {
      stdout: { written: 900, kept: 3 },
      stderr: { written: 0, kept: 0 },
    };
    const { runtime } = setup(undefined, (request, worker) => {
      const { runId } = request;
      worker.send({ kind: "output", runId, chunks: [hi], counts: afterHi });
      worker.send({
        kind: "ran",
        runId,
        result: { kind: "exited", exitCode: 0, counts: cut, ...NO_FILES },
      });
    });

    await expect(runtime.run(hello, { limits: { stdout: 3 } })).resolves.toMatchObject({
      output: [hi],
      counts: cut,
    });
  });

  it("ignores output from an earlier run", async () => {
    const { runtime } = setup(undefined, (request, worker) => {
      const { runId } = request;
      worker.send({ kind: "output", runId: runId - 1, chunks: [hi], counts: afterHi });
      worker.send({
        kind: "ran",
        runId,
        result: { kind: "exited", exitCode: 0, counts: NO_OUTPUT, ...NO_FILES },
      });
    });

    await expect(runtime.run(hello)).resolves.toMatchObject({ output: [], counts: NO_OUTPUT });
  });
});

describe("BrowserRuntime: limits (WEB-08)", () => {
  // The time limits run on the page's timers, which these tests move by hand.
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Starts a run and records its outcome once it has one. */
  function start(runtime: BrowserRuntime, options: RunOptions = {}) {
    const result: { outcome?: RunOutcome } = {};
    void runtime.run(hello, options).then((outcome) => {
      result.outcome = outcome;
    });
    return result;
  }

  it("stops a program that runs longer than its time limit, keeping its output and the compiler", async () => {
    const { runtime, compilers, runners } = setup(builds, (request, worker) => {
      worker.send({ kind: "output", runId: request.runId, chunks: [hi], counts: afterHi });
      // ...then the program runs for ever.
    });

    const run = start(runtime, { limits: { runTime: 2_000 } });
    await vi.advanceTimersByTimeAsync(1_999);
    expect(run.outcome).toBeUndefined();
    expect(runners[0]?.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(run.outcome).toEqual({
      kind: "limit-exceeded",
      limit: "run-time",
      ms: 2_000,
      diagnostics: "a warning\n",
      output: [hi],
      counts: afterHi,
      files: null,
      fileLimit: null,
    });
    // Its runner worker was terminated, as Stop does; the compiler stays.
    expect(runners[0]?.terminated).toBe(true);
    expect(runners[0]?.onmessage).toBeNull();
    expect(compilers[0]?.terminated).toBe(false);
    expect(runtime.busy).toBe(false);
  });

  it("gives a program 30 seconds by default", async () => {
    const { runtime } = setup(builds, neverEnds);

    const run = start(runtime);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(run.outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(run.outcome).toMatchObject({ kind: "limit-exceeded", limit: "run-time", ms: 30_000 });
  });

  it("stops clang when the build takes longer than its time limit; the next run starts a new compiler", async () => {
    let attempts = 0;
    const { runtime, compilers, runners } = setup((request, worker) => {
      attempts += 1;
      if (attempts === 1) stalls({ kind: "stage", runId: 0, stage: "compiling" })(request, worker);
      else builds(request, worker);
    });

    const run = start(runtime, { limits: { buildTime: 5_000 } });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(run.outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(run.outcome).toEqual({ kind: "limit-exceeded", limit: "build-time", ms: 5_000 });
    expect(compilers[0]?.terminated).toBe(true);
    expect(compilers[0]?.onmessage).toBeNull();
    expect(runners).toHaveLength(0);
    expect(runtime.busy).toBe(false);

    await expect(runtime.run(hello)).resolves.toMatchObject({ kind: "exited" });
    expect(compilers).toHaveLength(2);
  });

  it("starts the build clock only when clang starts: loading and starting the toolchain do not count", async () => {
    let compiler: ScriptedWorker | undefined;
    const { runtime } = setup((_request, worker) => {
      compiler = worker;
    });
    const send = (message: CompilerMessage): void => {
      compiler?.send(message);
    };

    const run = start(runtime, { limits: { buildTime: 1_000 } });
    await vi.advanceTimersByTimeAsync(0);
    // A download and a start that each take ten times the build limit.
    send({ kind: "progress", runId: 1, progress });
    await vi.advanceTimersByTimeAsync(10_000);
    send({ kind: "stage", runId: 1, stage: "starting" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(run.outcome).toBeUndefined();

    send({ kind: "stage", runId: 1, stage: "compiling" });
    await vi.advanceTimersByTimeAsync(999);
    expect(run.outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(run.outcome).toEqual({ kind: "limit-exceeded", limit: "build-time", ms: 1_000 });
  });

  it("measures the build and the program separately", async () => {
    let compiler: ScriptedWorker | undefined;
    let runner: ScriptedWorker | undefined;
    const { runtime } = setup(
      (request, worker) => {
        compiler = worker;
        worker.send({ kind: "stage", runId: request.runId, stage: "compiling" });
      },
      (_request, worker) => {
        runner = worker;
      },
    );

    const run = start(runtime, { limits: { buildTime: 3_000, runTime: 2_000 } });
    // The build takes most of its limit...
    await vi.advanceTimersByTimeAsync(2_900);
    compiler?.send({ kind: "built", runId: 1, diagnostics: "", wasm });
    // ...and the program still has its own 2 s.
    await vi.advanceTimersByTimeAsync(1_999);
    expect(run.outcome).toBeUndefined();
    runner?.send({ kind: "ran", runId: 1, result: exited });
    await vi.advanceTimersByTimeAsync(0);

    expect(run.outcome).toMatchObject({ kind: "exited" });
  });

  it("leaves no clock running once a run ends", async () => {
    const { runtime } = setup();

    await runtime.run(hello);

    expect(vi.getTimerCount()).toBe(0);
  });

  it("lets Stop end a run before its time limit, and the limit never fires afterwards", async () => {
    const { runtime, runners } = setup(builds, neverEnds);
    const stop = new AbortController();

    const run = start(runtime, { signal: stop.signal, limits: { runTime: 1_000 } });
    await vi.advanceTimersByTimeAsync(500);
    stop.abort();
    await vi.advanceTimersByTimeAsync(0);

    expect(run.outcome).toMatchObject({ kind: "stopped", during: "running" });
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(run.outcome).toMatchObject({ kind: "stopped" });
    expect(runners[0]?.terminated).toBe(true);
  });

  it("sends the output and memory limits to the runner, which applies them", async () => {
    const { runtime, runners } = setup();

    await runtime.run(hello, { limits: { output: 5, memory: 2 * 65_536, runTime: 7 } });

    expect(runners[0]?.posted).toEqual([
      {
        kind: "run",
        runId: 1,
        wasm,
        stdin: new Uint8Array(0),
        files: [],
        limits: { ...DEFAULT_RUN_LIMITS, output: 5, memory: 2 * 65_536, runTime: 7 },
      },
    ]);
  });

  it("passes on the runner's output limit with the build's warnings and the output that arrived", async () => {
    const stopped: ProgramEnded = {
      kind: "limit-exceeded",
      limit: "output",
      bytes: 3,
      counts: afterHi,
      ...NO_FILES,
    };
    const { runtime } = setup(undefined, (request, worker) => {
      worker.send({ kind: "output", runId: request.runId, chunks: [hi], counts: afterHi });
      worker.send({ kind: "ran", runId: request.runId, result: stopped });
    });

    await expect(runtime.run(hello, { limits: { output: 3 } })).resolves.toEqual({
      ...stopped,
      diagnostics: "a warning\n",
      output: [hi],
    });
  });

  it("passes on a program too large to start within its memory limit", async () => {
    const refused: ProgramEnded = {
      kind: "limit-exceeded",
      limit: "memory",
      bytes: 65_536,
      neededBytes: 17 * 65_536,
      counts: NO_OUTPUT,
      ...NO_FILES,
    };
    const { runtime } = setup(undefined, (request, worker) => {
      worker.send({ kind: "ran", runId: request.runId, result: refused });
    });

    await expect(runtime.run(hello, { limits: { memory: 65_536 } })).resolves.toEqual({
      ...refused,
      diagnostics: "a warning\n",
      output: [],
    });
  });

  it.each<Partial<RunLimits>>([
    { buildTime: 0 },
    { runTime: 1.5 },
    { runTime: 600_001 },
    { memory: 1_000 },
    { output: -1 },
  ])("refuses the invalid limits %o before starting any worker", async (limits) => {
    const { runtime, compilers } = setup();

    await expect(runtime.run(hello, { limits })).rejects.toThrow(RangeError);
    expect(compilers).toHaveLength(0);
    expect(runtime.busy).toBe(false);
  });
});

describe("BrowserRuntime: files and capabilities (WEB-09)", () => {
  const input = { path: "data/in.txt", data: new TextEncoder().encode("3 4\n") };
  const output = { path: "out.txt", data: new TextEncoder().encode("7\n") };

  it("gives the runner the input files and passes on the files the program left", async () => {
    const left: ProgramEnded = {
      kind: "exited",
      exitCode: 0,
      counts: NO_OUTPUT,
      files: [input, output],
      fileLimit: "files",
    };
    const { runtime, runners } = setup(undefined, (request, worker) => {
      worker.send({ kind: "ran", runId: request.runId, result: left });
    });

    const outcome = await runtime.run(hello, { files: [input], limits: { files: 100 } });

    expect(runners[0]?.posted).toMatchObject([{ kind: "run", files: [input] }]);
    expect(outcome).toEqual({ ...left, diagnostics: "a warning\n", output: [] });
  });

  it("refuses input files that break the rules or the limits before starting any worker", async () => {
    const { runtime, compilers } = setup();

    await expect(
      runtime.run(hello, { files: [{ path: "../in.txt", data: new Uint8Array(0) }] }),
    ).rejects.toMatchObject({ name: "VirtualFilesError", code: "invalid-path" });
    await expect(runtime.run(hello, { files: [input], limits: { files: 3 } })).rejects.toThrow(
      RangeError,
    );
    await expect(
      runtime.run(hello, { files: [input], limits: { fileCount: 1 } }),
    ).rejects.toMatchObject({ code: "file-count-limit" });
    expect(compilers).toHaveLength(0);
    expect(runtime.busy).toBe(false);
  });

  it("passes on a program refused for what it imports", async () => {
    const refused: ProgramEnded = {
      kind: "refused",
      imports: [
        {
          module: "wasi_snapshot_preview1",
          name: "sock_send",
          kind: "function",
          capability: "network",
        },
      ],
      counts: NO_OUTPUT,
      ...NO_FILES,
    };
    const { runtime } = setup(undefined, (request, worker) => {
      worker.send({ kind: "ran", runId: request.runId, result: refused });
    });

    await expect(runtime.run(hello)).resolves.toEqual({
      ...refused,
      diagnostics: "a warning\n",
      output: [],
    });
  });

  it("has no files for a program stopped from outside: they went with its worker", async () => {
    const { runtime } = setup(undefined, (request, worker) => {
      worker.send({ kind: "output", runId: request.runId, chunks: [hi], counts: afterHi });
    });
    const stop = new AbortController();

    const outcome = runtime.run(hello, {
      files: [input],
      signal: stop.signal,
      onOutput: () => {
        stop.abort();
      },
    });

    await expect(outcome).resolves.toMatchObject({
      kind: "stopped",
      during: "running",
      files: null,
      fileLimit: null,
    });
  });
});
