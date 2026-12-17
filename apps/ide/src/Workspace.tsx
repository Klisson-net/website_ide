import {
  BrowserRuntime,
  DEFAULT_STREAM_LIMITS,
  type FileLimits,
  NO_OUTPUT,
  type StreamCounts,
} from "@klisson/browser-runtime";
import { createFileId, type SourceRange } from "@klisson/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CommandButton } from "./CommandButton";
import { CompilerMessages } from "./CompilerMessages";
import {
  DESKTOP_DOWNLOAD_URL,
  fileLimitsFor,
  MORE_ROOM_ISSUE_URL,
  RAISED_FILE_LIMITS,
  type FolderRoom,
} from "./folder-room";
import { OutputView } from "./OutputView";
import {
  compilerTranscript,
  cutNotices,
  downloadProgress,
  FOLDER_ROOM,
  folderFullText,
  moreFilesText,
  FOLDER_FULL_TITLE,
  FILES_HINT,
  FILES_SHOWN,
  FILES_TITLE,
  OutputText,
  progressText,
  sizeText,
  statusText,
  STDIN_HINT,
  STDIN_LABEL,
  type OutputSegment,
  type RunView,
} from "./run-view";
import { STARTER_SOURCE } from "./starter";
import { useCommands } from "./useCommands";

/** Where the toolchain bundle folders are served (toolchainBundle() in vite.config.ts). */
const toolchainUrl = (): string =>
  new URL(`${import.meta.env.BASE_URL}toolchain/`, window.location.href).href;

/** The output received so far while a program runs, decoded. */
interface LiveOutput {
  readonly segments: readonly OutputSegment[];
  readonly counts: StreamCounts;
}

const NOTHING_YET: LiveOutput = { segments: [], counts: NO_OUTPUT };

/**
 * One C17 file, its standard input, Run and Stop buttons and what the run
 * gave (WEB-05 to WEB-08). Plain text areas stand in for the editor (IDE-04,
 * IDE-20) and the terminal (WEB-14). Compiler messages point into the built draft.
 *
 * Compiling and running happen in workers, so the editor stays usable during
 * a run. Stop ends the run's busy worker at once. The program's output appears
 * as it is written, and stays after Stop. The runtime's default time, memory
 * and output limits end a run that goes too far (WEB-08): the status says
 * which limit, and the source and output stay as they were.
 *
 * The program runs with only the capabilities the runtime grants, in a
 * folder of its own (WEB-09): a program that asks for more, such as network
 * access, is not started and the status says why, and the files the program
 * left in its folder are listed after the run. When a program fills its
 * folder, a warning says so and offers, once, to give programs more room
 * until the page is closed or reloaded (folder-room.ts).
 */
export function Workspace() {
  const [source, setSource] = useState(STARTER_SOURCE);
  const [fileId] = useState(() => createFileId(crypto));
  const editor = useRef<HTMLTextAreaElement>(null);
  const [stdin, setStdin] = useState("");
  const [view, setView] = useState<RunView>({ kind: "idle" });
  const [live, setLive] = useState<LiveOutput>(NOTHING_YET);
  /** Programs' room in their folder: raised at most once, for as long as the page is open. */
  const [room, setRoom] = useState<FolderRoom>("default");
  /** Whether the question that confirms raising the room is shown. */
  const [confirming, setConfirming] = useState(false);
  /**
   * Where keyboard focus goes after the warning's buttons change: they are
   * replaced by the question, by the offer again, or by what was done.
   */
  const focusNext = useRef<"question" | "offer" | "done" | null>(null);
  const questionButton = useRef<HTMLButtonElement | null>(null);
  const offerButton = useRef<HTMLButtonElement | null>(null);
  const doneLine = useRef<HTMLParagraphElement | null>(null);
  /** The file limits of the last run, which its warning names. */
  const [ranWith, setRanWith] = useState<FileLimits>(() => fileLimitsFor("default"));
  const runtime = useRef<BrowserRuntime | null>(null);
  /** Stops the current run; null when there is none. */
  const stopRun = useRef<AbortController | null>(null);
  /** The animation frame that will show newly received output, if one is due. */
  const frame = useRef<number | null>(null);

  useEffect(
    () => () => {
      // Leaving the page ends the run and the compiler worker.
      runtime.current?.dispose();
      runtime.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  useEffect(() => {
    const target = { question: questionButton, offer: offerButton, done: doneLine };
    if (focusNext.current !== null) target[focusNext.current].current?.focus();
    focusNext.current = null;
  }, [confirming, room]);

  const running = view.kind === "running";

  const run = (): void => {
    if (stopRun.current !== null) return;
    // The run gets its own copies: edits made while it runs do not change it.
    const snapshot = new TextEncoder().encode(source);
    const input = new TextEncoder().encode(stdin);
    if (input.length > DEFAULT_STREAM_LIMITS.stdin) {
      setView({ kind: "input-too-large", bytes: input.length, limit: DEFAULT_STREAM_LIMITS.stdin });
      return;
    }
    runtime.current ??= new BrowserRuntime({ bundleBaseUrl: toolchainUrl() });
    const stop = new AbortController();
    stopRun.current = stop;
    const fileLimits = fileLimitsFor(room);
    setRanWith(fileLimits);
    setConfirming(false);
    setView({ kind: "running", stage: null });
    setLive(NOTHING_YET);
    // Output can arrive far more often than the screen redraws: decode it as
    // it comes, and show it at most once per frame.
    const received = new OutputText();
    let counts = NO_OUTPUT;
    const show = (): void => {
      frame.current = null;
      setLive({ segments: received.segments(), counts });
    };
    const endLive = (): void => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
    runtime.current
      .run(snapshot, {
        stdin: input,
        limits: fileLimits,
        signal: stop.signal,
        onStage: (stage) => {
          setView({ kind: "running", stage });
        },
        onOutput: (batch) => {
          received.append(batch.chunks);
          counts = batch.counts;
          frame.current ??= requestAnimationFrame(show);
        },
      })
      .finally(() => {
        endLive();
        if (stopRun.current === stop) stopRun.current = null;
      })
      .then(
        (outcome) => {
          // The outcome's output is what arrived above: finish decoding it
          // rather than decode a megabyte again.
          setLive(
            "output" in outcome
              ? { segments: received.end().segments(), counts: outcome.counts }
              : NOTHING_YET,
          );
          setView({ kind: "done", source, outcome });
        },
        (error: unknown) => {
          setView({ kind: "done", source, outcome: { kind: "failed", message: String(error) } });
        },
      );
  };

  const stop = (): void => {
    stopRun.current?.abort();
  };

  const outcome = view.kind === "done" ? view.outcome : null;
  const compiled = view.kind === "done" ? view.source : "";
  const messageBox = useRef<HTMLPreElement>(null);
  const diagnostics = outcome !== null && "diagnostics" in outcome ? outcome.diagnostics : null;
  const transcript = useMemo(
    () => compilerTranscript(diagnostics, fileId, compiled),
    [diagnostics, fileId, compiled],
  );
  const current = source === compiled;
  const navigate = useCallback(
    (range: SourceRange): void => {
      const field = editor.current;
      if (!field || range.fileId !== fileId || field.value !== compiled) return;
      field.setSelectionRange(range.start.offset, range.end.offset);
      field.focus();
    },
    [compiled, fileId],
  );
  // While running, what has arrived so far; afterwards, all the outcome kept.
  const shown = running || (outcome !== null && "output" in outcome) ? live : NOTHING_YET;
  const notices = cutNotices(shown.counts);
  // The files the program left, when it ended by itself: Stop takes them with its worker.
  const files = outcome !== null && "files" in outcome ? outcome.files : null;
  const fileLimit = outcome !== null && "fileLimit" in outcome ? outcome.fileLimit : null;
  const download = downloadProgress(view);

  const canRaise = fileLimit !== null && room === "default";
  const commands = useCommands({
    "klisson.run": {
      labelKey: "run",
      enabled: !running,
      shortcuts: { other: "Control+Enter", mac: "Meta+Enter" },
      execute: run,
    },
    "klisson.stop": {
      labelKey: "stop",
      enabled: running,
      shortcuts: { other: "Control+Shift+Enter", mac: "Meta+Shift+Enter" },
      execute: stop,
    },
    "klisson.nextDiagnostic": {
      labelKey: "nextDiagnostic",
      enabled: current && transcript.hasTarget,
      shortcuts: { other: "Control+F8", mac: "Meta+F8" },
      execute: () => {
        // Some systems skip buttons in Tab order. Keep a direct keyboard route
        // through just the navigable messages, wrapping after the last one.
        const buttons = messageBox.current?.querySelectorAll("button");
        if (!buttons?.length) return;
        const index = Array.from(buttons).findIndex((button) => button === document.activeElement);
        buttons.item((index + 1) % buttons.length).focus();
      },
    },
    "klisson.folder.offer": {
      labelKey: "offerRoom",
      enabled: canRaise && !confirming,
      execute: () => {
        focusNext.current = "question";
        setConfirming(true);
      },
    },
    "klisson.folder.confirm": {
      labelKey: "confirmRoom",
      enabled: canRaise && confirming,
      execute: () => {
        focusNext.current = "done";
        setRoom("raised");
        setConfirming(false);
      },
    },
    "klisson.folder.cancel": {
      labelKey: "cancelRoom",
      enabled: canRaise && confirming,
      execute: () => {
        focusNext.current = "offer";
        setConfirming(false);
      },
    },
  });

  return (
    <>
      <section className="editor" aria-label="Source">
        <label htmlFor="source">main.c</label>
        <textarea
          id="source"
          ref={editor}
          dir="ltr"
          value={source}
          onChange={(event) => {
            setSource(event.target.value);
          }}
          rows={14}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          wrap="off"
        />
      </section>

      <div className="toolbar">
        <CommandButton command={commands.get("klisson.run")} />
        <CommandButton command={commands.get("klisson.stop")} className="stop" />
        <span className="profile">C17, runs in this browser</span>
      </div>

      <p className="status" role="status">
        {statusText(view)}
      </p>
      {fileLimit !== null && (
        // A warning of its own, not a line under the output: the output may look right.
        <section className="warning" role="alert" aria-labelledby="folder-full-title">
          <h2 id="folder-full-title">{FOLDER_FULL_TITLE}</h2>
          {folderFullText(fileLimit, ranWith).map((line) => (
            <p key={line}>{line}</p>
          ))}
          {room === "raised" ? (
            // Raised during this run's warning, or already raised for this run.
            <p ref={doneLine} tabIndex={-1}>
              {ranWith.files < RAISED_FILE_LIMITS.files
                ? FOLDER_ROOM.done(RAISED_FILE_LIMITS)
                : FOLDER_ROOM.spent}
            </p>
          ) : confirming ? (
            <div className="confirm">
              <p id="folder-room-question">{FOLDER_ROOM.question(RAISED_FILE_LIMITS)}</p>
              <div className="toolbar">
                <CommandButton
                  command={commands.get("klisson.folder.confirm")}
                  describedBy="folder-room-question"
                  ref={questionButton}
                />
                <CommandButton command={commands.get("klisson.folder.cancel")} />
              </div>
            </div>
          ) : (
            <>
              <p>{FOLDER_ROOM.offer(RAISED_FILE_LIMITS)}</p>
              <CommandButton command={commands.get("klisson.folder.offer")} ref={offerButton} />
            </>
          )}
          <ul className="links">
            {DESKTOP_DOWNLOAD_URL !== null && (
              <li>
                <a href={DESKTOP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
                  {FOLDER_ROOM.desktop}
                </a>
              </li>
            )}
            <li>
              <a href={MORE_ROOM_ISSUE_URL} target="_blank" rel="noopener noreferrer">
                {FOLDER_ROOM.report}
              </a>
            </li>
          </ul>
        </section>
      )}
      {download !== null && (
        <p className="download">
          <progress
            aria-label="C compiler download"
            max={download.totalBytes}
            value={download.doneBytes}
          />{" "}
          <span>{progressText(download)}</span>
        </p>
      )}

      <CompilerMessages
        ref={messageBox}
        transcript={transcript}
        shortcut={commands.get("klisson.nextDiagnostic").shortcut}
        current={current}
        navigate={navigate}
      />

      <section className="stdin">
        <label htmlFor="stdin">{STDIN_LABEL}</label>
        <textarea
          id="stdin"
          dir="ltr"
          value={stdin}
          onChange={(event) => {
            setStdin(event.target.value);
          }}
          aria-describedby="stdin-hint"
          rows={4}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          wrap="off"
        />
        <p id="stdin-hint" className="hint">
          {STDIN_HINT}
        </p>
      </section>

      <section aria-labelledby="output-title">
        <h2 id="output-title">Program output</h2>
        <OutputView segments={shown.segments} />
        {notices.map((notice) => (
          <p key={notice} className="cut">
            {notice}
          </p>
        ))}
        {outcome?.kind === "exited" && <p className="exit">Exit code {String(outcome.exitCode)}</p>}
      </section>

      {files !== null && files.length > 0 && (
        <section aria-labelledby="files-title">
          <h2 id="files-title">{FILES_TITLE}</h2>
          <p className="hint">{FILES_HINT}</p>
          <ul className="files">
            {files.slice(0, FILES_SHOWN).map((file) => (
              <li key={file.path}>
                <bdi className="path">{file.path}</bdi> <span>({sizeText(file.data.length)})</span>
              </li>
            ))}
          </ul>
          {files.length > FILES_SHOWN && (
            <p className="hint">{moreFilesText(files.length - FILES_SHOWN)}</p>
          )}
        </section>
      )}
    </>
  );
}
