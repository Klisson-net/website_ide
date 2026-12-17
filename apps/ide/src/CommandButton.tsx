import type { CommandBinding } from "@klisson/core";
import type { Ref } from "react";
import { FOLDER_ROOM } from "./run-view";
import { shortcutText } from "./useCommands";

const labels = {
  run: "Run",
  goToDiagnostic: "Go to source",
  nextDiagnostic: "Focus next compiler message",
  stop: "Stop",
  offerRoom: FOLDER_ROOM.offerButton,
  confirmRoom: FOLDER_ROOM.confirmButton,
  cancelRoom: FOLDER_ROOM.cancelButton,
};

interface CommandButtonProps {
  readonly command: CommandBinding<keyof typeof labels>;
  /** Verbatim text for actions such as a compiler message. */
  readonly content?: string;
  readonly ref?: Ref<HTMLButtonElement>;
  readonly describedBy?: string;
  readonly className?: string;
}

/** Keep an unavailable button focusable when the run changes state. */
export function CommandButton({
  command,
  content,
  ref,
  describedBy,
  className,
}: CommandButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={className}
      data-command={command.id}
      title={content === undefined ? undefined : labels[command.labelKey]}
      aria-disabled={!command.enabled}
      aria-describedby={describedBy}
      aria-keyshortcuts={command.shortcut}
      onClick={command.invoke}
    >
      {content ?? labels[command.labelKey]}
      {command.shortcut && (
        <kbd dir="ltr" aria-hidden="true">
          {shortcutText(command.shortcut)}
        </kbd>
      )}
    </button>
  );
}
