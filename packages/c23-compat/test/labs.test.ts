// Fast checks of the labs that need no compiler: layout, licence, comments
// and references. `pnpm labs` builds and runs them.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { INVENTORY } from "../inventory.ts";
import { LANGUAGE_FEATURES } from "../language.ts";
import { coverageMarkdown, labCoverage } from "../scripts/coverage.ts";
import { LABS_DIR, loadLabs, type Lab } from "../scripts/load-labs.ts";
import { markdownText } from "../scripts/markdown.ts";
import { loadUnits } from "../scripts/units.ts";

const labs = loadLabs();
const units = loadUnits();
const sources = (lab: Lab): string[] => [
  lab.source,
  ...[...lab.failTests.values()].map((test) => test.source),
];
/** The comment that opens a program, without its delimiters. */
const headerComment = (source: string): string => /^\s*\/\*([\s\S]*?)\*\//.exec(source)?.[1] ?? "";

describe("labs", () => {
  it("exist for both kinds", () => {
    expect(labs.some((lab) => lab.kind === "language")).toBe(true);
    expect(labs.some((lab) => lab.kind === "library")).toBe(true);
  });

  it("are MIT-0, so that anyone may copy them", () => {
    expect(readFileSync(join(LABS_DIR, "LICENSE"), "utf8")).toMatch(/^MIT No Attribution\n/);
    for (const lab of labs) {
      for (const source of sources(lab)) {
        expect(source, lab.id).toContain("SPDX-License-Identifier: MIT-0");
      }
    }
  });

  it("open with a comment that names the C23 clause and says when to use the feature", () => {
    for (const lab of labs) {
      const comment = headerComment(lab.source);
      expect(comment, lab.id).toMatch(/\(C23 [0-9]/);
      expect(comment, lab.id).toMatch(/When to use (it|them):/);
    }
  });

  it("silence at most one warning, with a comment saying why", () => {
    // labs/README.md: only a warning the pinned Clang wrongly gives on valid C23.
    for (const lab of labs) {
      for (const source of sources(lab)) {
        const lines = source.split("\n");
        const silenced = lines.flatMap((line, index) =>
          /^\s*#\s*pragma\s+(GCC|clang)\s+diagnostic\s+ignored\b/.test(line) ? [index] : [],
        );
        expect(silenced.length, lab.id).toBeLessThanOrEqual(1);
        for (const index of silenced) {
          expect(lines[index - 1] ?? "", `${lab.id}: comment before the pragma`).toMatch(
            /\*\/\s*$|^\s*\/\//,
          );
        }
      }
    }
  });

  it("expect some output, ending with a newline", () => {
    for (const lab of labs) {
      expect(lab.expected, lab.id).toMatch(/\S[\s\S]*\n$/);
    }
  });

  it("cover every C23 feature and item that the toolchain or a unit provides, and claim nothing else", () => {
    expect(labCoverage(labs, units).problems).toEqual([]);
  });

  it("are listed in labs/COVERAGE.md as `pnpm labs --markdown` prints it", () => {
    // Regenerate with `pnpm labs --markdown > labs/COVERAGE.md`.
    expect(readFileSync(join(LABS_DIR, "COVERAGE.md"), "utf8")).toBe(
      coverageMarkdown(labCoverage(labs, units)),
    );
  });
});

describe("lab coverage", () => {
  const fakeLab = (language: string[], library: string[]): Lab => ({
    id: "demo",
    kind: "library",
    dir: "demo",
    title: "Demo",
    language,
    library,
    linkFlags: [],
    fileName: "demo.c",
    source: "",
    expected: "",
    failTests: new Map(),
    dataFiles: new Map(),
  });

  it("asks for a lab for each supported feature and each provided item", () => {
    const { problems } = labCoverage([], units);
    expect(problems).toContain(
      'language.ts: no lab shows "nullptr", which the pinned Clang supports.',
    );
    expect(problems).toContain(
      'inventory.ts: no lab shows "memset_explicit", which unit memset_explicit provides.',
    );
    expect(problems).toContain(
      'inventory.ts: no lab shows "unreachable", which the pinned toolchain provides.',
    );
    const supported = LANGUAGE_FEATURES.filter((f) => f.support.status === "supported");
    const provided = labCoverage(labs, units).library.filter((entry) => entry.source !== null);
    expect(problems).toHaveLength(supported.length + provided.length);
  });

  it("refuses a lab that claims an unsupported feature, a missing item or an unknown ID", () => {
    const lab = fakeLab(["decimal-floating", "no-such-feature"], ["char8_t", "no such item"]);
    const { problems } = labCoverage([lab], units);
    expect(problems).toEqual(
      expect.arrayContaining([
        'labs/library/demo: shows "decimal-floating", which language.ts marks unsupported.',
        'labs/library/demo: language.ts has no feature "no-such-feature".',
        'labs/library/demo: shows "char8_t", which neither the pinned toolchain nor a unit provides.',
        'labs/library/demo: inventory.ts has no item "no such item".',
      ]),
    );
  });

  it("lists the features and items that no lab shows, with the reason", () => {
    const markdown = coverageMarkdown(labCoverage(labs, units));
    expect(markdown).toMatch(
      /\| none: not supported by the pinned Clang \| Clang 21 does not implement N3038/,
    );
    expect(markdown).toMatch(/\| char8\\_t \| 7\.30 \| not yet \(REL-01d\) \| none \|/);
    expect(markdown).toMatch(
      /\| totalorder \| F\.10 \| optional, not provided \| none \| Optional:/,
    );
    for (const feature of LANGUAGE_FEATURES) {
      expect(markdown, feature.id).toContain(
        `\n| ${markdownText(feature.title)} | ${feature.clause} |`,
      );
    }
    for (const item of INVENTORY) {
      expect(markdown, item.id).toContain(`\n| ${markdownText(item.id)} | ${item.clause} |`);
    }
  });
});

describe("lab folders", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });
  const makeLab = (files: Record<string, string>, id = "demo", kind = "language"): string => {
    const root = mkdtempSync(join(tmpdir(), "c23-labs-"));
    roots.push(root);
    const dir = join(root, kind, id);
    mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return root;
  };
  const complete = {
    "lab.json": '{ "title": "Demo", "language": ["demo"] }',
    "demo.c": "int main(void) { return 0; }\n",
    "expected.txt": "\n",
  };

  it("load a complete lab with its fail tests and data files", () => {
    const [lab] = loadLabs(
      makeLab({
        ...complete,
        "fail-x.c": "// expect-error: bad\n",
        "data.bin": "AB",
      }),
    );
    expect(lab?.fileName).toBe("demo.c");
    expect(lab?.failTests.get("fail-x.c")?.expect).toBe("bad");
    expect([...(lab?.dataFiles.keys() ?? [])]).toEqual(["data.bin"]);
  });

  it("refuse a missing program, a second program or a fail test without its message", () => {
    expect(() => loadLabs(makeLab({ ...complete, "demo.c": "" }, "other"))).toThrow(
      /missing other\.c/,
    );
    expect(() => loadLabs(makeLab({ ...complete, "extra.c": "" }))).toThrow(/one program/);
    expect(() => loadLabs(makeLab({ ...complete, "fail-x.c": "int x;" }))).toThrow(/expect-error/);
  });

  it("refuse lab.json without a title, without anything shown, or with unknown fields", () => {
    expect(() => loadLabs(makeLab({ ...complete, "lab.json": '{ "language": ["x"] }' }))).toThrow(
      /title/,
    );
    expect(() => loadLabs(makeLab({ ...complete, "lab.json": '{ "title": "x" }' }))).toThrow(
      /list what the lab shows/,
    );
    expect(() =>
      loadLabs(
        makeLab({ ...complete, "lab.json": '{ "title": "x", "library": ["y"], "flags": [] }' }),
      ),
    ).toThrow(/unknown fields flags/);
  });
});
