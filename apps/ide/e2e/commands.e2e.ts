import { expect, test } from "@playwright/test";
import {
  editor,
  FINISHED,
  FIRST_RUN,
  LATER_RUN,
  openIde,
  output,
  READY,
  status,
  stdinBox,
} from "./ide.ts";

test("the keyboard starts, stops and reruns the current draft without moving focus", async ({
  page,
}) => {
  const { errors } = await openIde(page);
  const run = page.getByRole("button", { name: "Run", exact: true });
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  const modifier = await page.evaluate(() =>
    /^Mac/.test(navigator.platform) ? "Meta" : "Control",
  );
  await expect(run).toHaveAttribute("data-command", "klisson.run");
  await expect(stop).toHaveAttribute("data-command", "klisson.stop");
  await expect(run).toHaveAttribute("aria-keyshortcuts", modifier + "+Enter");
  await expect(stop).toHaveAttribute("aria-keyshortcuts", modifier + "+Shift+Enter");
  await expect(stop).toBeDisabled();

  const loop = "int main(void) { for (;;) {} }\n";
  await editor(page).fill(loop);
  await page.keyboard.press(modifier + "+Enter");
  await expect(status(page)).toHaveText("Running", FIRST_RUN);
  await expect(editor(page)).toBeFocused();
  await expect(run).toBeDisabled();
  await expect(stop).toBeEnabled();

  const changed = '#include <stdio.h>\nint main(void) { puts("new source"); }\n';
  await editor(page).fill(changed);
  await page.keyboard.press(modifier + "+Shift+Enter");
  await expect(status(page)).toHaveText(
    "Stopped the program before it finished. Press Run to start again.",
    LATER_RUN,
  );
  await expect(editor(page)).toBeFocused();
  await expect(editor(page)).toHaveValue(changed);

  await stdinBox(page).fill("a draft");
  await page.keyboard.press(modifier + "+Enter");
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  await expect(output(page)).toHaveText("new source");
  await expect(stdinBox(page)).toBeFocused();
  await expect(stdinBox(page)).toHaveValue("a draft");
  expect(errors).toEqual([]);
});

test("plain Enter, composition, repeat and consumed keys never start a run", async ({ page }) => {
  const { workers } = await openIde(page);
  await editor(page).fill("draft");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toHaveValue("draft\n");
  const results = await editor(page).evaluate((target) => {
    const mac = /^Mac/.test(navigator.platform);
    return [{ isComposing: true }, { repeat: true }, { altKey: true }, { consumed: true }].map(
      (patch) => {
        const event = new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Enter",
          ctrlKey: !mac,
          metaKey: mac,
          ...patch,
        });
        if ("consumed" in patch) event.preventDefault();
        return target.dispatchEvent(event);
      },
    );
  });
  expect(results).toEqual([true, true, true, false]);
  await expect(status(page)).toHaveText(READY);
  expect(workers).toHaveLength(0);
});
