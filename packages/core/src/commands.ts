/** The primary modifier on macOS and on Windows, Linux and ChromeOS. */
export type ShortcutPlatform = "mac" | "other";

/** One chord, using logical keys as in aria-keyshortcuts. */
export type Shortcut = `${"Control" | "Meta"}+${"" | "Shift+"}${string}`;

export interface CommandDefinition<Label extends string> {
  readonly labelKey: Label;
  readonly enabled: boolean;
  readonly shortcuts?: Readonly<Record<ShortcutPlatform, Shortcut>>;
  readonly execute: () => void;
}

/** A control gets the same availability and handler as the keyboard. */
export interface CommandBinding<Label extends string> {
  readonly id: string;
  readonly labelKey: Label;
  readonly enabled: boolean;
  readonly shortcut: Shortcut | undefined;
  readonly invoke: () => boolean;
}

export class ShortcutConflict extends Error {
  override name = "ShortcutConflict";
  readonly shortcut: Shortcut;
  readonly first: string;
  readonly second: string;
  constructor(shortcut: Shortcut, first: string, second: string) {
    super(`Shortcut ${shortcut} belongs to both ${first} and ${second}.`);
    this.shortcut = shortcut;
    this.first = first;
    this.second = second;
  }
}

/** Structural subset of a key event. The core has no DOM dependency. */
interface KeyPress {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
  readonly defaultPrevented: boolean;
}

/**
 * One registry per workspace state. Overrides replace defaults as a set, so
 * swapping shortcuts is possible. Null unbinds a command. Reject a conflict
 * even if one command is temporarily unavailable.
 */
export function commandRegistry<const Id extends string, const Label extends string>(
  platform: ShortcutPlatform,
  commands: Readonly<Record<Id, CommandDefinition<Label>>>,
  overrides: Partial<Record<NoInfer<Id>, Shortcut | null>> = {},
) {
  const keys = new Map<Shortcut, Id>();
  const bindings = new Map<Id, CommandBinding<Label>>();
  for (const id of Object.keys(commands) as Id[]) {
    const command = commands[id];
    const override = Object.hasOwn(overrides, id) ? overrides[id] : undefined;
    const choice = override === undefined ? command.shortcuts?.[platform] : override;
    const shortcut = choice ?? undefined;
    if (shortcut !== undefined) {
      // Limit the first bindings to Enter, function keys, letters and digits.
      // No unmodified typing keys, AltGr combinations or modifier-only chords.
      if (!/^(Control|Meta)\+(Shift\+)?(Enter|F([1-9]|1[0-2])|[A-Z0-9])$/.test(shortcut)) {
        throw new RangeError(`Invalid shortcut for ${id}: ${shortcut}`);
      }
      const previous = keys.get(shortcut);
      if (previous !== undefined) throw new ShortcutConflict(shortcut, previous, id);
      keys.set(shortcut, id);
    }
    bindings.set(id, {
      id,
      labelKey: command.labelKey,
      enabled: command.enabled,
      shortcut,
      invoke: () => {
        if (!command.enabled) return false;
        command.execute();
        return true;
      },
    });
  }

  return {
    get(id: Id): CommandBinding<Label> {
      const binding = bindings.get(id);
      if (!binding) throw new RangeError(`Unknown command: ${id}`);
      return binding;
    },
    /** True only when a command ran. Only then should the host consume the key. */
    handleKey(event: KeyPress): boolean {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey === event.metaKey
      ) {
        return false;
      }
      const key = /^[a-z]$/.test(event.key) ? event.key.toUpperCase() : event.key;
      const id = keys.get(
        `${event.metaKey ? "Meta" : "Control"}+${event.shiftKey ? "Shift+" : ""}${key}`,
      );
      return id !== undefined && bindings.get(id)?.invoke() === true;
    },
  };
}
