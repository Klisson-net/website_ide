/**
 * WEB-09 acceptance: the program cannot reach anything outside what the
 * runner grants it. It works in a folder of its own, where paths that try to
 * leave it fail, and a program that imports anything beyond the granted WASI
 * functions is refused before it starts.
 *
 * Also: the page lists the files the program left, shows a warning of its
 * own when the program's temporary folder is full, and the next run works
 * after a refusal.
 *
 * The tests run against the production build, with its Content Security Policy.
 */
import { DEFAULT_RUN_LIMITS } from "@klisson/browser-runtime";
import { expect, test, type Page } from "@playwright/test";
import {
  exitLine,
  FINISHED,
  FIRST_RUN,
  LATER_RUN,
  openIde,
  output,
  outputSegments,
  run,
  RUNNER_WORKER,
  status,
  text,
} from "./ide.ts";

/** Writes a file, reads it back, tries to leave its folder, then lists the folder. */
const OWN_FOLDER = `#include <dirent.h>
#include <errno.h>
#include <stdio.h>
#include <string.h>

static void try_open(const char *path) {
    FILE *file = fopen(path, "r");
    printf("%s: %s\\n", path, file != NULL ? "opened" : strerror(errno));
    if (file != NULL) fclose(file);
}

int main(void) {
    FILE *out = fopen("notes.txt", "w");
    fputs("written by the program\\n", out);
    fclose(out);

    char line[64] = "";
    FILE *in = fopen("notes.txt", "r");
    fgets(line, sizeof line, in);
    fclose(in);
    printf("read back: %s", line);

    try_open("../notes.txt");
    try_open("/../../etc/passwd");
    try_open("/etc/passwd");

    DIR *folder = opendir("/");
    for (struct dirent *entry; (entry = readdir(folder)) != NULL;) {
        printf("in /: %s\\n", entry->d_name);
    }
    closedir(folder);
    return 0;
}
`;

/** Uses a socket, which needs network access. */
const NETWORK = `#include <stdio.h>
#include <sys/socket.h>

int main(void) {
    puts("never printed");
    char buffer[8];
    return (int)recv(0, buffer, sizeof buffer, 0);
}
`;

/** Imports a function of its own choosing from JavaScript. */
const FOREIGN_FUNCTION = `__attribute__((import_module("env"), import_name("fetch")))
int fetch(const char *url);

int main(void) {
    return fetch("https://example.org/");
}
`;

/** Writes 1 MiB at a time until a write falls short, and says why. */
const FILL_THE_FOLDER = `#include <errno.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    static char block[1 << 20];
    FILE *out = fopen("big.bin", "wb");
    size_t total = 0;
    for (;;) {
        size_t written = fwrite(block, 1, sizeof block, out);
        total += written;
        if (written < sizeof block) break;
    }
    printf("wrote %zu bytes, then: %s\\n", total, strerror(errno));
    fclose(out);
    return 0;
}
`;

/** Creates empty files until one cannot be created, and says why. */
const MANY_FILES = `#include <errno.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    char name[32];
    int made = 0;
    for (;;) {
        snprintf(name, sizeof name, "f%d", made);
        FILE *file = fopen(name, "w");
        if (file == NULL) break;
        fclose(file);
        made++;
    }
    printf("made %d files, then: %s\\n", made, strerror(errno));
    return 0;
}
`;

const HELLO = `#include <stdio.h>

int main(void) {
    printf("Hello, world!\\n");
    return 0;
}
`;

const files = (page: Page) => page.locator("ul.files li");
const warning = (page: Page) => page.getByRole("alert");
const ADVICE = "If the program did not check for these errors, its results may be wrong.";
const OFFER =
  "You can give programs more room once, until you close or reload this page: up to 256 MiB and 40,000 files and folders.";
const FULL_AT_64_MIB =
  "The program's files reached 64 MiB, the most its temporary folder can hold. Writes past it failed with “No space left on device” (ENOSPC), so a file may be cut short.";
const REPORT = "Tell us that an exercise needs more room (GitHub, opens in a new tab)";

test("a program works in a folder of its own and cannot leave it", async ({ page }) => {
  const { errors } = await openIde(page);

  await run(page, OWN_FOLDER);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);

  expect(await outputSegments(page)).toEqual([
    {
      stream: "stdout",
      text: [
        "read back: written by the program",
        "../notes.txt: Capabilities insufficient",
        "/../../etc/passwd: Capabilities insufficient",
        "/etc/passwd: No such file or directory",
        "in /: .",
        "in /: ..",
        "in /: notes.txt",
        "",
      ].join("\n"),
    },
  ]);
  await expect(page.getByRole("heading", { name: "Files in the program's folder" })).toBeVisible();
  await expect(files(page)).toHaveText(["notes.txt (23 bytes)"]);

  // A new run starts with an empty folder again.
  await run(page, HELLO);
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  await expect(files(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a program that asks for network access is refused before it starts", async ({ page }) => {
  const { errors, workers } = await openIde(page);

  await run(page, NETWORK);
  await expect(status(page)).toHaveText(
    "The program was not started: it asks for network access, which programs running in this browser are not given (sock_recv). Remove what needs it, then press Run again.",
    FIRST_RUN,
  );
  expect(await text(output(page))).toBe("");
  await expect(exitLine(page)).toHaveCount(0);
  // The refusal came from the runner worker, which ended with the run.
  const runners = workers.filter((worker) => RUNNER_WORKER.test(worker.path));
  expect(runners).toHaveLength(1);
  await expect.poll(() => runners[0]?.closed).toBe(true);

  // Without the socket, the next run works.
  await run(page, HELLO);
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  expect(errors).toEqual([]);
});

test("a program that imports a function from JavaScript is refused before it starts", async ({
  page,
}) => {
  const { errors } = await openIde(page);

  await run(page, FOREIGN_FUNCTION);
  await expect(status(page)).toHaveText(
    "The program was not started: it asks for functions from outside the C library, which programs running in this browser are not given (env.fetch). Remove what needs it, then press Run again.",
    FIRST_RUN,
  );
  expect(await text(output(page))).toBe("");
  expect(errors).toEqual([]);
});

test("a program that fills its folder gets ENOSPC and a warning of its own", async ({ page }) => {
  const { errors } = await openIde(page);
  await expect(warning(page)).toHaveCount(0);

  await run(page, FILL_THE_FOLDER);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);

  const limit = DEFAULT_RUN_LIMITS.files;
  expect(await outputSegments(page)).toEqual([
    {
      stream: "stdout",
      text: `wrote ${String(limit)} bytes, then: No space left on device\n`,
    },
  ]);
  await expect(warning(page)).toHaveAccessibleName(
    "Warning: the program's temporary folder is full",
  );
  await expect(warning(page).locator("p")).toHaveText([FULL_AT_64_MIB, ADVICE, OFFER]);
  await expect(warning(page).getByRole("link", { name: REPORT })).toHaveAttribute(
    "href",
    "https://github.com/Klisson-net/website_ide/issues/new?title=An%20exercise%20needs%20more%20room%20in%20the%20program's%20temporary%20folder",
  );
  await expect(files(page)).toHaveText(["big.bin (67.1 MB)"]);

  // The warning belongs to that run: the next one starts without it.
  await run(page, HELLO);
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  await expect(warning(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a program that makes too many files gets ENOSPC and the warning says so", async ({
  page,
}) => {
  const { errors } = await openIde(page);

  await run(page, MANY_FILES);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);

  // The folder itself does not count: only what is in it.
  const made = DEFAULT_RUN_LIMITS.fileCount;
  expect(await text(output(page))).toBe(
    `made ${String(made)} files, then: No space left on device\n`,
  );
  await expect(warning(page)).toHaveAccessibleName(
    "Warning: the program's temporary folder is full",
  );
  await expect(warning(page).locator("p")).toHaveText([
    "The program's folder reached 10,000 files and folders, the most it can hold. Creating more failed with “No space left on device” (ENOSPC), so a file may be missing.",
    ADVICE,
    OFFER,
  ]);
  // The page lists the first 100 and counts the rest.
  await expect(files(page)).toHaveCount(100);
  await expect(files(page).first()).toHaveText("f0 (0 bytes)");
  await expect(page.getByText("and 9,900 more, not listed")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the folder's room can be raised once, after confirming, until the page is reloaded", async ({
  page,
}) => {
  const { errors } = await openIde(page);
  const offer = warning(page).getByRole("button", { name: "Give programs more room…" });
  const confirm = warning(page).getByRole("button", { name: "Give more room" });
  const cancel = warning(page).getByRole("button", { name: "Cancel" });
  const wrote = (bytes: number) => [
    { stream: "stdout", text: `wrote ${String(bytes)} bytes, then: No space left on device\n` },
  ];

  await run(page, FILL_THE_FOLDER);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);
  expect(await outputSegments(page)).toEqual(wrote(64 * 1024 * 1024));

  // The offer asks before it changes anything; Cancel changes nothing.
  await expect(offer).toHaveAttribute("data-command", "klisson.folder.offer");
  await offer.click();
  await expect(confirm).toHaveAttribute("data-command", "klisson.folder.confirm");
  await expect(cancel).toHaveAttribute("data-command", "klisson.folder.cancel");
  await expect(warning(page).locator("p").last()).toHaveText(
    "Give every program you run up to 256 MiB and 40,000 files and folders until you close or reload this page? This can be done only once, and uses more of this device's memory.",
  );
  await expect(confirm).toBeFocused();
  await cancel.click();
  await expect(offer).toBeFocused();

  // Confirmed: the warning says so, and the next runs get the raised limits.
  await offer.click();
  await confirm.click();
  const done = warning(page).locator("p").last();
  await expect(done).toHaveText(
    "Done: until you close or reload this page, programs get up to 256 MiB and 40,000 files and folders. Press Run to run the program again.",
  );
  await expect(done).toBeFocused();
  await expect(warning(page).getByRole("button")).toHaveCount(0);

  await run(page);
  await expect(status(page)).toHaveText(FINISHED, LATER_RUN);
  expect(await outputSegments(page)).toEqual(wrote(256 * 1024 * 1024));
  await expect(files(page)).toHaveText(["big.bin (268.4 MB)"]);
  // Only once: at the raised limits, nothing more is offered.
  await expect(warning(page).locator("p")).toHaveText([
    "The program's files reached 256 MiB, the most its temporary folder can hold. Writes past it failed with “No space left on device” (ENOSPC), so a file may be cut short.",
    ADVICE,
    "The room was already raised once for this page, and it cannot be raised again.",
  ]);
  await expect(warning(page).getByRole("button")).toHaveCount(0);
  await expect(warning(page).getByRole("link", { name: REPORT })).toBeVisible();
  expect(errors).toEqual([]);

  // The choice is not stored: after a reload, runs get the default limits again.
  await page.reload();
  await run(page, FILL_THE_FOLDER);
  await expect(status(page)).toHaveText(FINISHED, FIRST_RUN);
  expect(await outputSegments(page)).toEqual(wrote(64 * 1024 * 1024));
  await expect(offer).toBeVisible();
});
