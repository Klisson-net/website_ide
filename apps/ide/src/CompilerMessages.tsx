import { clangDiagnostics, SOURCE_FILE, type ClangDiagnostic } from "@klisson/browser-runtime";
import { commandRegistry, type FileId, type SourceRange } from "@klisson/core";
import { Fragment, memo, useMemo } from "react";
import { CommandButton } from "./CommandButton";
import { shortcutPlatform } from "./useCommands";

const messages = {
  title: "Compiler messages",
  none: "None",
  jump: "Choose an underlined message to go to its location in the editor.",
  stale: "The source has changed since this build. Run again to update the locations.",
};

interface CompilerMessagesProps {
  readonly transcript: string | null;
  readonly fileId: FileId;
  readonly compiled: string;
  readonly current: boolean;
  readonly navigate: (range: SourceRange) => void;
}

/**
 * Preserve the compiler's transcript, including the byte columns, excerpts,
 * carets and unrecognised lines. Only headers mapped to this draft are actions.
 */
export const CompilerMessages = memo(function CompilerMessages({
  transcript,
  fileId,
  compiled,
  current,
  navigate,
}: CompilerMessagesProps) {
  const text = transcript === null ? "" : transcript.trimEnd() || messages.none;
  const rows = useMemo(() => {
    const source = { id: fileId, path: SOURCE_FILE, text: compiled };
    const byLine = new Map(clangDiagnostics(text, [source]).map((d) => [d.outputLine, d]));
    return text.split("\n").map((line, index) => ({ line, diagnostic: byLine.get(index) }));
  }, [text, compiled, fileId]);
  const hasTarget = rows.some((row) => row.diagnostic?.range != null);

  return (
    <section aria-labelledby="diagnostics-title">
      <h2 id="diagnostics-title">{messages.title}</h2>
      {hasTarget && <p className="hint">{current ? messages.jump : messages.stale}</p>}
      <pre className="diagnostics" dir="ltr">
        {rows.map(({ line, diagnostic }, index) => (
          <Fragment key={index}>
            {index > 0 && "\n"}
            {diagnostic ? (
              <MessageLine
                line={line}
                diagnostic={diagnostic}
                current={current}
                navigate={navigate}
              />
            ) : (
              line
            )}
          </Fragment>
        ))}
      </pre>
    </section>
  );
});

function MessageLine({
  line,
  diagnostic,
  current,
  navigate,
}: {
  readonly line: string;
  readonly diagnostic: ClangDiagnostic;
  readonly current: boolean;
  readonly navigate: CompilerMessagesProps["navigate"];
}) {
  const { range, severity } = diagnostic;
  const className = `diagnostic ${severity === "fatal error" ? "error" : severity}`;
  if (!range || !current) return <span className={className}>{line}</span>;

  // One command ID with a different source position in each row.
  const commands = commandRegistry(shortcutPlatform(), {
    "klisson.goToDiagnostic": {
      labelKey: "goToDiagnostic",
      enabled: true,
      execute: () => {
        navigate(range);
      },
    },
  });
  return (
    <CommandButton
      command={commands.get("klisson.goToDiagnostic")}
      className={className}
      content={line}
    />
  );
}
