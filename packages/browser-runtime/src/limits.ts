/**
 * The limits of a run (WEB-08): how long the build and the program may take,
 * how much memory the program may use and how much output it may write, on
 * top of WEB-07's stream limits (streams.ts).
 *
 * Every limit is enforced from outside the code it limits, which neither the
 * learner's program nor clang can change or get around:
 *
 * - **Time.** clang and a WebAssembly program cannot be interrupted from
 *   inside, so the page measures the time and terminates the worker
 *   (client.ts), as Stop does.
 * - **Memory.** The program's memory is created by the runner with a maximum
 *   size and given to the program, which has no memory of its own (run.ts,
 *   memory.ts). Past the maximum, the memory cannot grow, so `malloc`
 *   returns NULL, as it does on a computer that has run out of memory.
 * - **Output.** The runner counts every byte written to standard output and
 *   standard error, and the write that would go past the limit stops the
 *   program (streams.ts).
 *
 * These are this package's own types until CORE-05 defines the shared run
 * contract.
 */
import { DEFAULT_STREAM_LIMITS, MAX_STREAM_LIMIT, type StreamLimits } from "./streams.ts";

/** The size of a WebAssembly memory page: 64 KiB. Memory grows and is limited in whole pages. */
export const WASM_PAGE = 64 * 1024;

const MIB = 1024 * 1024;

/** The limits of one run. Sizes are in bytes, times in milliseconds. */
export interface RunLimits extends StreamLimits {
  /**
   * The longest clang may take to compile and link main.c, counted from the
   * start of the "compiling" stage. Loading and starting the toolchain do
   * not count: they depend on the network and the device, not the source.
   */
  readonly buildTime: number;
  /**
   * The longest the program may run, counted from when the page hands it to
   * its runner worker (which takes a few milliseconds to start it).
   */
  readonly runTime: number;
  /**
   * The most memory the program may use: its stack, its global and static
   * variables and everything it allocates. A whole number of 64 KiB pages.
   */
  readonly memory: number;
  /**
   * The most the program may write to standard output and standard error
   * together. The write that would go past it stops the program. Of what was
   * written, each stream still keeps only its first `stdout` or `stderr` bytes.
   */
  readonly output: number;
}

/**
 * The defaults: far more than a learning program needs, small enough that a
 * mistake is caught quickly and cannot take the browser down with it.
 *
 * - 60 s to build: a C file builds in under a second; only unusual sources
 *   take longer, such as one with tens of megabytes of global arrays, which
 *   the browser compiler writes out very slowly (measured: about 9 s for
 *   16 MiB, minutes for 64 MiB; see the README). Generous, because a build
 *   stopped too early leaves the learner unable to run anything.
 * - 10 s to run: a learner's program that has not finished by then is almost
 *   always stuck in a loop. Stop ends it sooner.
 * - 256 MiB of memory: a common memory limit for programming exercises, and
 *   room left for the compiler and the page on the 4 GB minimum device.
 * - 10 MB of output (decimal, as the page shows sizes): ten times the
 *   standard output a run keeps (1 MiB), so a program that prints a little
 *   too much still finishes, while one that prints for ever is stopped in
 *   a second or two.
 */
export const DEFAULT_RUN_LIMITS: RunLimits = Object.freeze({
  ...DEFAULT_STREAM_LIMITS,
  buildTime: 60_000,
  runTime: 10_000,
  memory: 256 * MIB,
  output: 10_000_000,
});

/** What a limit may be set to, and why it is bounded. */
interface Range {
  readonly min: number;
  readonly max: number;
  /** The value must be a multiple of this. */
  readonly step: number;
  readonly unit: "bytes" | "milliseconds";
}

/** Ten minutes: a time limit above this is almost certainly a mistake. */
const MAX_TIME = 10 * 60_000;

const RANGES: Readonly<Record<keyof RunLimits, Range>> = Object.freeze({
  stdin: { min: 0, max: MAX_STREAM_LIMIT, step: 1, unit: "bytes" },
  stdout: { min: 0, max: MAX_STREAM_LIMIT, step: 1, unit: "bytes" },
  stderr: { min: 0, max: MAX_STREAM_LIMIT, step: 1, unit: "bytes" },
  buildTime: { min: 1, max: MAX_TIME, step: 1, unit: "milliseconds" },
  runTime: { min: 1, max: MAX_TIME, step: 1, unit: "milliseconds" },
  // 4 GiB is all a 32-bit WebAssembly program can address.
  memory: { min: WASM_PAGE, max: 65_536 * WASM_PAGE, step: WASM_PAGE, unit: "bytes" },
  output: { min: 0, max: 1024 * MIB, step: 1, unit: "bytes" },
});

/** The largest value each limit may be set to. */
export const MAX_RUN_LIMITS: RunLimits = Object.freeze(
  Object.fromEntries(Object.entries(RANGES).map(([name, range]) => [name, range.max])) as {
    [Name in keyof RunLimits]: number;
  },
);

/**
 * `overrides` on top of the default limits. Throws a RangeError for a limit
 * that is not a whole number in its range (and, for memory, a whole number of
 * pages), so that a mistake in the caller cannot lift a bound. Names that are
 * not limits are ignored.
 */
export function runLimits(overrides: Partial<RunLimits> = {}): RunLimits {
  const limits: Record<string, number> = {};
  for (const [name, range] of Object.entries(RANGES) as [keyof RunLimits, Range][]) {
    const value = overrides[name] ?? DEFAULT_RUN_LIMITS[name];
    const { min, max, step, unit } = range;
    if (!Number.isSafeInteger(value) || value < min || value > max || value % step !== 0) {
      const steps = step === 1 ? "" : `, in steps of ${String(step)}`;
      throw new RangeError(
        `Klisson runtime: the ${name} limit must be a whole number of ${unit} from ${String(min)} to ${String(max)}${steps}, not ${String(value)}.`,
      );
    }
    limits[name] = value;
  }
  return Object.freeze(limits as unknown as RunLimits);
}
