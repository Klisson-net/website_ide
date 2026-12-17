import { describe, expect, it, vi } from "vitest";
import { commandRegistry, ShortcutConflict, type Shortcut } from "../src/index";

const enter = {
  key: "Enter",
  ctrlKey: true,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  repeat: false,
  isComposing: false,
  defaultPrevented: false,
};

const definitions = () =>
  ({
    run: {
      labelKey: "start",
      enabled: true,
      execute: vi.fn(),
      shortcuts: { other: "Control+Enter", mac: "Meta+Enter" },
    },
    stop: {
      labelKey: "interrupt",
      enabled: false,
      execute: vi.fn(),
      shortcuts: { other: "Control+Shift+Enter", mac: "Meta+Shift+Enter" },
    },
    confirm: { labelKey: "confirm", enabled: true, execute: vi.fn() },
  }) as const;

describe("workspace commands", () => {
  it("uses the same label, availability and action for a control and its shortcut", () => {
    const commands = definitions();
    const registry = commandRegistry("other", commands);
    expect(registry.get("run")).toMatchObject({
      id: "run",
      labelKey: "start",
      enabled: true,
      shortcut: "Control+Enter",
    });
    expect(registry.get("run").invoke()).toBe(true);
    expect(registry.handleKey(enter)).toBe(true);
    expect(commands.run.execute).toHaveBeenCalledTimes(2);
    expect(registry.get("stop").invoke()).toBe(false);
    expect(registry.handleKey({ ...enter, shiftKey: true })).toBe(false);
    expect(commands.stop.execute).not.toHaveBeenCalled();
    expect(registry.get("confirm").shortcut).toBeUndefined();
    expect(registry.get("confirm").invoke()).toBe(true);
    expect(commands.confirm.execute).toHaveBeenCalledOnce();
  });

  it("resolves macOS defaults separately", () => {
    const registry = commandRegistry("mac", definitions());
    expect(registry.get("stop").shortcut).toBe("Meta+Shift+Enter");
    expect(registry.handleKey(enter)).toBe(false);
    expect(registry.handleKey({ ...enter, ctrlKey: false, metaKey: true })).toBe(true);
  });

  it.each([
    { ctrlKey: false },
    { metaKey: true },
    { altKey: true },
    { key: "Tab" },
    { isComposing: true },
    { repeat: true },
    { defaultPrevented: true },
  ])("leaves %j alone", (patch) => {
    const commands = definitions();
    expect(commandRegistry("other", commands).handleKey({ ...enter, ...patch })).toBe(false);
    expect(commands.run.execute).not.toHaveBeenCalled();
  });

  it("accepts a user binding, removes the old one and can unbind it without disabling its button", () => {
    const commands = definitions();
    const changed = commandRegistry("other", commands, { run: "Control+K" });
    expect(changed.handleKey(enter)).toBe(false);
    expect(changed.handleKey({ ...enter, key: "k" })).toBe(true);
    const removed = commandRegistry("other", commands, { run: null });
    expect(removed.handleKey(enter)).toBe(false);
    expect(removed.get("run").invoke()).toBe(true);
    expect(commandRegistry("other", commands).handleKey(enter)).toBe(true);
  });

  it("allows swapping two bindings in one change", () => {
    const registry = commandRegistry("other", definitions(), {
      run: "Control+Shift+Enter",
      stop: "Control+Enter",
    });
    expect(registry.handleKey({ ...enter, shiftKey: true })).toBe(true);
    expect(registry.handleKey(enter)).toBe(false);
  });

  it("identifies both sides of a conflict, even if one command is disabled", () => {
    const make = () => commandRegistry("mac", definitions(), { run: "Meta+Shift+Enter" });
    expect(make).toThrow(ShortcutConflict);
    expect(make).toThrow("Shortcut Meta+Shift+Enter belongs to both run and stop.");
  });

  it.each(["Enter", "Control+", "Control+Alt+K", "Control+Shift", "Meta+k", "Control+/"])(
    "rejects an invalid or unsupported chord %s",
    (shortcut) => {
      expect(() => commandRegistry("other", definitions(), { run: shortcut as Shortcut })).toThrow(
        RangeError,
      );
    },
  );
});
