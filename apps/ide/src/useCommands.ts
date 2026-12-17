import { commandRegistry, type CommandDefinition, type ShortcutPlatform } from "@klisson/core";
import { useEffect, useEffectEvent } from "react";

export const shortcutPlatform = (): ShortcutPlatform =>
  /^Mac/.test(navigator.platform) ? "mac" : "other";

export const shortcutText = (shortcut: string): string =>
  shortcut.replace("Control", "Ctrl").replace("Meta", "⌘");

/** Bind only while this workspace is mounted. */
export function useCommands<const Id extends string, const Label extends string>(
  definitions: Readonly<Record<Id, CommandDefinition<Label>>>,
) {
  const commands = commandRegistry(shortcutPlatform(), definitions);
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
