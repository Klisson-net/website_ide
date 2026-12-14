// The run's limits and their checks (WEB-08), without a program.
import { describe, expect, it } from "vitest";
import { DEFAULT_RUN_LIMITS, MAX_RUN_LIMITS, runLimits, WASM_PAGE } from "../src/limits.ts";
import { DEFAULT_STREAM_LIMITS, MAX_STREAM_LIMIT } from "../src/streams.ts";

const MIB = 1024 * 1024;

describe("runLimits", () => {
  it("defaults to 120 s to build, 30 s to run, 512 MiB of memory, 50 MB of output and 64 MiB in 10,000 files", () => {
    expect(runLimits()).toEqual({
      stdin: MIB,
      stdout: MIB,
      stderr: MIB,
      buildTime: 120_000,
      runTime: 30_000,
      memory: 512 * MIB,
      output: 50_000_000,
      files: 64 * MIB,
      fileCount: 10_000,
    });
    expect(DEFAULT_RUN_LIMITS).toEqual(runLimits());
    // The stream limits are WEB-07's, unchanged.
    expect(DEFAULT_RUN_LIMITS).toMatchObject(DEFAULT_STREAM_LIMITS);
  });

  it("overrides only the limits given, and the result cannot be changed", () => {
    const limits = runLimits({ runTime: 500, memory: 16 * MIB, stdout: 0 });

    expect(limits).toEqual({ ...DEFAULT_RUN_LIMITS, runTime: 500, memory: 16 * MIB, stdout: 0 });
    expect(Object.isFrozen(limits)).toBe(true);
    expect(Object.isFrozen(DEFAULT_RUN_LIMITS)).toBe(true);
    expect(Object.isFrozen(MAX_RUN_LIMITS)).toBe(true);
  });

  it("allows each limit up to its maximum", () => {
    expect(MAX_RUN_LIMITS).toEqual({
      stdin: MAX_STREAM_LIMIT,
      stdout: MAX_STREAM_LIMIT,
      stderr: MAX_STREAM_LIMIT,
      buildTime: 600_000,
      runTime: 600_000,
      // All a 32-bit WebAssembly program can address.
      memory: 4 * 1024 * MIB,
      output: 1024 * MIB,
      files: 1024 * MIB,
      fileCount: 100_000,
    });
    expect(runLimits(MAX_RUN_LIMITS)).toEqual(MAX_RUN_LIMITS);
  });

  it("allows the smallest limits: no output, one page of memory, one millisecond", () => {
    const smallest = { output: 0, memory: WASM_PAGE, buildTime: 1, runTime: 1, stdout: 0 };

    expect(runLimits(smallest)).toMatchObject(smallest);
  });

  it("ignores names that are not limits", () => {
    const limits = runLimits({ runTime: 5, cpu: 1 } as Partial<typeof DEFAULT_RUN_LIMITS>);

    expect(limits).toEqual({ ...DEFAULT_RUN_LIMITS, runTime: 5 });
  });

  it.each([
    ["buildTime", 0],
    ["buildTime", 600_001],
    ["runTime", -1],
    ["runTime", 2.5],
    ["runTime", Number.POSITIVE_INFINITY],
    ["runTime", Number.NaN],
    ["memory", 0],
    ["memory", WASM_PAGE + 1],
    ["memory", 65_537 * WASM_PAGE],
    ["output", -1],
    ["output", 1024 * MIB + 1],
    ["stdin", MAX_STREAM_LIMIT + 1],
    ["output", "10"],
  ])("refuses %s = %s", (name, value) => {
    expect(() => runLimits({ [name]: value })).toThrow(RangeError);
  });

  it("says which limit is wrong and what it may be", () => {
    expect(() => runLimits({ runTime: 0 })).toThrow(
      "Klisson runtime: the runTime limit must be a whole number of milliseconds from 1 to 600000, not 0.",
    );
    expect(() => runLimits({ memory: 1000 })).toThrow(
      "the memory limit must be a whole number of bytes from 65536 to 4294967296, in steps of 65536, not 1000.",
    );
  });
});
