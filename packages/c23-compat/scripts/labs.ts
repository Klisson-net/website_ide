/**
 * `pnpm labs`: builds and runs every lab in labs/ with the pinned toolchain
 * and the overlay, as a C23 program would be built in the IDE.
 *
 * 1. Each lab's program compiles with -std=c23 -pedantic-errors -Wall -Wextra
 *    -Werror without a single diagnostic, runs, exits with status 0, writes
 *    nothing to standard error, and prints exactly its expected.txt.
 * 2. Each lab's fail-*.c does not compile, and the compiler's message contains
 *    its `// expect-error:` text: what C23 rejects, or what the compiler warns
 *    about, stays checked as well.
 * 3. Each language feature that language.ts marks unsupported is still
 *    rejected, with the message it gives: a toolchain upgrade that brings the
 *    feature fails this check, so that its lab gets written.
 * 4. The labs cover C23 (coverage.ts): each language feature that the pinned
 *    Clang supports and each library item that the toolchain or a unit
 *    provides has a lab, and no lab claims a feature or an item that is not
 *    there.
 *
 * `pnpm labs <id> …` runs only the named labs, without steps 3 and 4, and
 * prints what each printed, which helps while writing one. `pnpm labs
 * --markdown` also prints the coverage list, labs/COVERAGE.md. Exits with
 * status 1 on any failure.
 */
import { LANGUAGE_FEATURES } from "../language.ts";
import { coverageMarkdown, labCoverage } from "./coverage.ts";
import { buildOverlay, type Overlay } from "./overlay.ts";
import { loadLabs, type Lab } from "./load-labs.ts";
import { LINK_FLAGS, TARGET_FLAGS, clang, runProgram, type Tree } from "./toolchain.ts";
import { loadUnits } from "./units.ts";

/** How every lab is built: strict C23, where any warning stops the build. */
export const LAB_FLAGS = ["-std=c23", "-pedantic-errors", "-Wall", "-Wextra", "-Werror"] as const;

const failures: string[] = [];
const fail = (message: string): void => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};
const started = performance.now();

/** The lab's folder as the compiler sees it: its files beside the overlay. */
function labTree(lab: Lab, overlay: Overlay, name: string, source: string): Tree {
  const tree: Tree = { ...overlay.tree };
  for (const [file, bytes] of lab.dataFiles) {
    if (file in tree)
      throw new Error(`labs/${lab.kind}/${lab.id}/${file}: name used by the overlay`);
    tree[file] = bytes;
  }
  tree[name] = source;
  return tree;
}

/** First line that differs, for a short failure message. */
function firstDifference(expected: string, actual: string): string {
  const a = expected.split("\n");
  const b = actual.split("\n");
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i])
      return `line ${String(i + 1)}:\n  expected: ${JSON.stringify(a[i] ?? null)}\n  printed:  ${JSON.stringify(b[i] ?? null)}`;
  }
  return "(no difference)";
}

const wanted = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const allLabs = loadLabs();
const unknown = wanted.filter((id) => !allLabs.some((lab) => lab.id === id));
if (unknown.length > 0) {
  console.error(`No lab named ${unknown.join(", ")}.`);
  process.exit(1);
}
const markdown = process.argv.includes("--markdown");
if (markdown && wanted.length > 0) {
  console.error("--markdown lists every lab: run it without lab names.");
  process.exit(1);
}
const labs = wanted.length === 0 ? allLabs : allLabs.filter((lab) => wanted.includes(lab.id));
const units = loadUnits();
const coverage = labCoverage(allLabs, units);
if (wanted.length === 0) for (const problem of coverage.problems) fail(problem);
const overlay = await buildOverlay(units);

let failChecks = 0;
for (const lab of labs) {
  const where = `labs/${lab.kind}/${lab.id}`;
  const result = await clang(
    [
      ...TARGET_FLAGS,
      ...LAB_FLAGS,
      ...overlay.manifest.compileFlags,
      ...LINK_FLAGS,
      lab.fileName,
      ...overlay.manifest.linkInputs,
      ...lab.linkFlags,
      "-o",
      "lab.wasm",
    ],
    labTree(lab, overlay, lab.fileName, lab.source),
  );
  const wasm = result.files["lab.wasm"];
  if (!result.ok || !(wasm instanceof Uint8Array) || result.output.trim() !== "") {
    fail(`${where}/${lab.fileName} does not build cleanly:\n${result.output}`);
  } else {
    const run = await runProgram(wasm);
    if (wanted.length > 0) console.log(`--- ${where}\n${run.stdout}`);
    if (run.exitCode !== 0 || run.stderr !== "") {
      fail(
        `${where}/${lab.fileName}: exit ${String(run.exitCode)}${run.trap === null ? "" : ` (${run.trap})`}${run.stderr === "" ? "" : `, standard error:\n${run.stderr}`}`,
      );
    } else if (run.stdout !== lab.expected) {
      fail(
        `${where}/${lab.fileName} does not print expected.txt, ${firstDifference(lab.expected, run.stdout)}`,
      );
    }
  }
  for (const [name, test] of lab.failTests) {
    failChecks++;
    const object = await clang(
      [...TARGET_FLAGS, ...LAB_FLAGS, ...overlay.manifest.compileFlags, "-c", name, "-o", "fail.o"],
      labTree(lab, overlay, name, test.source),
    );
    if (object.ok || !object.output.includes(test.expect)) {
      fail(
        `${where}/${name} must not compile, with "${test.expect}"; the compiler said:\n${object.output || "(nothing)"}`,
      );
    }
  }
}

let unsupported = 0;
if (wanted.length === 0) {
  for (const feature of LANGUAGE_FEATURES) {
    if (feature.support.status !== "unsupported") continue;
    unsupported++;
    const { probe, expect } = feature.support;
    const object = await clang(
      [
        ...TARGET_FLAGS,
        ...LAB_FLAGS,
        ...overlay.manifest.compileFlags,
        "-c",
        "probe.c",
        "-o",
        "probe.o",
      ],
      { ...overlay.tree, "probe.c": probe },
    );
    if (object.ok) {
      fail(
        `language.ts: "${feature.id}" now compiles with the pinned toolchain. Mark it supported ` +
          "and write its lab (labs/README.md).",
      );
    } else if (!object.output.includes(expect)) {
      fail(
        `language.ts: the probe of "${feature.id}" is rejected, but not with "${expect}"; ` +
          `the compiler said:\n${object.output}`,
      );
    }
  }
}

console.error(
  `Labs: ${String(labs.length)}, built with ${LAB_FLAGS.join(" ")} and the overlay (${overlay.manifest.clang}); ` +
    `fail-*.c programs: ${String(failChecks)}; unsupported language features checked: ${String(unsupported)}. ` +
    `${((performance.now() - started) / 1000).toFixed(1)} s.`,
);
if (wanted.length === 0) {
  const shown = (list: readonly { labs: readonly Lab[] }[]): string =>
    `${String(list.filter((entry) => entry.labs.length > 0).length)} of ${String(list.length)}`;
  console.error(
    `Coverage: ${shown(coverage.language)} language features and ${shown(coverage.library)} ` +
      "library items have labs; labs/COVERAGE.md lists the others, with the reason.",
  );
}
if (markdown) process.stdout.write(coverageMarkdown(coverage));
if (failures.length > 0) {
  console.error(`\n${String(failures.length)} lab check(s) failed.`);
  process.exit(1);
}
console.error("All labs passed.");
