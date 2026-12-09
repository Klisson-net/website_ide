/**
 * `pnpm accuracy`: compares the results of each unit's functions with GNU
 * MPFR, an independent implementation that rounds every result correctly.
 *
 * Every unit with an accuracy.c is built for WebAssembly with the overlay
 * (pinned toolchain, run under the IDE's WASI host). The program prints one
 * line per case, "function arguments = result", in C's hexadecimal notation.
 * scripts/mpfr-reference.c, built natively against MPFR, computes the exact
 * value of each case and the error of the result in units in the last place
 * (ulps) of its type. Each function's largest error must stay within the bound
 * in the unit's unit.json "accuracy"; a bound of 0.5 ulp means correctly
 * rounded, so every result must then be the exact value rounded to nearest.
 * NaNs, infinities and signed zeros must match exactly (C23 Annex F).
 *
 * `pnpm accuracy --markdown` also prints the results as a Markdown table, and
 * `pnpm accuracy --verbose` every case that is outside its function's bound.
 * `pnpm accuracy <unit>...` checks only the units named.
 *
 * Needs a native C compiler (`clang`, or KLISSON_NATIVE_CC) and MPFR 4.2 or
 * later with its headers: `apt-get install libmpfr-dev` on Debian and Ubuntu,
 * `brew install mpfr` on macOS. MPFR is only a test tool: nothing of it is
 * built into the overlay. Exits with status 1 on any failure.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildOverlay } from "./overlay.ts";
import { buildProgram } from "./probe.ts";
import { runProgram } from "./toolchain.ts";
import { PACKAGE_ROOT, loadUnits } from "./units.ts";

const STRICT = ["-Wall", "-Wextra", "-Werror"];
const verbose = process.argv.includes("--verbose");
const nativeCompiler = process.env.KLISSON_NATIVE_CC ?? "clang";
const started = performance.now();

const failures: string[] = [];
const fail = (message: string): void => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};

/** The results of one function. */
interface Tally {
  readonly unit: string;
  readonly name: string;
  readonly bound: number;
  cases: number;
  /** Results that are not the correctly rounded value. */
  incorrect: number;
  maxError: number;
  /** The case with the largest error, as accuracy.c printed it. */
  worst: string;
}

const selected = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const units = loadUnits().filter(
  (unit) => unit.accuracyTest !== null && (selected.length === 0 || selected.includes(unit.id)),
);
for (const id of selected) {
  if (!units.some((unit) => unit.id === id)) {
    console.error(`No unit "${id}" with an accuracy.c.`);
    process.exit(1);
  }
}
if (units.length === 0) {
  console.error("No unit has an accuracy.c: nothing to check.");
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), "c23-accuracy-"));
try {
  const reference = join(work, "mpfr-reference");
  const build = spawnSync(
    nativeCompiler,
    [
      "-std=c17",
      "-O2",
      "-Wall",
      "-Wextra",
      "-Werror",
      join(PACKAGE_ROOT, "scripts", "mpfr-reference.c"),
      "-o",
      reference,
      "-lmpfr",
      "-lgmp",
    ],
    { encoding: "utf8" },
  );
  if (build.error !== undefined || build.status !== 0) {
    console.error(
      `Cannot build the MPFR reference with "${nativeCompiler}": install a C compiler and MPFR 4.2 or later ` +
        `with its headers (Debian and Ubuntu: apt-get install libmpfr-dev; macOS: brew install mpfr).\n` +
        (build.error?.message ?? build.stderr),
    );
    process.exit(1);
  }
  const version = (command: string, args: string[]): string => {
    try {
      return execFileSync(command, args, { encoding: "utf8" }).split("\n")[0]?.trim() ?? "";
    } catch {
      return "unknown";
    }
  };
  const mpfrVersion = spawnSync(
    nativeCompiler,
    ["-E", "-dM", "-include", "mpfr.h", "-x", "c", "/dev/null"],
    { encoding: "utf8" },
  ).stdout.match(/#define MPFR_VERSION_STRING "([^"]+)"/)?.[1];
  console.error(
    `Reference: MPFR ${mpfrVersion ?? "unknown"}, built with ${version(nativeCompiler, ["--version"])}`,
  );

  const overlay = await buildOverlay(loadUnits());
  const tallies: Tally[] = [];
  for (const unit of units) {
    const bounds = unit.accuracy ?? {};
    const program = await buildProgram(unit.accuracyTest ?? "", {
      standard: "c23",
      overlay,
      flags: STRICT,
      linkFlags: unit.testLinkFlags ?? [],
    });
    if (program.wasm === null || program.output.trim() !== "") {
      fail(`units/${unit.id}/accuracy.c does not build cleanly:\n${program.output}`);
      continue;
    }
    const run = await runProgram(program.wasm);
    if (run.exitCode !== 0) {
      fail(
        `units/${unit.id}/accuracy.c fails: exit ${String(run.exitCode)} ${run.trap ?? ""}\n${run.stderr}`,
      );
      continue;
    }
    const lines = run.stdout.split("\n").filter((line) => line !== "");
    const checked = spawnSync(reference, [], {
      input: `${lines.join("\n")}\n`,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    });
    if (checked.status !== 0) {
      fail(`units/${unit.id}/accuracy.c: the MPFR reference stopped:\n${checked.stderr}`);
      continue;
    }
    const verdicts = checked.stdout.split("\n").filter((line) => line !== "");
    if (verdicts.length !== lines.length) {
      fail(
        `units/${unit.id}: ${String(lines.length)} cases but ${String(verdicts.length)} verdicts`,
      );
      continue;
    }
    const byName = new Map<string, Tally>();
    for (const [name, bound] of Object.entries(bounds)) {
      const tally = { unit: unit.id, name, bound, cases: 0, incorrect: 0, maxError: 0, worst: "" };
      byName.set(name, tally);
      tallies.push(tally);
    }
    const unknown = new Set<string>();
    lines.forEach((line, index) => {
      const name = line.split(" ")[0] ?? "";
      const tally = byName.get(name);
      if (tally === undefined) {
        unknown.add(name);
        return;
      }
      const [error = "inf", correct = "0"] = (verdicts[index] ?? "").split(" ");
      const value = error === "inf" ? Infinity : Number(error);
      tally.cases++;
      if (correct !== "1") tally.incorrect++;
      if (verbose && (value > tally.bound || (tally.bound === 0.5 && correct !== "1")))
        console.error(`  ${line}  (${error} ulp)`);
      if (tally.worst === "" || value > tally.maxError) {
        tally.maxError = value;
        tally.worst = line;
      }
    });
    for (const name of unknown)
      fail(`units/${unit.id}/accuracy.c checks ${name}, which unit.json "accuracy" does not list`);
  }

  const shown = (error: number): string => (error === Infinity ? "∞" : String(error));
  /** Within its bound, and correctly rounded everywhere if the bound is 0.5. */
  const passes = (tally: Tally): boolean =>
    tally.cases > 0 &&
    tally.maxError <= tally.bound &&
    (tally.bound > 0.5 || tally.incorrect === 0);
  for (const tally of tallies) {
    if (passes(tally)) continue;
    const where = `units/${tally.unit}: ${tally.name}`;
    if (tally.cases === 0) fail(`${where} has no case in accuracy.c`);
    else if (tally.maxError <= tally.bound)
      fail(
        `${where} must be correctly rounded, but ${String(tally.incorrect)} of ${String(tally.cases)} results are not (${tally.worst})`,
      );
    else
      fail(
        `${where}: error ${shown(tally.maxError)} ulp exceeds the bound of ${String(tally.bound)} (${tally.worst})`,
      );
  }
  console.error(
    tallies
      .map(
        (tally) =>
          `${passes(tally) ? "ok" : "FAIL"} ${tally.name}: ${String(tally.cases)} cases, ` +
          `max error ${shown(tally.maxError)} ulp (bound ${String(tally.bound)}), ` +
          `${String(tally.cases - tally.incorrect)} correctly rounded`,
      )
      .join("\n"),
  );
  console.error(
    `${String(tallies.reduce((sum, tally) => sum + tally.cases, 0))} cases in ${String(units.length)} units, ` +
      `${((performance.now() - started) / 1000).toFixed(1)} s.`,
  );
  if (process.argv.includes("--markdown")) {
    console.log(
      [
        "| Function | Cases | Largest error (ulp) | Correctly rounded | Bound (ulp) |",
        "| --- | ---: | ---: | ---: | ---: |",
        ...tallies.map(
          (tally) =>
            `| \`${tally.name}\` | ${String(tally.cases)} | ${shown(tally.maxError)} | ` +
            `${(((tally.cases - tally.incorrect) / Math.max(tally.cases, 1)) * 100).toFixed(2)} % | ${String(tally.bound)} |`,
        ),
      ].join("\n"),
    );
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n${String(failures.length)} accuracy check(s) failed.`);
  process.exit(1);
}
console.error("All accuracy checks passed.");
