/**
 * What the page says about a run, in words (handbook, "Interface design":
 * show downloading, compiling, running, stopped and finished states in words). Kept
 * apart from React so it can be tested on its own, and so that every sentence
 * the page shows about a run is in one place, ready for translation.
 */
import {
  clangDiagnostics,
  SOURCE_FILE,
  isCut,
  WASI_MODULE,
  type BundleProgress,
  type FileLimitName,
  type FileLimits,
  type OutputChunk,
  type OutputStream,
  type RefusedCapability,
  type RefusedImport,
  type RunOutcome,
  type RunStage,
  type StreamCounts,
} from "@klisson/browser-runtime";
import type { FileId } from "@klisson/core";

/** Parse once per build so the keyboard command and the panel agree on the available locations. */
export function compilerTranscript(transcript: string | null, fileId: FileId, compiled: string) {
  const text = transcript === null ? "" : transcript.trimEnd() || "None";
  const source = { id: fileId, path: SOURCE_FILE, text: compiled };
  const diagnostics = clangDiagnostics(text, [source]);
  const byLine = new Map(diagnostics.map((d) => [d.outputLine, d]));
  return {
    hasTarget: diagnostics.some((d) => d.range !== null),
    rows: text.split("\n").map((line, index) => ({ line, diagnostic: byLine.get(index) })),
  };
}

export type RunView =
  | { readonly kind: "idle" }
  | { readonly kind: "running"; readonly stage: RunStage | null }
  | { readonly kind: "done"; readonly outcome: RunOutcome; readonly source: string }
  /** Run was pressed with a standard input over its limit; nothing started. */
  | { readonly kind: "input-too-large"; readonly bytes: number; readonly limit: number };

const megabytes = (bytes: number): string => (bytes / 1e6).toFixed(1);

/**
 * The interface's language, for the `Intl` formats below, until I18N-02
 * brings the message catalogue and the user's choice of language.
 */
const LOCALE = "en";

const seconds = new Intl.NumberFormat(LOCALE, {
  style: "unit",
  unit: "second",
  unitDisplay: "long",
  maximumFractionDigits: 1,
});
const milliseconds = new Intl.NumberFormat(LOCALE, {
  style: "unit",
  unit: "millisecond",
  unitDisplay: "long",
});

/** A time limit for people: "10 seconds", "1.5 seconds", "500 milliseconds". */
export const durationText = (ms: number): string =>
  ms < 1000 ? milliseconds.format(ms) : seconds.format(ms / 1000);

const mebibytes = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

/**
 * A memory size for people, in mebibytes: "256 MiB", "5.1 MiB". Memory is
 * limited in 64 KiB pages and its limits are powers of two, which binary
 * units show as round numbers (256 MiB rather than 268.4 MB). The unit
 * symbol is language text too (French writes "Mio"): it moves into the
 * messages with I18N-02.
 */
export const memoryText = (bytes: number): string =>
  `${mebibytes.format(bytes / (1024 * 1024))} MiB`;

/** A size for people: "1 byte", "512 bytes", "12.3 kB", "1.0 MB". */
export function sizeText(bytes: number): string {
  if (bytes === 1) return "1 byte";
  if (bytes < 1000) return `${String(bytes)} bytes`;
  if (bytes < 1e6) return `${(bytes / 1e3).toFixed(1)} kB`;
  return `${megabytes(bytes)} MB`;
}

/**
 * The status line. Screen readers announce it, so it changes only when the
 * run moves to another stage; download progress is shown beside it instead.
 */
export function statusText(view: RunView): string {
  switch (view.kind) {
    case "idle":
      return "Ready. The first run downloads the C compiler.";
    case "running":
      return view.stage === null ? "Starting" : stageText(view.stage);
    case "done":
      return outcomeText(view.outcome);
    case "input-too-large":
      return `The standard input is ${sizeText(view.bytes)}, more than the ${sizeText(view.limit)} limit. Shorten it and press Run again.`;
  }
}

function stageText(stage: RunStage): string {
  switch (stage.stage) {
    case "toolchain":
      return stage.progress.source === "cache"
        ? "Checking the C compiler saved in this browser"
        : "Downloading the C compiler";
    case "starting":
      return "Starting the C compiler";
    case "compiling":
      return "Compiling main.c as C17";
    case "running":
      return "Running";
  }
}

function outcomeText(outcome: RunOutcome): string {
  switch (outcome.kind) {
    case "exited":
      return outcome.exitCode === 0
        ? "Finished: exit code 0"
        : `Finished with exit code ${String(outcome.exitCode)}`;
    case "runtime-failure":
      return `The program stopped with an error: ${outcome.message}`;
    case "refused":
      return refusedText(outcome.imports);
    case "build-failed":
      return "Build failed: see the compiler messages";
    case "toolchain-failed":
      return toolchainFailureText(outcome);
    case "stopped":
      return stoppedText(outcome.during);
    case "limit-exceeded":
      return limitText(outcome);
    case "failed":
      return `Something went wrong: ${outcome.message.replace(/\.$/, "")}. Press Run to try again.`;
  }
}

/**
 * Which limit ended the run (WEB-08), with the limit itself, so the learner
 * knows what happened and what the rule is. The source is never touched, so
 * the page only says how to go on.
 */
function limitText(outcome: Extract<RunOutcome, { kind: "limit-exceeded" }>): string {
  switch (outcome.limit) {
    case "build-time":
      return `Stopped compiling main.c: it took more than ${durationText(outcome.ms)}, the build time limit. Press Run to start again.`;
    case "run-time":
      return `Stopped the program: it ran for more than ${durationText(outcome.ms)}, its time limit. Press Run to start again.`;
    case "output":
      return `Stopped the program: it wrote more than ${sizeText(outcome.bytes)} of output, its output limit. Press Run to start again.`;
    case "memory":
      return `The program needs ${memoryText(outcome.neededBytes)} of memory to start, more than its ${memoryText(outcome.bytes)} memory limit. Make its global and static arrays smaller, then press Run again.`;
  }
}

/** What each capability a program may not have is, in words. */
const REFUSED_CAPABILITIES: Record<RefusedCapability, string> = {
  network: "network access",
  signals: "signals",
  threads: "threads",
  unknown: "functions from outside the C library",
};

const list = new Intl.ListFormat(LOCALE, { type: "conjunction" });

/** An import as the page names it: a WASI function by its name, anything else as `module.name`. */
const importName = ({ module, name }: RefusedImport): string =>
  module === WASI_MODULE ? name : `${module}.${name}`;

/**
 * Why a program was not started (WEB-09): what it asks for, in words, and
 * the imports themselves, so a teacher can find them.
 */
export function refusedText(imports: readonly RefusedImport[]): string {
  const capabilities = [...new Set(imports.map((entry) => entry.capability))];
  const asked = list.format(capabilities.map((capability) => REFUSED_CAPABILITIES[capability]));
  const names = imports.map(importName).join(", ");
  return `The program was not started: it asks for ${asked}, which programs running in this browser are not given (${names}). Remove what needs it, then press Run again.`;
}

const count = new Intl.NumberFormat(LOCALE);

/** The title of the warning shown when the program's temporary folder is full (WEB-09). */
export const FOLDER_FULL_TITLE = "Warning: the program's temporary folder is full";

/**
 * The warning shown when the program reached a file limit (WEB-09), in
 * whole sentences: what was full, what failed (ENOSPC, which the program
 * may not have checked), and what it means. The warning has its own place
 * on the page, so a learner sees it even when the output looks right; what
 * it offers next is in FOLDER_ROOM.
 */
export function folderFullText(limit: FileLimitName, limits: FileLimits): readonly string[] {
  const what =
    limit === "files"
      ? `The program's files reached ${memoryText(limits.files)}, the most its temporary folder can hold. Writes past it failed with “No space left on device” (ENOSPC), so a file may be cut short.`
      : `The program's folder reached ${count.format(limits.fileCount)} files and folders, the most it can hold. Creating more failed with “No space left on device” (ENOSPC), so a file may be missing.`;
  return [what, "If the program did not check for these errors, its results may be wrong."];
}

/** Both raised file limits in words: "256 MiB and 40,000 files and folders". */
const roomText = (limits: FileLimits): string =>
  `${memoryText(limits.files)} and ${count.format(limits.fileCount)} files and folders`;

/**
 * What the folder-full warning offers next, by how far the learner went
 * (WEB-09): the offer to raise the limits once for this page, the question
 * that confirms it, what changed once it is done, and, when even the raised
 * limits were reached, that they cannot be raised again.
 */
export const FOLDER_ROOM = {
  offer: (raised: FileLimits): string =>
    `You can give programs more room once, until you close or reload this page: up to ${roomText(raised)}.`,
  offerButton: "Give programs more room…",
  question: (raised: FileLimits): string =>
    `Give every program you run up to ${roomText(raised)} until you close or reload this page? This can be done only once, and uses more of this device's memory.`,
  confirmButton: "Give more room",
  cancelButton: "Cancel",
  done: (raised: FileLimits): string =>
    `Done: until you close or reload this page, programs get up to ${roomText(raised)}. Press Run to run the program again.`,
  spent: "The room was already raised once for this page, and it cannot be raised again.",
  /** The link to a new GitHub issue: on its own, so that it reads well in any language. */
  report: "Tell us that an exercise needs more room (GitHub, opens in a new tab)",
  /** The suggestion of the desktop app, once it can be downloaded (DESKTOP_DOWNLOAD_URL). */
  desktop:
    "Try the desktop app: its programs work in your computer's own folders (opens in a new tab)",
} as const;

/** The heading and the sentence above the list of files the program left. */
export const FILES_TITLE = "Files in the program's folder";
export const FILES_HINT =
  "What the program's folder held when it ended. It is made for each run and thrown away after it.";

/**
 * How many of the program's files the page lists. A program can leave up to
 * 10,000 files (more with other limits); listing them all would make the page
 * hundreds of screens long, so the rest are counted instead.
 */
export const FILES_SHOWN = 100;

/** The line under a cut list of files: how many were not listed. */
export function moreFilesText(hidden: number): string {
  return `and ${count.format(hidden)} more, not listed`;
}

/** What was stopped. The source is never touched, so the page only says how to go on. */
function stoppedText(during: Extract<RunOutcome, { kind: "stopped" }>["during"]): string {
  switch (during) {
    case null:
      return "Stopped. Press Run to start again.";
    case "toolchain":
      return "Stopped while loading the C compiler. Press Run to start again.";
    case "starting":
      return "Stopped while starting the C compiler. Press Run to start again.";
    case "compiling":
      return "Stopped while compiling main.c. Press Run to start again.";
    case "running":
      return "Stopped the program before it finished. Press Run to start again.";
  }
}

/**
 * Why the compiler could not be loaded. A file that fails verification is
 * never used (WEB-02), so the page says so rather than only "failed".
 */
function toolchainFailureText({
  code,
  message,
  retryable,
}: Extract<RunOutcome, { kind: "toolchain-failed" }>): string {
  if (code === "download") {
    return `Could not download the C compiler (${message}). Press Run to try again.`;
  }
  if (code === "cancelled") {
    return "The C compiler download was cancelled. Press Run to try again.";
  }
  if (code === "file-size" && retryable) {
    return `The C compiler download was cut short (${message}). Press Run to try again.`;
  }
  return `The downloaded C compiler failed its integrity check (${message}), so it was not used.`;
}

/** The toolchain download's progress, while there is one to show. */
export function downloadProgress(view: RunView): BundleProgress | null {
  return view.kind === "running" &&
    view.stage?.stage === "toolchain" &&
    view.stage.progress.totalBytes > 0
    ? view.stage.progress
    : null;
}

/** For example "12.3 of 84.0 MB". */
export const progressText = ({ doneBytes, totalBytes }: BundleProgress): string =>
  `${megabytes(doneBytes)} of ${megabytes(totalBytes)} MB`;

export interface OutputSegment {
  readonly stream: OutputChunk["stream"];
  readonly text: string;
}

/**
 * Program output as text, one segment per change of stream, in the order the
 * program wrote it, decoded as the output arrives: `append` decodes only the
 * new chunks, so showing output while a program runs costs what is new, not
 * everything so far. Each stream is decoded as UTF-8 on its own, so a
 * character split across two writes is kept whole; invalid bytes show as
 * U+FFFD.
 *
 * Until `end`, a character still incomplete at the end of a stream is left
 * out until its last bytes arrive, instead of showing as U+FFFD.
 */
export class OutputText {
  readonly #decoders = { stdout: new TextDecoder(), stderr: new TextDecoder() };
  readonly #segments: { stream: OutputStream; text: string }[] = [];
  #snapshot: readonly OutputSegment[] | undefined;

  append(chunks: readonly OutputChunk[]): this {
    for (const chunk of chunks) {
      this.#add(chunk.stream, this.#decoders[chunk.stream].decode(chunk.bytes, { stream: true }));
    }
    return this;
  }

  /** The output is complete: shows what is left of an incomplete character as U+FFFD. */
  end(): this {
    this.#add("stdout", this.#decoders.stdout.decode());
    this.#add("stderr", this.#decoders.stderr.decode());
    return this;
  }

  /**
   * Once a stream reaches its limit, its counts keep changing. Keep the same
   * snapshot until decoded text changes, so React can skip the output panel.
   */
  segments(): readonly OutputSegment[] {
    this.#snapshot ??= this.#segments.map((segment) => ({ ...segment }));
    return this.#snapshot;
  }

  #add(stream: OutputStream, text: string): void {
    if (text.length === 0) return;
    this.#snapshot = undefined;
    const last = this.#segments.at(-1);
    if (last?.stream === stream) last.text += text;
    else this.#segments.push({ stream, text });
  }
}

/** All of `output` as segments; see OutputText. `ended` false leaves an incomplete last character out. */
export function outputSegments(
  output: readonly OutputChunk[],
  ended = true,
): readonly OutputSegment[] {
  const text = new OutputText().append(output);
  if (ended) text.end();
  return text.segments();
}

/** A group of whole lines of output, drawn as one block of the output view. */
export interface OutputBlock {
  readonly segments: readonly OutputSegment[];
}

/**
 * Splits the output into blocks of at most `maxLines` lines and `maxChars`
 * characters, in order, without changing the text. A block ends after a
 * newline, so blocks stacked one under the other look exactly like the text
 * in one piece; only a line longer than `maxChars` is cut, between two
 * characters.
 *
 * The output view lets the browser skip the layout of blocks out of sight,
 * so a megabyte of output costs a few milliseconds to draw instead of
 * hundreds (measured in Chromium, Firefox and WebKit, WEB-07).
 */
export function outputBlocks(
  segments: readonly OutputSegment[],
  maxChars = 4096,
  // Keep the 1 MiB short-line fixture below 512 blocks. See app.css.
  maxLines = 256,
): OutputBlock[] {
  const blocks: OutputBlock[] = [];
  let current: OutputSegment[] = [];
  let chars = 0;
  let lines = 0;
  const add = (stream: OutputStream, piece: string, newlines: number): void => {
    const last = current.at(-1);
    if (last?.stream === stream) current[current.length - 1] = { stream, text: last.text + piece };
    else current.push({ stream, text: piece });
    chars += piece.length;
    lines += newlines;
  };
  const close = (): void => {
    if (current.length > 0) blocks.push({ segments: current });
    current = [];
    chars = 0;
    lines = 0;
  };
  for (const { stream, text } of segments) {
    let start = 0;
    while (start < text.length) {
      // Look at what still fits in this block, noting the last newline in it.
      const window = Math.min(text.length, start + maxChars - chars);
      let afterNewline = -1;
      let newlines = 0;
      for (let index = start; index < window && lines + newlines < maxLines; index++) {
        if (text.charCodeAt(index) === 10) {
          newlines += 1;
          afterNewline = index + 1;
        }
      }
      if (lines + newlines < maxLines && chars + (window - start) < maxChars) {
        // The rest of this segment fits, and the block has room for more.
        add(stream, text.slice(start, window), newlines);
        start = window;
      } else if (afterNewline !== -1) {
        // Full: end the block after the last whole line that fits.
        add(stream, text.slice(start, afterNewline), newlines);
        start = afterNewline;
        close();
      } else if (lines > 0) {
        // The line in progress does not fit: move its start to a new block.
        const tail = takeUnfinishedLine(current);
        close();
        for (const segment of tail) add(segment.stream, segment.text, 0);
      } else {
        // One line longer than a block: cut it, keeping a surrogate pair whole.
        let cut = window;
        const before = text.charCodeAt(cut - 1);
        if (cut < text.length && maxChars > 1 && before >= 0xd800 && before <= 0xdbff) cut -= 1;
        // A previous stream may have left just one slot. Close its block
        // without an empty segment, then retry the pair in a fresh block.
        if (cut > start) add(stream, text.slice(start, cut), 0);
        start = cut;
        close();
      }
    }
  }
  close();
  return blocks;
}

/**
 * Removes from `segments` the text after their last newline, and returns it.
 * `segments` must contain a newline.
 */
function takeUnfinishedLine(segments: OutputSegment[]): OutputSegment[] {
  const tail: OutputSegment[] = [];
  for (;;) {
    const last = segments.pop();
    if (last === undefined) throw new Error("no newline in the block");
    const newline = last.text.lastIndexOf("\n");
    if (newline === -1) {
      tail.unshift(last);
      continue;
    }
    if (newline < last.text.length - 1) {
      tail.unshift({ stream: last.stream, text: last.text.slice(newline + 1) });
    }
    segments.push({ stream: last.stream, text: last.text.slice(0, newline + 1) });
    return tail;
  }
}

/** The standard input box's label and the sentence under it. */
export const STDIN_LABEL = "Standard input";
export const STDIN_HINT =
  "Given to the program when it starts, as if typed in advance. Reading past the end gives end of file (EOF).";

const STREAM_NAMES: Record<OutputStream, string> = {
  stdout: "Standard output",
  stderr: "Standard error",
};

/**
 * One sentence for each stream that reached its limit, saying how much was
 * kept and how much more the program wrote; none when nothing was cut.
 */
export function cutNotices(counts: StreamCounts): string[] {
  return (["stdout", "stderr"] as const)
    .filter((stream) => isCut(counts, stream))
    .map((stream) => {
      const { written, kept } = counts[stream];
      return `${STREAM_NAMES[stream]} reached its limit: the first ${sizeText(kept)} are shown, the remaining ${sizeText(written - kept)} were not kept.`;
    });
}
