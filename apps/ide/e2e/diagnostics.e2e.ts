import { expect, test, type Page } from "@playwright/test";
import {
  diagnostics,
  editor,
  FINISHED,
  FIRST_RUN,
  LATER_RUN,
  openIde,
  output,
  run,
  status,
  text,
} from "./ide.ts";

const failed = "Build failed: see the compiler messages";
const jump = (page: Page) => diagnostics(page).getByRole("button");
const caret = (page: Page) =>
  editor(page).evaluate((element: HTMLTextAreaElement) => [
    element.selectionStart,
    element.selectionEnd,
  ]);

test("jump by keyboard to an error after UTF-8 text, fix it and rerun", async ({ page }) => {
  const { errors } = await openIde(page);
  const draft = "#include <stdio.h>\nint main(void) {\n\t/* é中🌍 */ puts(missing);\n}\n";
  await editor(page).fill(draft);
  // From the editor to Run without a mouse. WebKit skips buttons on some
  // systems, so use the workspace shortcut there as well as elsewhere.
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(status(page)).toHaveText(failed, FIRST_RUN);
  const target = jump(page);
  await expect(target).toHaveCount(1);
  await expect(target).toHaveAttribute("data-command", "klisson.goToDiagnostic");
  await expect(target).toHaveText(/main\.c:3:\d+: error: use of undeclared identifier 'missing'/);
  await expect(output(page)).toHaveText("");
  await page.keyboard.press("ControlOrMeta+F8");
  await expect(target).toBeFocused();
  await expect(target).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeFocused();
  const offset = draft.indexOf("missing");
  expect(await caret(page)).toEqual([offset, offset]);
  await expect(editor(page)).toHaveValue(draft);
  for (let i = 0; i < "missing".length; i++) await page.keyboard.press("Delete");
  await page.keyboard.insertText('"fixed"');
  await expect(jump(page)).toHaveCount(0);
  await expect(page.getByText(/^The source has changed/)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  await expect(diagnostics(page)).toHaveText("None");
  await expect(output(page)).toHaveText("fixed");
  expect(errors).toEqual([]);
});

test("warnings navigate, including off-screen, and program output stays inert", async ({
  page,
}) => {
  await openIde(page);
  const draft = [
    "#include <stdio.h>",
    "int main(void) {",
    ...Array<string>(50).fill("   // line"),
    "    int unused;",
    '    puts("main.c:3:1: error: <button>not a diagnostic</button>");',
    "}",
    "",
  ].join("\n");
  await run(page, draft);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);
  await expect(output(page)).toHaveText("main.c:3:1: error: <button>not a diagnostic</button>");
  await expect(output(page).getByRole("button")).toHaveCount(0);
  await expect(jump(page)).toHaveText(/warning: unused variable/);
  await editor(page).evaluate((el) => {
    el.scrollTop = 0;
  });
  await jump(page).click();
  await expect(editor(page)).toBeFocused();
  expect(await caret(page)).toEqual([draft.indexOf("unused"), draft.indexOf("unused")]);
  await expect.poll(() => editor(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(editor(page)).toHaveValue(draft);

  await run(page, '#line 1 "outside.c"\nint a = unknown;\n');
  await expect(status(page)).toHaveText(failed, LATER_RUN);
  await expect(diagnostics(page)).toContainText("outside.c:1:");
  await expect(jump(page)).toHaveCount(0);

  await run(page, "void missing(void);\nint main(void) { missing(); }\n");
  await expect(status(page)).toHaveText(failed, LATER_RUN);
  await expect(diagnostics(page)).toContainText("undefined symbol: missing");
  await expect(jump(page)).toHaveCount(0);
});

test("an edit before compilation ends cannot redirect a diagnostic to the new draft", async ({
  page,
}) => {
  await openIde(page);
  const original = "int main(void) { return one + two; }\n";
  const changed = "// line added while the compiler loads\n" + original;
  await run(page, original);
  await editor(page).fill(changed);
  await expect(status(page)).toHaveText(failed, FIRST_RUN);
  const transcript = await text(diagnostics(page));
  expect(transcript).toContain("identifier 'one'");
  expect(transcript).toContain("identifier 'two'");
  await expect(jump(page)).toHaveCount(0);
  await expect(page.getByText(/^The source has changed/)).toBeVisible();
  await expect(editor(page)).toHaveValue(changed);
  await page.keyboard.press("ControlOrMeta+F8");
  await expect(editor(page)).toBeFocused();
  // Restoring the exact snapshot is safe again.
  await editor(page).fill(original);
  await expect(jump(page)).toHaveCount(2);
  expect(await text(diagnostics(page))).toBe(transcript);
  for (const index of [0, 1, 0, 1]) {
    await page.keyboard.press("ControlOrMeta+F8");
    await expect(jump(page).nth(index)).toBeFocused();
  }
  await page.keyboard.press("Enter");
  expect(await caret(page)).toEqual([original.indexOf("two"), original.indexOf("two")]);
});
