import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KLISSON_STORES } from "../src/index";

/**
 * The data inventory is only complete if no code reaches platform storage behind its back. This
 * test reads every source file of the apps and packages and finds each use of a browser storage
 * API. A file may use one only if it is listed below with the store it implements, that store is
 * in `KLISSON_STORES`, and the file names the store's platform name.
 *
 * Adding a store therefore takes three steps in one change: its inventory entry, its code, and its
 * line here.
 */
const STORE_FILES: Readonly<Record<string, string>> = {
  "packages/toolchain/src/cache.ts": "toolchain.bundles",
};

const STORAGE_APIS: readonly [string, RegExp][] = [
  ["Cache Storage", /\bcaches\s*\.\s*(?:open|delete|has|keys|match)\b/],
  ["IndexedDB", /\bindexedDB\b/],
  ["local storage", /\blocalStorage\b/],
  ["session storage", /\bsessionStorage\b/],
  ["origin private file system", /\bgetDirectory\s*\(/],
  ["file system access", /\bshow(?:Open|Save|Directory)(?:File)?Picker\s*\(/],
  ["cookies", /\bdocument\s*\.\s*cookie\b/],
];

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const SOURCE_ROOTS = ["apps", "packages"];
// Tests, fixtures and build or test output (including Playwright's, which can hold broken links to
// browser profiles) are not shipped code.
const SKIPPED = new Set([
  "node_modules",
  "dist",
  "test",
  "e2e",
  "fixtures",
  "check",
  "labs",
  "coverage",
  "playwright-report",
  "test-results",
]);
const SOURCE = /\.(?:ts|tsx|js|mjs)$/;

/** Each source file under `apps/*` and `packages/*`, outside tests, fixtures and builds. */
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    // Symbolic links are not followed: source files are never links, and a link may be broken.
    if (entry.isDirectory()) {
      return SKIPPED.has(entry.name) ? [] : sourceFiles(path);
    }
    return entry.isFile() && SOURCE.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
  });
}

/** Which storage APIs a source text uses. */
function storageApisIn(text: string): string[] {
  return STORAGE_APIS.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

/** Problems with one file's use of storage, given the inventory and the list above. */
function problemsIn(file: string, text: string): string[] {
  const apis = storageApisIn(text);
  if (apis.length === 0) {
    return [];
  }
  const storeId = STORE_FILES[file];
  if (storeId === undefined) {
    return [`${file} uses ${apis.join(", ")} but implements no registered store.`];
  }
  const store = KLISSON_STORES.get(storeId);
  if (store === undefined) {
    return [`${file} implements "${storeId}", which is not in KLISSON_STORES.`];
  }
  return text.includes(`"${store.name}"`)
    ? []
    : [`${file} does not name the platform store "${store.name}" of "${storeId}".`];
}

describe("data inventory coverage", () => {
  const files = SOURCE_ROOTS.flatMap((root) => sourceFiles(join(ROOT, root))).map((path) =>
    relative(ROOT, path).replaceAll("\\", "/"),
  );

  it("scans the sources of every app and package", () => {
    expect(files).toContain("apps/ide/src/App.tsx");
    expect(files).toContain("packages/toolchain/src/cache.ts");
    expect(files).toContain("packages/storage/src/store.ts");
  });

  it("finds no storage API used outside a registered store's own code", () => {
    const problems = files.flatMap((file) =>
      problemsIn(file, readFileSync(join(ROOT, file), "utf8")),
    );

    expect(problems).toEqual([]);
  });

  it("lists only files that exist and use storage", () => {
    for (const file of Object.keys(STORE_FILES)) {
      expect(files, file).toContain(file);
      expect(storageApisIn(readFileSync(join(ROOT, file), "utf8")), file).not.toEqual([]);
    }
  });

  it.each([
    ["local storage", 'localStorage.setItem("theme", "dark");'],
    ["IndexedDB", 'const request = indexedDB.open("klisson-drafts", 1);'],
    ["Cache Storage", 'await caches.open("klisson-media");'],
    ["origin private file system", "const root = await navigator.storage.getDirectory();"],
    ["cookies", 'document.cookie = "seen=1";'],
  ])("would catch %s in a file that is not listed", (api, line) => {
    expect(problemsIn("apps/ide/src/Planted.tsx", line)).toEqual([
      `apps/ide/src/Planted.tsx uses ${api} but implements no registered store.`,
    ]);
  });

  it("would catch a listed file that stops naming its store", () => {
    expect(problemsIn("packages/toolchain/src/cache.ts", 'caches.open("other")')).toEqual([
      'packages/toolchain/src/cache.ts does not name the platform store "klisson-toolchain" of "toolchain.bundles".',
    ]);
  });
});
