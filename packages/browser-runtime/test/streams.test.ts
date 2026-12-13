// The stream pieces on their own: limits, the output capture and the input
// file descriptor, without a program.
import { wasi, type Fd } from "@bjorn3/browser_wasi_shim";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_STREAM_LIMITS,
  InputFd,
  isCut,
  MAX_STREAM_LIMIT,
  NO_OUTPUT,
  OutputCapture,
  OutputLimitExceeded,
  streamLimits,
  type OutputChunk,
  type StreamCounts,
  type StreamFd,
} from "../src/streams.ts";
import { bytes } from "./helpers.ts";

const text = (chunk: OutputChunk | null): string | null =>
  chunk && `${chunk.stream}:${new TextDecoder().decode(chunk.bytes)}`;

describe("streamLimits", () => {
  it("defaults to 1 MiB for each stream", () => {
    expect(streamLimits()).toEqual({ stdin: 1048576, stdout: 1048576, stderr: 1048576 });
    expect(DEFAULT_STREAM_LIMITS).toEqual(streamLimits());
  });

  it("overrides only the limits given, and the result cannot be changed", () => {
    const limits = streamLimits({ stdout: 0, stderr: MAX_STREAM_LIMIT });

    expect(limits).toEqual({ stdin: 1048576, stdout: 0, stderr: 64 * 1048576 });
    expect(Object.isFrozen(limits)).toBe(true);
    expect(Object.isFrozen(DEFAULT_STREAM_LIMITS)).toBe(true);
  });

  it.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, MAX_STREAM_LIMIT + 1, "10"])(
    "refuses %s",
    (value) => {
      expect(() => streamLimits({ stdin: value as number })).toThrow(RangeError);
    },
  );
});

describe("OutputCapture", () => {
  /** Writes `pieces` through the capture's file descriptors, as a program would. */
  function capture(stdout: number, stderr: number, pieces: [1 | 2, string][]) {
    const seen: [string | null, StreamCounts][] = [];
    const output = new OutputCapture({ stdin: 0, stdout, stderr }, (chunk, counts) =>
      seen.push([text(chunk), counts]),
    );
    const fds = { 1: output.fd("stdout"), 2: output.fd("stderr") };
    for (const [fd, piece] of pieces) {
      expect(fds[fd].fd_write(bytes(piece))).toEqual({
        ret: wasi.ERRNO_SUCCESS,
        nwritten: bytes(piece).length,
      });
    }
    return { output, seen };
  }

  it("keeps both streams apart, in the order written", () => {
    const { output } = capture(100, 100, [
      [1, "a"],
      [2, "b"],
      [1, "c"],
    ]);

    expect(output.chunks.map(text)).toEqual(["stdout:a", "stderr:b", "stdout:c"]);
    expect(output.counts).toEqual({
      stdout: { written: 2, kept: 2 },
      stderr: { written: 1, kept: 1 },
    });
  });

  it("cuts the write that crosses the limit, then counts and drops the rest", () => {
    const { output, seen } = capture(5, 100, [
      [1, "abc"],
      [1, "defg"],
      [1, "hi"],
      [2, "still kept"],
    ]);

    expect(seen.map(([chunk]) => chunk)).toEqual([
      "stdout:abc",
      "stdout:de",
      null,
      "stderr:still kept",
    ]);
    expect(output.counts).toEqual({
      stdout: { written: 9, kept: 5 },
      stderr: { written: 10, kept: 10 },
    });
    expect(isCut(output.counts, "stdout")).toBe(true);
    expect(isCut(output.counts, "stderr")).toBe(false);
  });

  it("keeps nothing with a limit of 0, but still counts", () => {
    const { output } = capture(0, 0, [
      [1, "x"],
      [2, "yy"],
    ]);

    expect(output.chunks).toEqual([]);
    expect(output.counts).toEqual({
      stdout: { written: 1, kept: 0 },
      stderr: { written: 2, kept: 0 },
    });
  });

  it("ignores empty writes", () => {
    const { output, seen } = capture(10, 10, [[1, ""]]);

    expect(seen).toEqual([]);
    expect(output.counts).toBe(NO_OUTPUT);
  });

  it("presents each stream as a write-only character device", () => {
    const fd = new OutputCapture(DEFAULT_STREAM_LIMITS).fd("stdout");

    const { ret, fdstat } = fd.fd_fdstat_get();
    expect(ret).toBe(wasi.ERRNO_SUCCESS);
    expect(fdstat?.fs_filetype).toBe(wasi.FILETYPE_CHARACTER_DEVICE);
    expect(fdstat?.fs_rights_base).toBe(BigInt(wasi.RIGHTS_FD_WRITE));
    expect(fd.fd_read(1).ret).toBe(wasi.ERRNO_BADF);
    expect(fd.fd_seek(0n, wasi.WHENCE_SET).ret).toBe(wasi.ERRNO_SPIPE);
  });
});

describe("InputFd", () => {
  it("returns as many bytes as asked for, then end of file", () => {
    const input = new InputFd(bytes("hello"));

    expect(text({ stream: "stdout", bytes: input.fd_read(2).data })).toBe("stdout:he");
    expect(text({ stream: "stdout", bytes: input.fd_read(10).data })).toBe("stdout:llo");
    expect(input.fd_read(10)).toEqual({ ret: wasi.ERRNO_SUCCESS, data: new Uint8Array(0) });
    expect(input.consumed).toBe(5);
  });

  it("hands out copies, so the program cannot change the input it was given", () => {
    const given = bytes("abc");
    const input = new InputFd(given);

    input.fd_read(3).data.fill(0);

    expect(given).toEqual(bytes("abc"));
  });

  it("can only be read: a read-only character device that refuses writes and seeks", () => {
    const created = new InputFd(bytes("abc"));
    // As the WASI host sees it: any file descriptor.
    const input: Fd = created;

    const { fdstat } = input.fd_fdstat_get();
    expect(fdstat?.fs_filetype).toBe(wasi.FILETYPE_CHARACTER_DEVICE);
    expect(fdstat?.fs_rights_base).toBe(BigInt(wasi.RIGHTS_FD_READ));
    expect(input.fd_write(bytes("x"))).toEqual({ ret: wasi.ERRNO_BADF, nwritten: 0 });
    expect(input.fd_seek(0n, wasi.WHENCE_SET).ret).toBe(wasi.ERRNO_SPIPE);
    expect(created.consumed).toBe(0);
  });
});

describe("OutputCapture: the output limit (WEB-08)", () => {
  /** A capture with roomy stream limits and an output limit, and what its listener saw. */
  function limited(output: number, stdout = 100, stderr = 100) {
    const seen: [string | null, StreamCounts][] = [];
    const capture = new OutputCapture({ stdin: 0, stdout, stderr, output }, (chunk, counts) =>
      seen.push([text(chunk), counts]),
    );
    const fds = { 1: capture.fd("stdout"), 2: capture.fd("stderr") };
    const write = (fd: 1 | 2, piece: string) => fds[fd].fd_write(bytes(piece));
    return { capture, seen, write };
  }

  it("takes the part of the write within the limit, then stops the program", () => {
    const { capture, seen, write } = limited(5);

    expect(write(1, "abc")).toEqual({ ret: wasi.ERRNO_SUCCESS, nwritten: 3 });
    expect(() => write(1, "defg")).toThrow(OutputLimitExceeded);

    expect(capture.chunks.map(text)).toEqual(["stdout:abc", "stdout:de"]);
    // Written counts what the runtime took: never more than the limit.
    expect(capture.counts.stdout).toEqual({ written: 5, kept: 5 });
    expect(seen.map(([chunk]) => chunk)).toEqual(["stdout:abc", "stdout:de"]);
  });

  it("says which limit was exceeded", () => {
    const { write } = limited(2);

    let thrown: unknown;
    try {
      write(2, "xyz");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(OutputLimitExceeded);
    expect(thrown).toMatchObject({
      name: "OutputLimitExceeded",
      limit: 2,
      message: "Klisson runtime: the program wrote more than its 2-byte output limit.",
    });
  });

  it("lets a program write exactly up to the limit; the next byte stops it, and nothing changes", () => {
    const { capture, seen, write } = limited(4);

    write(1, "ab");
    write(2, "cd");
    expect(capture.counts).toEqual({
      stdout: { written: 2, kept: 2 },
      stderr: { written: 2, kept: 2 },
    });
    const before = capture.counts;

    expect(() => write(1, "e")).toThrow(OutputLimitExceeded);
    // A write refused whole leaves the counts and the listener alone.
    expect(capture.counts).toBe(before);
    expect(seen).toHaveLength(2);
    // Every later write is refused too, should the program get to make one.
    expect(() => write(2, "f")).toThrow(OutputLimitExceeded);
  });

  it("counts both streams together against the one limit", () => {
    const { capture, write } = limited(10);

    write(1, "1234");
    write(2, "5678");
    expect(() => write(1, "9abc")).toThrow(OutputLimitExceeded);

    expect(capture.counts).toEqual({
      stdout: { written: 6, kept: 6 },
      stderr: { written: 4, kept: 4 },
    });
  });

  it("still keeps only each stream's own limit of what it took", () => {
    const { capture, write } = limited(8, 3);

    write(1, "abcdef");
    expect(() => write(1, "ghij")).toThrow(OutputLimitExceeded);

    expect(capture.chunks.map(text)).toEqual(["stdout:abc"]);
    expect(capture.counts.stdout).toEqual({ written: 8, kept: 3 });
  });

  it("stops at the first byte with a limit of 0, and never on an empty write", () => {
    const { capture, write } = limited(0);

    expect(write(1, "")).toEqual({ ret: wasi.ERRNO_SUCCESS, nwritten: 0 });
    expect(() => write(1, "x")).toThrow(OutputLimitExceeded);
    expect(capture.counts).toBe(NO_OUTPUT);
  });

  it("has no output limit unless one is given, as in WEB-07", () => {
    const capture = new OutputCapture({ stdin: 0, stdout: 1, stderr: 1 });
    const fd = capture.fd("stdout");

    for (let index = 0; index < 1000; index++) fd.fd_write(bytes("0123456789"));

    expect(capture.counts.stdout).toEqual({ written: 10_000, kept: 1 });
  });
});

describe("StreamFd: copying a write only as far as it is kept (WEB-08)", () => {
  it("copies no more of a write than the stream keeps, whatever its length", () => {
    const capture = new OutputCapture({ stdin: 0, stdout: 5, stderr: 5 });
    const copy = vi.fn((count: number) => new Uint8Array(count).fill(0x61));

    // A 100 MB write, as a program writing a huge buffer in one call makes.
    const result = capture.fd("stdout").write(100_000_000, copy);

    expect(result).toEqual({ ret: wasi.ERRNO_SUCCESS, nwritten: 100_000_000 });
    expect(copy.mock.calls).toEqual([[5]]);
    expect(capture.counts.stdout).toEqual({ written: 100_000_000, kept: 5 });

    // Past the limit, nothing is copied at all.
    capture.fd("stdout").write(1_000, copy);
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it("copies nothing of a write past the output limit", () => {
    const capture = new OutputCapture({ stdin: 0, stdout: 100, stderr: 100, output: 3 });
    const copy = vi.fn((count: number) => new Uint8Array(count));

    expect(() => capture.fd("stderr").write(50, copy)).toThrow(OutputLimitExceeded);
    expect(copy.mock.calls).toEqual([[3]]);
  });

  it("refuses a write to standard input without copying it", () => {
    const copy = vi.fn((count: number) => new Uint8Array(count));

    const input: StreamFd = new InputFd(bytes("abc"));

    expect(input.write(1_000_000, copy)).toEqual({
      ret: wasi.ERRNO_BADF,
      nwritten: 0,
    });
    expect(copy).not.toHaveBeenCalled();
  });
});
