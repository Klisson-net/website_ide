import {
  NO_OUTPUT,
  type BundleProgress,
  type OutputChunk,
  type RunOutcome,
} from "@klisson/browser-runtime";
import { describe, expect, it } from "vitest";
import {
  cutNotices,
  downloadProgress,
  durationText,
  FILES_SHOWN,
  folderFullText,
  FOLDER_FULL_TITLE,
  FOLDER_ROOM,
  moreFilesText,
  memoryText,
  outputBlocks,
  type OutputSegment,
  outputSegments,
  OutputText,
  progressText,
  refusedText,
  sizeText,
  statusText,
} from "./run-view";

const progress = (overrides: Partial<BundleProgress> = {}): BundleProgress => ({
  file: "llvm.core.wasm",
  attempt: 1,
  doneBytes: 12_340_000,
  totalBytes: 83_849_827,
  source: "network",
  ...overrides,
});
const done = (outcome: RunOutcome): string => statusText({ kind: "done", outcome, source: "" });
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
/** A program that ended by itself, with no output and no files. */
const nothing = { output: [], counts: NO_OUTPUT, files: [], fileLimit: null };
/** A program stopped from outside: its files went with its worker. */
const stopped = { output: [], counts: NO_OUTPUT, files: null, fileLimit: null };

describe("statusText", () => {
  it("says what each stage of a run is doing", () => {
    const stage = (value: Parameters<typeof statusText>[0]): string => statusText(value);
    expect(stage({ kind: "idle" })).toBe("Ready. The first run downloads the C compiler.");
    expect(stage({ kind: "running", stage: null })).toBe("Starting");
    expect(stage({ kind: "running", stage: { stage: "toolchain", progress: progress() } })).toBe(
      "Downloading the C compiler",
    );
    expect(
      stage({
        kind: "running",
        stage: { stage: "toolchain", progress: progress({ source: "cache" }) },
      }),
    ).toBe("Checking the C compiler saved in this browser");
    expect(stage({ kind: "running", stage: { stage: "starting" } })).toBe(
      "Starting the C compiler",
    );
    expect(stage({ kind: "running", stage: { stage: "compiling" } })).toBe(
      "Compiling main.c as C17",
    );
    expect(stage({ kind: "running", stage: { stage: "running" } })).toBe("Running");
  });

  it("does not change while the download progresses, so it is announced once", () => {
    const at = (doneBytes: number): string =>
      statusText({
        kind: "running",
        stage: { stage: "toolchain", progress: progress({ doneBytes }) },
      });
    expect(at(1)).toBe(at(80_000_000));
  });

  it("says how each kind of run ended", () => {
    expect(done({ kind: "exited", exitCode: 0, diagnostics: "", ...nothing })).toBe(
      "Finished: exit code 0",
    );
    expect(done({ kind: "exited", exitCode: 3, diagnostics: "", ...nothing })).toBe(
      "Finished with exit code 3",
    );
    expect(
      done({
        kind: "runtime-failure",
        message: "RuntimeError: unreachable",
        diagnostics: "",
        ...nothing,
      }),
    ).toBe("The program stopped with an error: RuntimeError: unreachable");
    expect(done({ kind: "build-failed", diagnostics: "main.c:1:1: error" })).toBe(
      "Build failed: see the compiler messages",
    );
    expect(done({ kind: "failed", message: "The compiler stopped unexpectedly." })).toBe(
      "Something went wrong: The compiler stopped unexpectedly. Press Run to try again.",
    );
  });

  it("says why the compiler could not be loaded, and when trying again may help", () => {
    const failure = { kind: "toolchain-failed", file: "sysroot-c.tar", retryable: false } as const;
    // A download failure, temporary (503) or not (404): the server may answer next time.
    expect(
      done({ ...failure, code: "download", message: "sysroot-c.tar: HTTP 503", retryable: true }),
    ).toBe("Could not download the C compiler (sysroot-c.tar: HTTP 503). Press Run to try again.");
    expect(done({ ...failure, code: "download", message: "sysroot-c.tar: HTTP 404" })).toBe(
      "Could not download the C compiler (sysroot-c.tar: HTTP 404). Press Run to try again.",
    );
    expect(
      done({ ...failure, code: "cancelled", message: "sysroot-c.tar: download cancelled" }),
    ).toBe("The C compiler download was cancelled. Press Run to try again.");
    // A short file is retried: the connection may have dropped.
    expect(
      done({
        ...failure,
        code: "file-size",
        message: "sysroot-c.tar: 12 bytes short",
        retryable: true,
      }),
    ).toBe(
      "The C compiler download was cut short (sysroot-c.tar: 12 bytes short). Press Run to try again.",
    );
    // Wrong content is never used, and trying again would fetch the same bytes.
    const rejected = (code: "file-digest" | "file-size" | "manifest-digest" | "manifest-invalid") =>
      done({ ...failure, code, message: "sysroot-c.tar: content differs from the manifest" });
    for (const code of [
      "file-digest",
      "file-size",
      "manifest-digest",
      "manifest-invalid",
    ] as const) {
      expect(rejected(code)).toBe(
        "The downloaded C compiler failed its integrity check " +
          "(sysroot-c.tar: content differs from the manifest), so it was not used.",
      );
    }
  });

  it("says at which stage a run was stopped, and that Run starts again", () => {
    expect(done({ kind: "stopped", during: null })).toBe("Stopped. Press Run to start again.");
    expect(done({ kind: "stopped", during: "toolchain" })).toBe(
      "Stopped while loading the C compiler. Press Run to start again.",
    );
    expect(done({ kind: "stopped", during: "starting" })).toBe(
      "Stopped while starting the C compiler. Press Run to start again.",
    );
    expect(done({ kind: "stopped", during: "compiling" })).toBe(
      "Stopped while compiling main.c. Press Run to start again.",
    );
    expect(done({ kind: "stopped", during: "running", diagnostics: "", ...stopped })).toBe(
      "Stopped the program before it finished. Press Run to start again.",
    );
  });
});

describe("download progress", () => {
  it("is shown only while the toolchain loads and its size is known", () => {
    const loading = {
      kind: "running",
      stage: { stage: "toolchain", progress: progress() },
    } as const;
    expect(downloadProgress(loading)).toEqual(progress());
    expect(progressText(progress())).toBe("12.3 of 83.8 MB");
    expect(
      downloadProgress({
        kind: "running",
        stage: { stage: "toolchain", progress: progress({ totalBytes: 0 }) },
      }),
    ).toBeNull();
    expect(downloadProgress({ kind: "running", stage: { stage: "compiling" } })).toBeNull();
    expect(downloadProgress({ kind: "idle" })).toBeNull();
  });
});

describe("outputSegments", () => {
  it("keeps the order of the two streams and joins consecutive writes to one stream", () => {
    const output: OutputChunk[] = [
      { stream: "stdout", bytes: bytes("a") },
      { stream: "stdout", bytes: bytes("b\n") },
      { stream: "stderr", bytes: bytes("oops\n") },
      { stream: "stdout", bytes: bytes("c\n") },
    ];
    expect(outputSegments(output)).toEqual([
      { stream: "stdout", text: "ab\n" },
      { stream: "stderr", text: "oops\n" },
      { stream: "stdout", text: "c\n" },
    ]);
  });

  it("keeps a UTF-8 character whole when a write splits it, and marks invalid bytes", () => {
    const text = bytes("é");
    const output: OutputChunk[] = [
      { stream: "stdout", bytes: text.subarray(0, 1) },
      { stream: "stderr", bytes: bytes("!") },
      { stream: "stdout", bytes: text.subarray(1) },
      { stream: "stdout", bytes: new Uint8Array([0xff]) },
    ];
    expect(outputSegments(output)).toEqual([
      { stream: "stderr", text: "!" },
      { stream: "stdout", text: "é�" },
    ]);
  });
});

describe("outputSegments while the program runs", () => {
  it("leaves out a character whose last bytes have not arrived yet, instead of marking it invalid", () => {
    const text = bytes("aé");
    const partial: OutputChunk[] = [{ stream: "stdout", bytes: text.subarray(0, 2) }];

    expect(outputSegments(partial, false)).toEqual([{ stream: "stdout", text: "a" }]);
    expect(outputSegments(partial)).toEqual([{ stream: "stdout", text: "a\uFFFD" }]);
    expect(
      outputSegments([...partial, { stream: "stdout", bytes: text.subarray(2) }], false),
    ).toEqual([{ stream: "stdout", text: "aé" }]);
  });
});

describe("standard input and cut streams (WEB-07)", () => {
  it("says when the standard input is over its limit and what to do", () => {
    expect(statusText({ kind: "input-too-large", bytes: 1_500_000, limit: 1_048_576 })).toBe(
      "The standard input is 1.5 MB, more than the 1.0 MB limit. Shorten it and press Run again.",
    );
  });

  it("gives sizes in bytes, kB or MB", () => {
    expect([0, 1, 999, 1000, 12_345, 999_999, 1_048_576].map(sizeText)).toEqual([
      "0 bytes",
      "1 byte",
      "999 bytes",
      "1.0 kB",
      "12.3 kB",
      "1000.0 kB",
      "1.0 MB",
    ]);
  });

  it("says nothing when no stream was cut", () => {
    expect(cutNotices(NO_OUTPUT)).toEqual([]);
    expect(
      cutNotices({ stdout: { written: 10, kept: 10 }, stderr: { written: 0, kept: 0 } }),
    ).toEqual([]);
  });

  it("names each cut stream, with what was kept and what was not", () => {
    expect(
      cutNotices({
        stdout: { written: 3_500_000, kept: 1_048_576 },
        stderr: { written: 120, kept: 100 },
      }),
    ).toEqual([
      "Standard output reached its limit: the first 1.0 MB are shown, the remaining 2.5 MB were not kept.",
      "Standard error reached its limit: the first 100 bytes are shown, the remaining 20 bytes were not kept.",
    ]);
  });
});

describe("limits (WEB-08)", () => {
  it("says which limit ended a run, with the limit, and that the source is still there", () => {
    expect(done({ kind: "limit-exceeded", limit: "build-time", ms: 60_000 })).toBe(
      "Stopped compiling main.c: it took more than 60 seconds, the build time limit. Press Run to start again.",
    );
    expect(
      done({ kind: "limit-exceeded", limit: "run-time", ms: 10_000, diagnostics: "", ...stopped }),
    ).toBe(
      "Stopped the program: it ran for more than 10 seconds, its time limit. Press Run to start again.",
    );
    expect(
      done({
        kind: "limit-exceeded",
        limit: "output",
        bytes: 10_000_000,
        diagnostics: "",
        ...nothing,
      }),
    ).toBe(
      "Stopped the program: it wrote more than 10.0 MB of output, its output limit. Press Run to start again.",
    );
  });

  it("says how much memory a program needs to start when that is over its limit", () => {
    expect(
      done({
        kind: "limit-exceeded",
        limit: "memory",
        bytes: 4 * 1024 * 1024,
        neededBytes: 81 * 65_536,
        diagnostics: "",
        ...nothing,
      }),
    ).toBe(
      "The program needs 5.1 MiB of memory to start, more than its 4 MiB memory limit. " +
        "Make its global and static arrays smaller, then press Run again.",
    );
  });

  it("gives time limits in seconds, or in milliseconds below one second", () => {
    expect([1, 500, 999, 1000, 1500, 10_000, 60_000, 600_000].map(durationText)).toEqual([
      "1 millisecond",
      "500 milliseconds",
      "999 milliseconds",
      "1 second",
      "1.5 seconds",
      "10 seconds",
      "60 seconds",
      "600 seconds",
    ]);
  });

  it("gives memory sizes in mebibytes, as memory limits are powers of two", () => {
    expect(
      [65_536, 1024 * 1024, 81 * 65_536, 256 * 1024 * 1024, 4 * 1024 ** 3].map(memoryText),
    ).toEqual(["0.1 MiB", "1 MiB", "5.1 MiB", "256 MiB", "4,096 MiB"]);
  });
});

describe("outputBlocks", () => {
  const joined = (segments: readonly OutputSegment[]): string =>
    segments.map((segment) => `${segment.stream}:${segment.text}`).join("|");
  const textOf = (block: { segments: readonly OutputSegment[] }): string =>
    block.segments.map((segment) => segment.text).join("");
  /** Merges neighbouring segments of the same stream, as the page shows them. */
  const merged = (segments: readonly OutputSegment[]): OutputSegment[] =>
    segments.reduce<OutputSegment[]>((all, segment) => {
      const last = all.at(-1);
      if (last?.stream === segment.stream)
        all[all.length - 1] = { ...last, text: last.text + segment.text };
      else all.push(segment);
      return all;
    }, []);

  it("keeps the flood fixture below 512 blocks without losing a character", () => {
    const text = "000000000\n".repeat(104857) + "000104";
    const blocks = outputBlocks([{ stream: "stdout", text }]);
    expect(blocks.length).toBeLessThan(512);
    expect(blocks.map(textOf).join("")).toBe(text);
    expect(blocks.every((block) => textOf(block).length <= 4096)).toBe(true);
  });

  it("keeps a short output in one block", () => {
    const segments: OutputSegment[] = [
      { stream: "stdout", text: "Name? " },
      { stream: "stderr", text: "oops\n" },
      { stream: "stdout", text: "done" },
    ];
    expect(outputBlocks(segments)).toEqual([{ segments }]);
    expect(outputBlocks([])).toEqual([]);
  });

  it("ends each block after a whole line, with at most maxLines lines", () => {
    const text = Array.from({ length: 10 }, (_, i) => `line ${String(i)}\n`).join("");
    const blocks = outputBlocks([{ stream: "stdout", text }], 4096, 4);

    expect(blocks.map(textOf)).toEqual([
      "line 0\nline 1\nline 2\nline 3\n",
      "line 4\nline 5\nline 6\nline 7\n",
      "line 8\nline 9\n",
    ]);
  });

  it("ends a block before a line that would make it longer than maxChars", () => {
    const blocks = outputBlocks([{ stream: "stdout", text: "aaaa\nbbbb\ncccc\n" }], 12, 64);

    expect(blocks.map(textOf)).toEqual(["aaaa\nbbbb\n", "cccc\n"]);
  });

  it("moves a line that does not fit, even one written in several pieces, to the next block", () => {
    const segments: OutputSegment[] = [
      { stream: "stdout", text: "x\nNumber? " },
      { stream: "stderr", text: "warning" },
      { stream: "stdout", text: "!\n" },
    ];
    const blocks = outputBlocks(segments, 18, 64);

    expect(blocks.map((block) => joined(block.segments))).toEqual([
      "stdout:x\n",
      "stdout:Number? |stderr:warning|stdout:!\n",
    ]);
  });

  it("cuts only a line longer than maxChars, and never inside a surrogate pair", () => {
    expect(
      outputBlocks([{ stream: "stdout", text: "ab\n0123456789\n" }], 4, 64).map(textOf),
    ).toEqual(["ab\n", "0123", "4567", "89\n"]);
    // "😀" is two UTF-16 code units: a cut after "x" would split it.
    expect(outputBlocks([{ stream: "stdout", text: "xx😀yy" }], 3, 64).map(textOf)).toEqual([
      "xx",
      "😀y",
      "y",
    ]);
  });

  it("moves a whole surrogate pair to the next block when a stream changes", () => {
    const out = { stream: "stdout", text: "x".repeat(4095) } as const;
    const err = { stream: "stderr", text: "😀" } as const;
    expect(outputBlocks([out, err])).toEqual([{ segments: [out] }, { segments: [err] }]);
  });

  it("keeps stream changes inside a block and across blocks", () => {
    const segments: OutputSegment[] = [
      { stream: "stdout", text: "1\n2\n" },
      { stream: "stderr", text: "e\n" },
      { stream: "stdout", text: "3\n4\n" },
    ];
    const blocks = outputBlocks(segments, 4096, 2);

    expect(blocks.map((block) => joined(block.segments))).toEqual([
      "stdout:1\n2\n",
      "stderr:e\n|stdout:3\n",
      "stdout:4\n",
    ]);
  });

  it("changes no text, whatever the sizes (generated outputs)", () => {
    let seed = 7;
    const random = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const alphabet = ["a", "b", "\n", "é", "😀", " "];
    for (let round = 0; round < 200; round++) {
      const segments: OutputSegment[] = Array.from({ length: 1 + random(6) }, () => ({
        stream: random(2) === 0 ? "stdout" : "stderr",
        text: Array.from({ length: 1 + random(40) }, () => alphabet[random(alphabet.length)]).join(
          "",
        ),
      }));
      const maxChars = 2 + random(12);
      const maxLines = 1 + random(4);
      const blocks = outputBlocks(segments, maxChars, maxLines);

      expect(merged(blocks.flatMap((block) => block.segments))).toEqual(merged(segments));
      for (const [index, block] of blocks.entries()) {
        const text = textOf(block);
        expect(text.length).toBeGreaterThan(0);
        expect(text.length).toBeLessThanOrEqual(maxChars);
        expect(text.split("\n").length - 1).toBeLessThanOrEqual(maxLines);
        // A block that does not end a line is either the last or a full
        // piece of a line longer than a block (one less to keep a pair whole).
        if (index < blocks.length - 1 && !text.endsWith("\n")) {
          expect(text.includes("\n")).toBe(false);
          expect(text.length).toBeGreaterThanOrEqual(maxChars - 1);
        }
      }
    }
  });
});

describe("OutputText", () => {
  it("reuses the panel snapshot until decoded text changes", () => {
    const text = new OutputText().append([{ stream: "stdout", bytes: bytes("a") }]);
    const original = text.segments();
    expect(text.append([]).segments()).toBe(original);
    const split = bytes("é");
    expect(text.append([{ stream: "stdout", bytes: split.subarray(0, 1) }]).segments()).toBe(
      original,
    );
    text.append([{ stream: "stdout", bytes: split.subarray(1) }]);
    const next = text.segments();
    expect(next).not.toBe(original);
    expect(next).toEqual([{ stream: "stdout", text: "aé" }]);
    expect(text.end().segments()).toBe(next);
  });

  it("gives the same segments a piece at a time as outputSegments gives at once", () => {
    const e = bytes("é");
    const chunks: OutputChunk[] = [
      { stream: "stdout", bytes: bytes("a") },
      { stream: "stdout", bytes: e.subarray(0, 1) },
      { stream: "stderr", bytes: bytes("err\n") },
      { stream: "stdout", bytes: e.subarray(1) },
      { stream: "stdout", bytes: new Uint8Array([0xc3]) },
    ];
    const text = new OutputText();
    const seen = chunks.map((chunk) => text.append([chunk]).segments());

    expect(seen.at(1)).toEqual([{ stream: "stdout", text: "a" }]);
    expect(seen.at(-1)).toEqual(outputSegments(chunks, false));
    expect(text.end().segments()).toEqual(outputSegments(chunks));
    expect(text.segments()).toEqual([
      { stream: "stdout", text: "a" },
      { stream: "stderr", text: "err\n" },
      { stream: "stdout", text: "é\uFFFD" },
    ]);
  });

  it("hands out snapshots that later output does not change", () => {
    const text = new OutputText().append([{ stream: "stdout", bytes: bytes("a") }]);
    const before = text.segments();

    text.append([{ stream: "stdout", bytes: bytes("b") }]);

    expect(before).toEqual([{ stream: "stdout", text: "a" }]);
    expect(text.segments()).toEqual([{ stream: "stdout", text: "ab" }]);
  });
});

describe("capabilities and files (WEB-09)", () => {
  const sockets = (name: string) =>
    ({ module: "wasi_snapshot_preview1", name, kind: "function", capability: "network" }) as const;

  it("says why a program was not started, in words and by import", () => {
    expect(
      done({
        kind: "refused",
        imports: [sockets("sock_recv"), sockets("sock_send")],
        diagnostics: "",
        ...nothing,
      }),
    ).toBe(
      "The program was not started: it asks for network access, which programs running in this browser are not given (sock_recv, sock_send). Remove what needs it, then press Run again.",
    );
  });

  it("names each capability once, and imports from other modules with their module", () => {
    expect(
      refusedText([
        sockets("sock_send"),
        { module: "env", name: "fetch", kind: "function", capability: "unknown" },
        { module: "wasi", name: "thread-spawn", kind: "function", capability: "threads" },
        sockets("sock_accept"),
        {
          module: "wasi_snapshot_preview1",
          name: "proc_raise",
          kind: "function",
          capability: "signals",
        },
      ]),
    ).toBe(
      "The program was not started: it asks for network access, functions from outside the C library, threads, and signals, which programs running in this browser are not given (sock_send, env.fetch, wasi.thread-spawn, sock_accept, proc_raise). Remove what needs it, then press Run again.",
    );
  });

  it("warns that the temporary folder is full, says which limit and what failed, and asks to hear about it", () => {
    const limits = { files: 64 * 1024 * 1024, fileCount: 10_000 };
    const advice = "If the program did not check for these errors, its results may be wrong.";

    expect(FOLDER_FULL_TITLE).toBe("Warning: the program's temporary folder is full");
    expect(folderFullText("files", limits)).toEqual([
      "The program's files reached 64 MiB, the most its temporary folder can hold. Writes past it failed with “No space left on device” (ENOSPC), so a file may be cut short.",
      advice,
    ]);
    expect(folderFullText("fileCount", limits)).toEqual([
      "The program's folder reached 10,000 files and folders, the most it can hold. Creating more failed with “No space left on device” (ENOSPC), so a file may be missing.",
      advice,
    ]);
  });

  it("offers more room once, asks to confirm it, and says what changed", () => {
    const raised = { files: 256 * 1024 * 1024, fileCount: 40_000 };

    expect(FOLDER_ROOM.offer(raised)).toBe(
      "You can give programs more room once, until you close or reload this page: up to 256 MiB and 40,000 files and folders.",
    );
    expect(FOLDER_ROOM.offerButton).toBe("Give programs more room…");
    expect(FOLDER_ROOM.question(raised)).toBe(
      "Give every program you run up to 256 MiB and 40,000 files and folders until you close or reload this page? This can be done only once, and uses more of this device's memory.",
    );
    expect([FOLDER_ROOM.confirmButton, FOLDER_ROOM.cancelButton]).toEqual([
      "Give more room",
      "Cancel",
    ]);
    expect(FOLDER_ROOM.done(raised)).toBe(
      "Done: until you close or reload this page, programs get up to 256 MiB and 40,000 files and folders. Press Run to run the program again.",
    );
    expect(FOLDER_ROOM.spent).toBe(
      "The room was already raised once for this page, and it cannot be raised again.",
    );
    expect(FOLDER_ROOM.report).toBe(
      "Tell us that an exercise needs more room (GitHub, opens in a new tab)",
    );
    expect(FOLDER_ROOM.desktop).toBe(
      "Try the desktop app: its programs work in your computer's own folders (opens in a new tab)",
    );
  });

  it("lists at most 100 files and counts the rest", () => {
    expect(FILES_SHOWN).toBe(100);
    expect(moreFilesText(1)).toBe("and 1 more, not listed");
    expect(moreFilesText(9_900)).toBe("and 9,900 more, not listed");
  });

  it("words the warning with the run's own limits", () => {
    expect(folderFullText("files", { files: 1024 * 1024, fileCount: 1 })[0]).toContain(
      "reached 1 MiB,",
    );
    expect(folderFullText("fileCount", { files: 0, fileCount: 100_000 })[0]).toContain(
      "reached 100,000 files and folders,",
    );
  });
});
