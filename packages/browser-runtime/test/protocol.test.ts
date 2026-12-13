// The messages between the page and the workers.
import { describe, expect, it } from "vitest";
import { programEnded } from "../src/protocol.ts";
import type { RunResult } from "../src/run.ts";
import { NO_OUTPUT, type StreamCounts } from "../src/streams.ts";

const counts: StreamCounts = { stdout: { written: 9, kept: 3 }, stderr: { written: 0, kept: 0 } };
const output = [{ stream: "stdout", bytes: new Uint8Array([0x61, 0x62, 0x63]) }] as const;

describe("programEnded", () => {
  it.each<RunResult>([
    { kind: "exited", exitCode: 3, output, counts },
    { kind: "runtime-failure", message: "RuntimeError: unreachable", output, counts },
    { kind: "limit-exceeded", limit: "output", bytes: 9, output, counts },
    {
      kind: "limit-exceeded",
      limit: "memory",
      bytes: 65_536,
      neededBytes: 131_072,
      output: [],
      counts: NO_OUTPUT,
    },
  ])("drops the output of a $kind result and keeps everything else", (result) => {
    const ended = programEnded(result);

    expect(ended).not.toHaveProperty("output");
    expect({ ...ended, output: result.output }).toEqual(result);
    // The result itself is left as it was.
    expect(result.output).toBeDefined();
  });
});
