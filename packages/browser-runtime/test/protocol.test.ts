// The messages between the page and the workers.
import { describe, expect, it } from "vitest";
import { programEnded, transferables } from "../src/protocol.ts";
import type { RunResult } from "../src/run.ts";
import { NO_OUTPUT, type StreamCounts } from "../src/streams.ts";

const counts: StreamCounts = { stdout: { written: 9, kept: 3 }, stderr: { written: 0, kept: 0 } };
const output = [{ stream: "stdout", bytes: new Uint8Array([0x61, 0x62, 0x63]) }] as const;
const files = { files: [{ path: "out.txt", data: new Uint8Array([0x7a]) }], fileLimit: null };

describe("programEnded", () => {
  it.each<RunResult>([
    { kind: "exited", exitCode: 3, output, counts, ...files },
    { kind: "runtime-failure", message: "RuntimeError: unreachable", output, counts, ...files },
    { kind: "limit-exceeded", limit: "output", bytes: 9, output, counts, ...files },
    {
      kind: "limit-exceeded",
      limit: "memory",
      bytes: 65_536,
      neededBytes: 131_072,
      output: [],
      counts: NO_OUTPUT,
      files: [],
      fileLimit: null,
    },
    {
      kind: "refused",
      imports: [{ module: "env", name: "steal", kind: "function", capability: "unknown" }],
      output: [],
      counts: NO_OUTPUT,
      files: [],
      fileLimit: "files",
    },
  ])("drops the output of a $kind result and keeps everything else", (result) => {
    const ended = programEnded(result);

    expect(ended).not.toHaveProperty("output");
    expect({ ...ended, output: result.output }).toEqual(result);
    // The result itself is left as it was.
    expect(result.output).toBeDefined();
  });
});

describe("transferables", () => {
  it("lists the buffers of the program's files, for the runner to hand over without copying", () => {
    const first = new Uint8Array([1, 2]);
    const second = new Uint8Array([3]);
    const ended = programEnded({
      kind: "exited",
      exitCode: 0,
      output: [],
      counts: NO_OUTPUT,
      files: [
        { path: "a", data: first },
        { path: "b/c", data: second },
      ],
      fileLimit: null,
    });

    expect(transferables(ended)).toEqual([first.buffer, second.buffer]);
  });
});
