import { commandRegistry, type CommandDefinition } from "@klisson/core";
import { useEffect, useEffectEvent } from "react";

/** Bind only while this workspace is mounted. */
export function useCommands<const Id extends string, const Label extends string>(
  definitions: Readonly<Record<Id, CommandDefinition<Label>>>,
) {
  const commands = commandRegistry(/^Mac/.test(navigator.platform) ? "mac" : "other", definitions);
  // One listener for the workspace, always using the current source and run state.
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!event.getModifierState("AltGraph") && commands.handleKey(event)) {
      event.preventDefault();
    }
  });
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      onShortcut(event);
    };
    document.addEventListener("keydown", keyDown);
    return () => {
      document.removeEventListener("keydown", keyDown);
    };
  }, []);

  return commands;
}
