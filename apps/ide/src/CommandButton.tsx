import type { CommandBinding } from "@klisson/core";
import type { Ref } from "react";
import { FOLDER_ROOM } from "./run-view";

const labels = {
  run: "Run",
  stop: "Stop",
  offerRoom: FOLDER_ROOM.offerButton,
  confirmRoom: FOLDER_ROOM.confirmButton,
  cancelRoom: FOLDER_ROOM.cancelButton,
};

interface CommandButtonProps {
  readonly command: CommandBinding<keyof typeof labels>;
  readonly ref?: Ref<HTMLButtonElement>;
  readonly describedBy?: string;
  readonly className?: string;
}

/** Keep an unavailable button focusable when the run changes state. */
export function CommandButton({ command, ref, describedBy, className }: CommandButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={className}
      data-command={command.id}
      aria-disabled={!command.enabled}
      aria-describedby={describedBy}
      aria-keyshortcuts={command.shortcut}
      onClick={command.invoke}
    >
      {labels[command.labelKey]}
      {command.shortcut && (
        <kbd dir="ltr" aria-hidden="true">
          {command.shortcut.replace("Control", "Ctrl").replace("Meta", "⌘")}
        </kbd>
      )}
    </button>
  );
}
