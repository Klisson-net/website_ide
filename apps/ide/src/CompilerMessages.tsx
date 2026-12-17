import type { ClangDiagnostic } from "@klisson/browser-runtime";
import { commandRegistry, type SourceRange } from "@klisson/core";
import { Fragment, memo, type Ref } from "react";
import { CommandButton } from "./CommandButton";
import type { compilerTranscript } from "./run-view";
import { shortcutPlatform, shortcutText } from "./useCommands";

const messages = {
  title: "Compiler messages",
  next: "to focus the next message.",
  jump: "Click a message or press Enter to go to its source.",
  stale: "The source has changed since this build. Run again to update the locations.",
};

interface CompilerMessagesProps {
  readonly ref?: Ref<HTMLPreElement>;
  readonly transcript: ReturnType<typeof compilerTranscript>;
  readonly shortcut: string | undefined;
  readonly current: boolean;
  readonly navigate: (range: SourceRange) => void;
}

/**
 * Preserve the compiler's transcript, including the byte columns, excerpts,
 * carets and unrecognised lines. Only headers mapped to this draft are actions.
 */
export const CompilerMessages = memo(function CompilerMessages({
  ref,
  transcript: { rows, hasTarget },
  shortcut,
  current,
  navigate,
}: CompilerMessagesProps) {
  return (
    <section
      aria-labelledby="diagnostics-title"
      aria-keyshortcuts={current && hasTarget ? shortcut : undefined}
    >
      <h2 id="diagnostics-title">{messages.title}</h2>
      {hasTarget && (
        <p className="hint">
          {current ? (
            <>
              {shortcut && (
                <>
                  <kbd dir="ltr">{shortcutText(shortcut)}</kbd> {messages.next}{" "}
                </>
              )}
              {messages.jump}
            </>
          ) : (
            messages.stale
          )}
        </p>
      )}
      <pre ref={ref} className="diagnostics" dir="ltr">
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
