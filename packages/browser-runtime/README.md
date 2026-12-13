# @klisson/browser-runtime

The browser execution target: it builds one C file as strict ISO C17 with the [verified toolchain bundle](../toolchain/README.md) and runs the program, all inside the browser. The browser IDE (`apps/ide`) uses it for its Run button.

**Status: WEB-08.** One file, `main.c`, in C17. The program reads standard input given before it starts, and its standard output and error reach the page apart, as it writes them, each kept up to a limit. A run can be stopped at any stage, and stopping it ends the busy worker. A build or a program that takes too long, a program that writes too much and one that needs too much memory are stopped by the run's [time, memory and output limits](#time-memory-and-output-limits). See [Limits](#limits) for what is not done yet.

In the [package map](https://github.com/Klisson-net/desktop-ide/blob/main/docs/repositories-and-packages.md#shared-package-map), this is a browser adapter: the browser compiler and WASI worker behind the portable "compiler and runtime" interfaces. Those interfaces (an immutable source snapshot, starting and stopping a run, bounded streams and results) do not exist yet; CORE-03, CORE-05 and CORE-06 define them, and this package will implement them.

## How a run works

```mermaid
sequenceDiagram
    participant Page as Page (BrowserRuntime)
    participant Compiler as Compiler worker (kept)
    participant Runner as Runner worker (one per run)
    Page->>Compiler: build: run ID, source bytes
    Compiler-->>Page: progress, starting, compiling
    Note over Page: build time limit starts
    Compiler-->>Page: built (messages, program) or build-failed
    Page->>Runner: run: run ID, program, standard input, limits
    Note over Page: run time limit starts
    Runner-->>Page: output: chunks written so far, counts (while it runs)
    Runner-->>Page: ran: exit code, trap or limit reached, final counts
    Page->>Runner: terminate
```

1. The page calls `run(source, options)` with the bytes of `main.c` and, in `options`, the standard input. The IDE passes copies, so edits made during the run do not change what is built or read.
2. The **compiler worker** starts with the first run and stays for the next ones. Its first build loads the pinned bundle as WEB-02 to WEB-04 do: every file comes from the browser cache or the network and is checked against the pinned manifest before use. Then it activates the bundle, after which the worker can fetch only the verified files, and compiles the compiler's WebAssembly once. Each build compiles and links `main.c` with the [build profile](#build-profile) below. This worker never runs a program.
3. A new **runner worker** runs each program and is terminated afterwards, so the program's memory goes with it. The program gets its name, `main`, as its only argument, no environment variables, the [standard input](#standard-input-and-output) it was given and no files. Only the `wasi_snapshot_preview1` functions are offered: a program that imports anything else fails to start. Standard output and standard error are kept apart, in the order the program wrote them, and sent to the page as they are written.
4. Messages carry the run's ID, and the page ignores a message from an earlier run.

All the work happens in the two workers, so the page's main thread stays free: the editor keeps taking keys while the compiler downloads, starts and compiles and while a program runs (WEB-06, measured in the [browser tests](#tests)).

## Standard input and output

WEB-07. All of this is in `src/streams.ts` (the three streams), `src/forward.ts` (sending output from the runner) and `src/run.ts`.

**Standard input** is given in full before the program starts, as with `main < input.txt` on a command line: each read returns as many of the remaining bytes as the program asks for, then end of file. The program can only read it: writing to it fails with `EBADF` and seeking with `ESPIPE`. Input typed while the program waits is WEB-14.

**Standard output and standard error** are captured apart, in the order they were written. Each `fd_write` call is one chunk: the WASI shim hands each part of a gathered write to the file on its own, and wasi-libc writes a line as two parts (the text and the newline), so `run.ts` joins them. Both streams look like a terminal to the program (a character device), so wasi-libc line-buffers standard output, as it would in a terminal, and leaves standard error unbuffered.

**Limits.** Each stream has its own limit, 1 MiB by default (`DEFAULT_STREAM_LIMITS`), and a run can set others up to 64 MiB (`RunOptions.limits`):

| Stream          | Past the limit                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard input  | The run is refused before anything starts: `run` rejects with a `RangeError`. The IDE checks the size first and says so.                                                                                                              |
| Standard output | The first bytes up to the limit are kept, the rest counted and dropped. The program is not told and keeps running, until both streams together reach the [output limit](#time-memory-and-output-limits). The other stream is not cut. |
| Standard error  | The same, with its own limit.                                                                                                                                                                                                         |

Every outcome of a program that ran (`exited`, `runtime-failure`, `stopped` while running, and `limit-exceeded` for the run time, output and memory limits) carries the kept `output` and `counts`: for each output stream, how many bytes were `written` and how many `kept`. A stream was cut when `written > kept` (`isCut`).

**Output while the program runs.** `RunOptions.onOutput` receives the output as it arrives: the chunks since the last call, in order, and the counts so far. A WebAssembly program runs without giving its worker's event loop a turn, so the runner cannot use a timer to send output later: it posts from inside a write. Holding output back would lose it if the program then ran on silently and was stopped, which is when a learner most needs to see how far it got. So the runner posts each write at once for the first 10,000 writes of a run, then groups writes, posting every 16 ms or 64 KiB (`DEFAULT_FORWARD_POLICY`). One post costs the worker 3 to 6 µs in Chromium, Firefox and WebKit, so the immediate posts add at most about 60 ms. Writes past a limit send only their counts, at most every 16 ms.

Before sending a ready batch, the runner combines consecutive writes to the same stream into one byte buffer. This avoids cloning and decoding thousands of tiny buffers on the page. A change of stream always starts a new chunk. Read the chunks in order and decode each stream incrementally because a character can still span messages. The posting schedule, byte limits and counts stay the same.

**A program that asks a question.** wasi-libc, like musl, does not write out a pending line of standard output when the program reads standard input. A prompt without a newline, such as `printf("Name? ")` followed by `scanf`, therefore appears together with the next line of output, not before the read. With input given in advance this changes nothing in the output. In an interactive terminal (WEB-14) the prompt would appear late, so that task has to deal with it, for example with `fflush(stdout)` before reading or a change to the library.

## Stopping a run

`run` takes an `AbortSignal`. Aborting it stops the run at whatever stage it is in, and `run` resolves at once with a `stopped` outcome that names the stage. Neither clang nor a WebAssembly program can be interrupted from inside, so stopping **terminates the busy worker**, which ends its thread and releases its memory:

| Stopped while                          | What happens                                                                                                                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The toolchain downloads or is checked  | The compiler worker is terminated. The next run starts a new one; files already verified and saved in the browser cache are not downloaded again, the file in progress is.                                                  |
| The compiler starts, or clang compiles | The compiler worker is terminated, with the compiler's memory. The next run starts a new one, which takes the toolchain from the browser cache and prepares it again (a few seconds).                                       |
| The program runs                       | The program's runner worker is terminated, with the program's memory. The compiler worker is kept, so the next run starts straight away. The build's warnings and the output that reached the page are kept in the outcome. |

After a phase ends, normally or stopped, the runtime removes its handlers from the worker, so a kept compiler worker holds no reference to an earlier run and its callbacks. `dispose()` stops the current run, if any, and ends the compiler worker too; the IDE calls it when the workspace closes.

## Time, memory and output limits

WEB-08. Besides the stream limits, a run has four limits, in `src/limits.ts`. `DEFAULT_RUN_LIMITS` holds the defaults, and `RunOptions.limits` overrides any of them for one run. `runLimits` checks each value, and `run` rejects with a `RangeError` before anything starts if one is out of range.

| Limit       | Default                  | Allowed                             | What counts                                                                                                                   |
| ----------- | ------------------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `buildTime` | 120 s                    | 1 ms to 10 min                      | Compiling and linking `main.c`, from the `compiling` stage. Downloading, checking and starting the compiler do not count.     |
| `runTime`   | 30 s                     | 1 ms to 10 min                      | The program's run, from when the page hands it to its runner worker: starting the worker and compiling the program count too. |
| `memory`    | 512 MiB                  | 64 KiB to 4 GiB, in steps of 64 KiB | The program's whole memory: its stack (1 MiB), its global and static data, and what `malloc` gives it.                        |
| `output`    | 50 MB (50,000,000 bytes) | 0 to 1 GiB                          | Every byte written to standard output and standard error together, including the bytes that the stream limits did not keep.   |

A limit that ends the run gives a `limit-exceeded` outcome that names it in `limit` (`build-time`, `run-time`, `output` or `memory`), with the limit in `ms` or `bytes`.

**Time.** Neither clang nor a WebAssembly program gives its worker a turn, so only the page can time them. When a phase starts, the page sets a timer for its limit. If it fires first, the page terminates the busy worker exactly as [Stop](#stopping-a-run) does: past the build time limit the compiler worker ends and the next run starts a new one; past the run time limit the runner worker ends, and the build's warnings and the output that reached the page are kept. If Stop comes first, or the phase ends, the timer is cleared, so no timer outlives its run.

**Memory.** The program is linked with `--import-memory`: it does not create its own memory, the runner does. The runner reads the size the program needs to start from its import (`readMemoryImport` in `src/memory.ts`) and creates a `WebAssembly.Memory` of that size, with the memory limit as its maximum. The browser refuses to grow it further, so wasi-libc's `malloc` returns `NULL` at the limit and the program decides what to do, as on any computer. A program whose global and static data alone need more than the limit does not start: the outcome says how much it needs (`neededBytes`). A module that defines its own memory, or imports none or a shared or 64-bit one, is refused with a `runtime-failure`, because its memory could not be limited. The memory's layout does not change: the stack first, then the data, then the heap.

**Output.** The capture counts the bytes of both output streams together. The write that would go past the output limit is taken up to the limit, then it throws `OutputLimitExceeded` from inside the program's `fd_write`. That unwinds the program, which C code cannot catch, and the runner reports the limit with the output so far. A write is copied only as far as the stream limits keep it, so a program that writes large blocks past them costs no copying.

**Why these defaults.** They leave room for slower devices and later uses, and still end a mistake before it can harm the page. A low-end device may be several times slower than the machines the tests run on (WEB-13 measures classroom hardware). A learner's C build takes well under a second there once the compiler is ready; 120 s leaves room for a slow device, for C++ and its standard library headers (WEB-11) and for a build with large constant tables, while ending one that [would take many minutes](#limits). 30 s leaves a slow but correct solution time to finish on a slow device; a program still running then is almost always stuck in a loop, and Stop ends it sooner. 512 MiB is twice a common memory limit for programming exercises, and still leaves room on a 4 GB Chromebook for the browser and the compiler. Each stream keeps only its first 1 MiB, so the 50 MB output limit decides only when a program that prints too much is stopped: an endless print loop reaches it in a few seconds (2.9 to 5.1 s from pressing Run in the browser tests), well before its time limit.

## Build profile

`src/profile.ts` holds the only profile until CORE-02 defines the profile model. A project supplies source bytes, never compiler options (F-10 threat model).

| Argument                    | Why                                                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `--target=wasm32-wasip1`    | The bundle's only target: WebAssembly with WASI preview 1 and wasi-libc                                    |
| `-std=c17`                  | ISO C17, never Clang's default GNU dialect                                                                 |
| `-pedantic-errors`          | Anything outside ISO C17, such as a GNU extension, is an error, so the standard means something            |
| `-Wall`, `-Wextra`          | Common mistakes are reported as warnings                                                                   |
| `-O0`                       | The quickest build, and code that runs as written                                                          |
| `-fno-color-diagnostics`    | Plain text messages                                                                                        |
| `-Wl,--stack-first`         | The stack sits below the program's data, so a stack overflow traps instead of overwriting global variables |
| `-Wl,-z,stack-size=1048576` | 1 MiB of stack instead of the linker's default 64 KiB                                                      |
| `-Wl,--import-memory`       | The runner creates the program's memory, with the memory limit as its maximum (WEB-08)                     |
| `-Wl,--export-memory`       | The WASI functions read and write the program's memory through this export                                 |

## How a run ends

| Outcome            | When                                                                          | What it carries                                                                                               |
| ------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `exited`           | `main` returned or the program called `exit`                                  | Exit code, compiler warnings, output and its counts                                                           |
| `runtime-failure`  | A WebAssembly trap, such as `abort()`, a division by zero or a stack overflow | The browser's error message, warnings, output so far and its counts                                           |
| `build-failed`     | The compiler or the linker reported an error; nothing ran                     | Compiler messages                                                                                             |
| `stopped`          | The run was stopped through its signal, or by `dispose()`                     | The stage it was in (`during`); warnings, output and counts if it ran                                         |
| `limit-exceeded`   | A [limit](#time-memory-and-output-limits) ended the run                       | Which limit and its value; for memory, the bytes needed; warnings, output and counts if the program was built |
| `toolchain-failed` | The bundle could not be downloaded or failed verification                     | The loader's error code, file, message and whether trying again may help                                      |
| `failed`           | The runtime itself failed, for example a worker that stopped                  | A message                                                                                                     |

The trap message is the browser's own and differs between engines: for `abort()`, Chromium says `RuntimeError: unreachable`, Firefox `RuntimeError: unreachable executed` and WebKit `RuntimeError: Unreachable code should not be executed (evaluating '…')`.

## Using it

```ts
import { BrowserRuntime } from "@klisson/browser-runtime";

const runtime = new BrowserRuntime({ bundleBaseUrl: new URL("/toolchain/", location.href).href });
const stop = new AbortController(); // stop.abort() stops the run at any stage
const outcome = await runtime.run(new TextEncoder().encode(source), {
  stdin: new TextEncoder().encode("3 4\n"), // empty if left out; at most 1 MiB by default
  limits: { runTime: 5_000 }, // optional: DEFAULT_RUN_LIMITS for the others
  signal: stop.signal,
  onStage: (stage) => {
    // "toolchain" (with download progress), "starting", "compiling", "running"
  },
  onOutput: ({ chunks, counts }) => {
    // the program's output so far, as { stream: "stdout" | "stderr", bytes } chunks
  },
});
runtime.dispose(); // when the page no longer needs the compiler: also stops a run
```

The app must serve the bundle and build the workers with the toolchain's Vite plugins, as `apps/ide/vite.config.ts` does: `toolchainBundle()` serves the pinned bundle under `toolchain/<bundle ID>/`, `yowaspAssets()` must also run in `worker.plugins`, and `@yowasp/clang` must be left out of `optimizeDeps`. See the [toolchain README](../toolchain/README.md#using-a-bundle).

`buildC17` and `runProgram` also work on their own, in any thread or in Node.js, which is how the unit tests use them.

## Tests

| Where                            | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/profile.test.ts`           | The exact clang arguments                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `test/build.test.ts`             | The fixture builds cleanly; errors, warnings and link errors come back as text; strict C17; source bytes kept as given                                                                                                                                                                                                                                                                                                                                                                                |
| `test/run.test.ts`               | The fixtures' outcomes; exit codes; the order of the two streams; UTF-8 output; traps keep earlier output; foreign imports refused; standard input byte for byte, sequential `scanf`, input larger than libc's buffer, read-only input; each stream cut at its own limit; `malloc` returning `NULL` at the memory limit, a program too large to start, a program with its own memory refused; the output limit for ever-printing programs, both streams counted, exactly at the limit, one huge write |
| `test/streams.test.ts`           | Limits and their checks; the capture cutting a write at the limit and counting the rest; the input and output file descriptors; the output limit across both streams; copying a write only as far as it is kept                                                                                                                                                                                                                                                                                       |
| `test/limits.test.ts`            | The default limits, the allowed ranges and the messages for values out of range                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `test/memory.test.ts`            | Reading the memory import of hand-made modules, refusing those whose memory cannot be limited and malformed ones; a created memory growing to its limit and no further                                                                                                                                                                                                                                                                                                                                |
| `test/protocol.test.ts`          | The runner's last message leaves out the output it has already sent                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `test/forward.test.ts`           | The runner's forwarding policy with a test clock: immediate posts, then groups by time and size; counts-only posts; nothing lost or reordered                                                                                                                                                                                                                                                                                                                                                         |
| `test/client.test.ts`            | The page side with scripted workers: stages, run IDs, a kept compiler, one runner per run, failures; stopping at each stage, which worker ends, handlers removed, `dispose`; the time limits with a fake clock (when each starts, which worker ends, Stop first, no timer left) and invalid limits refused                                                                                                                                                                                            |
| `apps/ide/e2e/run.e2e.ts`        | The fixture and the other outcomes in the built IDE, in each browser                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `apps/ide/e2e/responsive.e2e.ts` | WEB-06 in each browser: typing during the first download and build, a long build and a program that never ends, with the page's longest main-thread pause measured; Stop while downloading, compiling and running, and the browser reporting the stopped worker as ended                                                                                                                                                                                                                              |
| `apps/ide/e2e/streams.e2e.ts`    | WEB-07 in each browser: the standard input sample with input typed in the page; 3 MB of output cut at 1 MiB with the page saying so; output shown while a program runs and kept after Stop; an input over its limit refused; the page's longest pause during the flood                                                                                                                                                                                                                                |
| `apps/ide/e2e/limits.e2e.ts`     | WEB-08 in each browser: an infinite loop ended at 30 s of the page's clock (Playwright's clock) with the source, edits, input and output kept; endless output ended at 50 MB, with the page's longest pause measured; `malloc` stopping at 512 MiB; a build ended at 120 s of the page's clock, with a new compiler worker for the next run                                                                                                                                                           |

The unit tests run in Node.js with the npm copy of `@yowasp/clang`, the same compiler as the bundle: `pnpm --filter @klisson/browser-runtime test`.

A fixture is a folder in `fixtures/` with a source file, `expected.json`, the outcome a build and run must give, and, if `expected.json` names one in `stdin`, the file given as standard input. `@klisson/browser-runtime/fixtures` reads them for both the unit tests and the browser tests (Node.js only). `c17-hello` is the WEB-05 acceptance fixture and `c17-stdin-sum`, which sums the numbers in its input and reports a line that is not one on standard error, the WEB-07 one; CORE-07 defines the reviewed, portable fixture set.

## Limits

- **One C17 file.** Other standards and profiles are CORE-02, several files WEB-10, C++ WEB-11.
- **Input given in advance.** The program reads input given before it starts; typing while it waits is WEB-14, and so is the late prompt [described above](#standard-input-and-output).
- **Time limits are wall-clock time.** A slow or busy device gets less done in 30 seconds. `runProgram` on its own, as in the unit tests, has no time limit: the page enforces it, with the workers.
- **Output of a stopped program.** What reached the page is kept. After the first 10,000 writes of a run, output is grouped, so up to 16 ms of the latest output can be lost when the program is then stopped.
- **Output past a stream limit** is dropped, not kept somewhere else, and the program keeps running until it ends, is stopped or reaches the output limit.
- **Big global arrays build slowly.** Clang writes a global array's zeros into its object file 4 KiB at a time, and the compiler's in-memory file system (in `@yowasp/clang`'s runtime) copies the whole file at each write, so the build time grows with the square of the array's size: 0.5 s for 4 MiB, 7.5 s for 16 MiB and minutes for 64 MiB (Node.js). Such a program meets the build time limit, so the page says the build took too long rather than that the program needs too much memory. The fix belongs in the YoWASP runtime; WEB-16 tracks it.
- **The compiler's memory is not limited.** The bundle's clang declares a memory of up to 4 GiB in its own worker; only the build time limit bounds it. Limiting it means changing the bundle (WEB-12).
- **C++ could catch the output limit.** It stops a program by throwing from inside a write, which C cannot catch. A C++ program built with WebAssembly exceptions (WEB-11) might catch it with `catch (...)`; each later write throws again, and the run time limit still ends it.
- **Stopping a build costs the compiler.** Stopping during the download or the build ends the compiler worker, so the next run prepares the compiler again. A finished run keeps it.
- **Capabilities.** The program's WASI imports, files and arguments are as described above, but checking imports before instantiation, virtual files and their limits are WEB-09, and adversarial isolation tests WEB-12.
- **Provisional contracts.** The outcomes are this package's own until CORE-05 defines the shared result, and run IDs are internal until CORE-06.
- **Memory.** The compiler worker keeps the compiler in memory for the page's lifetime; how much is not measured yet (WEB-12, WEB-13).
- **Browsers.** Tested with Playwright's Chromium 159, Firefox 159 and WebKit 27.2 on Linux. Branded Chrome and Edge, Safari on macOS and Firefox ESR are not tested here. In WebKit's ephemeral test contexts, which behave like private browsing, the cached compiler was gone after a reload, so a second visit downloaded it again.

## Licence

Part of the Klisson platform: AGPL-3.0-or-later, as the repository's [LICENSE](../../LICENSE).
