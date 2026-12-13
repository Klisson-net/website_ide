/**
 * WEB-08 acceptance: infinite loops and excessive output end by themselves,
 * through the run's time and output limits, without loss of source.
 *
 * Also: a program's memory stops growing at its memory limit in every
 * engine, a build that takes longer than its time limit ends with its
 * compiler worker, and after each limit the next run works.
 *
 * The IDE runs with the runtime's default limits (DEFAULT_RUN_LIMITS). The
 * run time test waits the real 10 seconds. The build time test does not wait
 * 60 seconds: it stops the page's clock (Playwright's clock) and moves it
 * forward itself, while clang really compiles in its worker, which the page
 * clock does not touch.
 *
 * The tests run against the production build, with its Content Security Policy.
 */
import { DEFAULT_RUN_LIMITS } from "@klisson/browser-runtime";
import { fixture } from "@klisson/browser-runtime/fixtures";
import { expect, test, type Page } from "@playwright/test";
import {
  BUNDLE_FILES,
  COMPILER_WORKER,
  diagnostics,
  editor,
  exitLine,
  FINISHED,
  FIRST_RUN,
  folder,
  LATER_RUN,
  longestPause,
  openIde,
  output,
  outputSegments,
  type PageWorker,
  run,
  RUNNER_WORKER,
  status,
  statusLog,
  stdinBox,
  text,
  watchMainThread,
} from "./ide.ts";

const HELLO = new TextDecoder().decode(fixture("c17-hello").source);

const RUN_TIME_LIMIT =
  "Stopped the program: it ran for more than 10 seconds, its time limit. Press Run to start again.";
const OUTPUT_LIMIT =
  "Stopped the program: it wrote more than 10.0 MB of output, its output limit. Press Run to start again.";
const BUILD_TIME_LIMIT =
  "Stopped compiling main.c: it took more than 60 seconds, the build time limit. Press Run to start again.";

/** Same limit as the WEB-06 and WEB-07 tests: what a person would notice as a frozen page. */
const MAX_MAIN_THREAD_PAUSE_MS = 250;

/** Reads a line of the standard input, writes to both streams, then never ends. */
const INFINITE_LOOP = `#include <stdio.h>

int main(void) {
    char line[64];
    if (fgets(line, sizeof line, stdin) != NULL) {
        printf("read: %s", line);
    }
    fputs("now looping for ever\\n", stderr);
    volatile unsigned long turns = 0;
    for (;;) {
        turns++;
    }
}
`;

/** One line on standard error, then numbered 10-byte lines on standard output for ever. */
const ENDLESS_OUTPUT = `#include <stdio.h>

int main(void) {
    fputs("writing for ever\\n", stderr);
    for (unsigned long line = 0;; line++) {
        printf("%09lu\\n", line);
    }
}
`;

/** Takes 1 MiB blocks, and uses them, until malloc says there is no more memory. */
const GREEDY = `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    size_t mebibytes = 0;
    for (char *block; (block = malloc(1024 * 1024)) != NULL; mebibytes++) {
        memset(block, 1, 1024 * 1024);
    }
    printf("malloc gave %zu MiB, then NULL\\n", mebibytes);
    return 0;
}
`;

/**
 * A 64 MiB global array. Clang writes its zeros into the object file 4 KiB
 * at a time, and the compiler's in-memory file system copies the whole file
 * on each write, so this build takes minutes: far past the build time limit.
 */
const BIG_ARRAY = `static int grid[4096][4096];

int main(void) {
    grid[1][2] = 3;
    return grid[1][2];
}
`;

const workersOf = (workers: PageWorker[], kind: RegExp): PageWorker[] =>
  workers.filter((worker) => kind.test(worker.path));

const runButton = (page: Page) => page.getByRole("button", { name: "Run" });
const cutNotices = (page: Page) => page.locator("p.cut");

/** Everything one stream showed, joined. */
const streamText = async (page: Page, stream: "stdout" | "stderr"): Promise<string> =>
  (await outputSegments(page))
    .filter((segment) => segment.stream === stream)
    .map((segment) => segment.text)
    .join("");

/**
 * Records when the status line changed, by the page's own clock, from the
 * first paint: a test's own polling would add its delays to the measure.
 */
async function watchStatusTimes(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const times: { text: string; at: number }[] = [];
    (window as unknown as { statusTimes: typeof times }).statusTimes = times;
    new MutationObserver(() => {
      const text = document.querySelector('[role="status"]')?.textContent;
      if (text != null && text !== times.at(-1)?.text) times.push({ text, at: performance.now() });
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
}

/** When the status line last showed `text`, in ms of the page's clock. */
const statusTime = async (page: Page, text: string): Promise<number> => {
  const times = await page.evaluate(
    () => (window as unknown as { statusTimes: { text: string; at: number }[] }).statusTimes,
  );
  const entry = times.findLast((time) => time.text === text);
  if (entry === undefined) throw new Error(`the status never showed "${text}"`);
  return entry.at;
};

test("an infinite loop is stopped by the run time limit, and the source, input and output stay", async ({
  page,
}, testInfo) => {
  await watchStatusTimes(page);
  const { errors, workers } = await openIde(page);
  expect(DEFAULT_RUN_LIMITS.runTime).toBe(10_000);

  await stdinBox(page).fill("kept as typed\n");
  await run(page, INFINITE_LOOP);
  await expect(status(page)).toHaveText("Running", FIRST_RUN);
  // Edits made while the program runs are kept too.
  const box = editor(page);
  await box.focus();
  await box.evaluate((element: HTMLTextAreaElement) => {
    element.setSelectionRange(element.value.length, element.value.length);
  });
  await page.keyboard.type("// typed while it ran");

  // Nobody presses Stop: the limit ends the program.
  await expect(status(page)).toHaveText(RUN_TIME_LIMIT, { timeout: 30_000 });
  const ranMs = (await statusTime(page, RUN_TIME_LIMIT)) - (await statusTime(page, "Running"));
  await testInfo.attach("run time limit", {
    body: JSON.stringify({ limitMs: DEFAULT_RUN_LIMITS.runTime, ranMs: Math.round(ranMs) }),
    contentType: "application/json",
  });
  console.log(`[${testInfo.project.name}] run time limit: stopped after ${ranMs.toFixed(0)} ms`);
  // The clock starts when the page hands the program to its runner, just
  // before the page paints "Running"; it is not late by more than a moment.
  expect(ranMs).toBeGreaterThan(DEFAULT_RUN_LIMITS.runTime - 100);
  expect(ranMs).toBeLessThan(DEFAULT_RUN_LIMITS.runTime + 3_000);

  // Nothing was lost: the source with the edit, the input, and the output so far.
  await expect(editor(page)).toHaveValue(`${INFINITE_LOOP}// typed while it ran`);
  await expect(stdinBox(page)).toHaveValue("kept as typed\n");
  expect(await outputSegments(page)).toEqual([
    { stream: "stdout", text: "read: kept as typed\n" },
    { stream: "stderr", text: "now looping for ever\n" },
  ]);
  expect(await text(diagnostics(page))).toBe("None");
  await expect(exitLine(page)).toHaveCount(0);
  await expect(runButton(page)).toHaveAttribute("aria-disabled", "false");

  // The program's worker was ended, so its memory is released; the compiler was not.
  const runners = workersOf(workers, RUNNER_WORKER);
  await expect.poll(() => runners.map((worker) => worker.closed)).toEqual([true]);
  expect(workersOf(workers, COMPILER_WORKER).map((worker) => worker.closed)).toEqual([false]);

  // The next run works at once, with the same compiler.
  await run(page, HELLO);
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  expect(await text(output(page))).toBe("Hello, world!\n");
  expect(workersOf(workers, COMPILER_WORKER)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("endless output is stopped by the output limit, the page says what was kept, and stays usable", async ({
  page,
}, testInfo) => {
  await watchMainThread(page);
  const { errors, workers } = await openIde(page);
  expect(DEFAULT_RUN_LIMITS.output).toBe(10_000_000);
  // Load the compiler first, so the measurement covers only the output.
  await run(page);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);

  await longestPause(page);
  const started = Date.now();
  await run(page, ENDLESS_OUTPUT);
  await expect(status(page)).toHaveText(OUTPUT_LIMIT, { timeout: 60_000 });
  const pause = await longestPause(page);
  const summary = { runMs: Date.now() - started, longestMainThreadPauseMs: Math.round(pause) };
  await testInfo.attach("output limit", {
    body: JSON.stringify(summary, null, 2),
    contentType: "application/json",
  });
  console.log(`[${testInfo.project.name}] output limit ${JSON.stringify(summary)}`);
  expect(pause).toBeLessThan(MAX_MAIN_THREAD_PAUSE_MS);

  // Standard error's line, and the first 1 MiB of standard output: lines 0,
  // 1, 2... cut in the middle of line 104857.
  expect(await streamText(page, "stderr")).toBe("writing for ever\n");
  const stdout = await streamText(page, "stdout");
  expect(stdout.length).toBe(DEFAULT_RUN_LIMITS.stdout);
  expect(stdout.startsWith("000000000\n000000001\n")).toBe(true);
  expect(stdout.endsWith("000104856\n000104")).toBe(true);
  // The program wrote 10,000,000 bytes in all: 17 on standard error and
  // 9,999,983 on standard output, of which 1,048,576 are kept.
  await expect(cutNotices(page)).toHaveText([
    "Standard output reached its limit: the first 1.0 MB are shown, the remaining 9.0 MB were not kept.",
  ]);
  await expect(exitLine(page)).toHaveCount(0);
  await expect(editor(page)).toHaveValue(ENDLESS_OUTPUT);
  await expect
    .poll(() => workersOf(workers, RUNNER_WORKER).map((worker) => worker.closed))
    .toEqual([true, true]);

  await run(page, HELLO);
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  expect(await text(output(page))).toBe("Hello, world!\n");
  await expect(cutNotices(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a program's memory stops growing at its memory limit, and malloc says so", async ({
  page,
}, testInfo) => {
  const { errors } = await openIde(page);
  expect(DEFAULT_RUN_LIMITS.memory).toBe(256 * 1024 * 1024);

  await run(page, GREEDY);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);
  const said = await text(output(page));
  const mebibytes = Number(/^malloc gave (\d+) MiB, then NULL\n$/.exec(said)?.[1]);
  await testInfo.attach("memory limit", {
    body: said,
    contentType: "text/plain",
  });
  console.log(`[${testInfo.project.name}] memory limit: ${said.trim()}`);
  // 256 MiB in all, less the program's stack, its data and malloc's own records.
  expect(mebibytes).toBeGreaterThanOrEqual(250);
  expect(mebibytes).toBeLessThan(256);
  await expect(editor(page)).toHaveValue(GREEDY);
  expect(errors).toEqual([]);
});

test("a build longer than its time limit ends with its compiler worker, and the next run starts a new one", async ({
  page,
}) => {
  // Playwright's clock replaces the page's timers. Paused below, it moves
  // only when the test moves it, however long the browser takes meanwhile.
  await page.clock.install();
  // Hold back the last bundle file until the test lets it through.
  const held = BUNDLE_FILES.at(-1) ?? "";
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested = 0;
  await page.route(`**${folder}${held}`, async (route) => {
    requested += 1;
    await gate;
    await route.continue();
  });
  const { errors, workers } = await openIde(page);
  await page.clock.pauseAt(Date.now() + 60_000);
  expect(DEFAULT_RUN_LIMITS.buildTime).toBe(60_000);

  await run(page, BIG_ARRAY);
  await expect.poll(() => requested, FIRST_RUN).toBe(1);
  // Loading the compiler does not count: ten minutes pass for the page while
  // a file downloads, and the build goes on.
  await expect(status(page)).toHaveText("Downloading the C compiler");
  await page.clock.fastForward("10:00");
  release();
  await expect(status(page)).toHaveText("Compiling main.c as C17", FIRST_RUN);

  // Clang works on the array in its worker. After 59 seconds of the page's
  // clock the build goes on; at 60 seconds the limit ends it.
  await page.clock.fastForward(DEFAULT_RUN_LIMITS.buildTime - 1_000);
  await page.waitForTimeout(1_000);
  await expect(status(page)).toHaveText("Compiling main.c as C17");
  expect(workersOf(workers, COMPILER_WORKER).map((worker) => worker.closed)).toEqual([false]);
  await page.clock.fastForward(1_000);
  await expect(status(page)).toHaveText(BUILD_TIME_LIMIT, { timeout: 5_000 });
  expect((await statusLog(page)).filter((entry) => entry.startsWith("Stopped"))).toEqual([
    BUILD_TIME_LIMIT,
  ]);
  // Nothing was built, so no program ran, and the source is as it was.
  await expect
    .poll(() => workersOf(workers, COMPILER_WORKER).map((worker) => worker.closed))
    .toEqual([true]);
  expect(workersOf(workers, RUNNER_WORKER)).toEqual([]);
  await expect(editor(page)).toHaveValue(BIG_ARRAY);
  expect(await text(diagnostics(page))).toBe("");
  expect(await text(output(page))).toBe("");

  // The next run starts a new compiler worker, which loads the verified
  // toolchain again, and works.
  await run(page, HELLO);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);
  expect(await text(output(page))).toBe("Hello, world!\n");
  expect(workersOf(workers, COMPILER_WORKER).map((worker) => worker.closed)).toEqual([true, false]);
  expect(errors).toEqual([]);
});
