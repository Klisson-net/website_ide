/**
 * `pnpm check`: verifies the module against the pinned toolchain.
 *
 * 1. Every unit is well formed and provides only inventory items.
 * 2. The overlay builds, twice, to the same bytes.
 * 3. Without the overlay, every inventory probe gives its recorded `upstream`
 *    status. A change means the C library moved: the message says what to do.
 * 4. With the overlay, every item a unit provides passes, and nothing else changes.
 *    A unit defines a header's version macro (__STDC_VERSION_MATH_H__) only
 *    when every other item of that header that C23 requires is provided.
 * 5. Every unit's test.c prints test.expected.txt in each C23-or-later standard,
 *    with -Wall -Wextra -Werror -pedantic-errors, every fail-*.c is rejected,
 *    and the -O2 assembly of every asm-*.c matches its expect-asm line.
 * 6. A program that uses none of it links to the same bytes with and without the overlay.
 * 7. A C17 program is unaffected even if the overlay is applied to it.
 * 8. Each header the overlay adds or extends declares exactly the identifiers
 *    its units list, plus reserved ones, and nothing before C23 (names.ts).
 * 9. The overlay's header text uses no identifier a program may define as a macro.
 * 10. Those headers can be included in any order and more than once, with every
 *    other standard header.
 * 11. A unit that replaces C library functions (unit.json "replaces") redirects
 *    each of them in C23 and later, and never before, and the archive defines
 *    every replacement.
 * 12. Each unit's same-*.c programs, which use only what C17 had, print the
 *    same output with and without the overlay: a unit that replaces functions
 *    or changes the C library's own macros changes nothing else.
 *
 * `pnpm check --markdown` also prints the inventory as a Markdown table.
 * Exits with status 1 on any failure.
 */
import {
  INVENTORY,
  isOptional,
  isVersionMacro,
  requiredGaps,
  type InventoryItem,
  type Status,
} from "../inventory.ts";
import { checkHeaderText, checkIncludeOrder, checkNames } from "./names.ts";
import { STANDARDS, buildOverlay, type Overlay } from "./overlay.ts";
import { buildProgram, runProbe } from "./probe.ts";
import { TARGET_FLAGS, clang, runProgram } from "./toolchain.ts";
import { loadUnits, type Unit } from "./units.ts";

const failures: string[] = [];
const fail = (message: string): void => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};
const started = performance.now();

// 1. Units and inventory agree.
const units = loadUnits();
const items = new Map(INVENTORY.map((item) => [item.id, item]));
if (items.size !== INVENTORY.length) fail("inventory.ts has duplicate item IDs");
const providers = new Map<string, Unit>();
for (const unit of units) {
  for (const id of unit.provides) {
    if (!items.has(id))
      fail(`units/${unit.id}/unit.json provides "${id}", which is not in inventory.ts`);
    const other = providers.get(id);
    if (other !== undefined) fail(`"${id}" is provided by both ${other.id} and ${unit.id}`);
    providers.set(id, unit);
  }
}

// 2. The overlay builds reproducibly.
const overlay: Overlay = await buildOverlay(units);
const again = await buildOverlay(units);
if (JSON.stringify(again.manifest.files) !== JSON.stringify(overlay.manifest.files)) {
  fail("two builds of the overlay differ: the build is not reproducible");
}
console.error(
  `Overlay: ${String(overlay.files.size)} files, ${overlay.manifest.clang}, ${overlay.manifest.toolchain}`,
);

// 3 and 4. Inventory probes without and with the overlay.
interface Row {
  readonly item: InventoryItem;
  readonly upstream: Status;
  readonly overlay: Status;
  readonly unit: Unit | undefined;
}
const rows: Row[] = [];
for (const item of INVENTORY) {
  const unit = providers.get(item.id);
  const upstream = await runProbe(item, { standard: "c23" });
  if (unit !== undefined && upstream.status === "provided") {
    fail(
      `"${item.id}": the C library now provides it, so units/${unit.id} must not. Remove it from the unit ` +
        `(delete the unit if it provides nothing else) and set upstream to "provided" in inventory.ts. See README.md.`,
    );
  } else if (upstream.status !== item.upstream) {
    fail(
      `inventory.ts "${item.id}": expected upstream "${item.upstream}", found "${upstream.status}" ` +
        `(${upstream.detail}). Record the new status in inventory.ts.`,
    );
  }
  const withOverlay = await runProbe(item, { standard: "c23", overlay });
  const expected: Status = unit === undefined ? upstream.status : "provided";
  if (withOverlay.status !== expected) {
    fail(
      unit === undefined
        ? `"${item.id}": the overlay changed it from "${upstream.status}" to "${withOverlay.status}" (${withOverlay.detail})`
        : `"${item.id}": units/${unit.id} does not provide it (${withOverlay.status}: ${withOverlay.detail})`,
    );
  }
  rows.push({ item, upstream: upstream.status, overlay: withOverlay.status, unit });
}
// A header's version macro tells a program that the header has everything
// C23 requires: a unit may define it only when nothing required is missing.
const providedWithOverlay = new Set(
  rows.filter((row) => row.overlay === "provided").map((row) => row.item.id),
);
for (const { item, unit } of rows) {
  if (unit === undefined || !isVersionMacro(item)) continue;
  const gaps = requiredGaps(INVENTORY, item.header, providedWithOverlay);
  if (gaps.length > 0)
    fail(
      `units/${unit.id} defines ${item.id}, but <${item.header}> still lacks ` +
        `${gaps.map((gap) => `"${gap.id}"`).join(", ")}. Define it only once the header has ` +
        `everything C23 requires (README.md).`,
    );
}

// 5. Unit tests.
const STRICT = ["-Wall", "-Wextra", "-Werror"];
for (const unit of units) {
  for (const standard of STANDARDS) {
    const build = await buildProgram(unit.test.source, {
      standard,
      overlay,
      flags: STRICT,
      linkFlags: unit.testLinkFlags ?? [],
    });
    if (build.wasm === null || build.output.trim() !== "") {
      fail(`units/${unit.id}/test.c (${standard}) does not build cleanly:\n${build.output}`);
      continue;
    }
    const run = await runProgram(build.wasm);
    if (run.exitCode !== 0 || run.stdout !== unit.test.expected) {
      fail(
        `units/${unit.id}/test.c (${standard}): exit ${String(run.exitCode)}${run.trap === null ? "" : ` (${run.trap})`}\n` +
          `--- expected\n${unit.test.expected}--- printed\n${run.stdout}${run.stderr}`,
      );
    }
  }
  for (const [name, test] of unit.failTests) {
    const build = await buildProgram(test.source, { standard: "c23", overlay, flags: STRICT });
    if (build.compiled || !build.output.includes(test.expect)) {
      fail(
        `units/${unit.id}/${name} must fail with "${test.expect}", got:\n${build.output || "(no diagnostic)"}`,
      );
    }
  }
  for (const [name, test] of unit.asmTests) {
    const result = await clang(
      [
        ...TARGET_FLAGS,
        "-std=c23",
        "-O2",
        "-S",
        ...overlay.manifest.compileFlags,
        "main.c",
        "-o",
        "main.s",
      ],
      { ...overlay.tree, "main.c": test.source },
    );
    const assembly = result.files["main.s"];
    const text = assembly instanceof Uint8Array ? Buffer.from(assembly).toString("utf8") : "";
    if (!result.ok || !test.expect.test(text)) {
      fail(
        `units/${unit.id}/${name}: the -O2 assembly does not match ${String(test.expect)}\n${result.output}`,
      );
    }
  }
}

// 6. Unused additions cost nothing.
const hello =
  '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <time.h>\nint main(void) { puts("hello"); return EXIT_SUCCESS; }\n';
const plain = await buildProgram(hello, { standard: "c23", flags: STRICT });
const overlaid = await buildProgram(hello, { standard: "c23", overlay, flags: STRICT });
if (
  plain.wasm === null ||
  overlaid.wasm === null ||
  Buffer.compare(plain.wasm, overlaid.wasm) !== 0
) {
  fail("a program that uses no addition must link to the same bytes with and without the overlay");
}

// 7. Older standards see nothing, even if the overlay were applied by mistake:
// a C17 program may use the new names for its own functions.
const older =
  "#include <stdint.h>\n#include <stdlib.h>\n#include <string.h>\n#include <time.h>\n" +
  "static int memalignment(int x) { return x; }\nstatic int timespec_getres(int x) { return x; }\n" +
  "int main(void) { return memalignment(0) + timespec_getres(0); }\n";
const c17 = await buildProgram(older, { standard: "c17", flags: STRICT });
const c17Overlaid = await buildProgram(older, { standard: "c17", overlay, flags: STRICT });
if (
  c17.wasm === null ||
  c17Overlaid.wasm === null ||
  Buffer.compare(c17.wasm, c17Overlaid.wasm) !== 0
) {
  fail(`the overlay must not change a C17 program:\n${c17Overlaid.output}`);
}

// 8 and 9. Names.
for (const problem of await checkNames(units, overlay, STANDARDS)) fail(problem);
for (const problem of await checkHeaderText(units, "c23")) fail(problem);

// 10. Include order.
const order = await checkIncludeOrder(units, overlay, STANDARDS);
for (const problem of order.problems) fail(problem);
console.error(
  `Include order: checked with every other standard header except ${order.skipped.join(", ")}.`,
);

// 11. Replaced functions: redirected in C23 and later only, and defined by the
// archive.
for (const unit of units.filter((candidate) => candidate.replaces.length > 0)) {
  // _GNU_SOURCE: before C23, the C library declares some of the functions a
  // unit replaces, such as exp10, only for GNU programs.
  const includes = `#define _GNU_SOURCE\n${[...unit.extends.keys()]
    .map((header) => `#include <${header}>\n`)
    .join("")}`;
  const keep = unit.replaces
    .map(
      (name, index) => `static __typeof__(&${name}) volatile keep_${String(index)} = &${name};\n`,
    )
    .join("");
  const uses = `${includes}${keep}int main(void) {${unit.replaces
    .map((_, index) => ` (void)keep_${String(index)};`)
    .join("")} return 0; }\n`;
  const assembly = async (standard: string): Promise<string | null> => {
    const result = await clang(
      [
        ...TARGET_FLAGS,
        `-std=${standard}`,
        "-S",
        ...overlay.manifest.compileFlags,
        "main.c",
        "-o",
        "main.s",
      ],
      { ...overlay.tree, "main.c": uses },
    );
    const text = result.files["main.s"];
    return result.ok && text instanceof Uint8Array ? Buffer.from(text).toString("utf8") : null;
  };
  for (const standard of STANDARDS) {
    const text = await assembly(standard);
    for (const name of unit.replaces) {
      if (
        text === null ||
        !text.includes(`__klisson_c23_${name}`) ||
        new RegExp(`\\.functype\\s+${name}\\s`).test(text)
      )
        fail(`units/${unit.id}: ${name} is not redirected to __klisson_c23_${name} in ${standard}`);
    }
  }
  const older = await assembly("c17");
  if (older === null || older.includes("__klisson_c23_"))
    fail(`units/${unit.id}: the replacements must not be used before C23`);
  const linked = await buildProgram(uses, { standard: "c23", overlay, flags: STRICT });
  if (linked.wasm === null)
    fail(`units/${unit.id}: the archive lacks a replacement:\n${linked.output}`);
}

// 12. Unchanged behaviour: what C17 already had prints the same with the overlay.
for (const unit of units) {
  for (const [name, source] of unit.sameTests) {
    const outputs: string[] = [];
    for (const withOverlay of [false, true]) {
      const build = await buildProgram(source, {
        standard: "c23",
        ...(withOverlay ? { overlay } : {}),
        flags: STRICT,
        linkFlags: unit.testLinkFlags ?? [],
      });
      const run = build.wasm === null ? null : await runProgram(build.wasm);
      if (run === null || run.exitCode !== 0) {
        fail(
          `units/${unit.id}/${name} does not build and run cleanly:\n${build.output}${run?.stderr ?? ""}`,
        );
        break;
      }
      outputs.push(run.stdout);
    }
    if (outputs.length === 2 && outputs[0] !== outputs[1])
      fail(`units/${unit.id}/${name} prints differently with the overlay`);
  }
}

// Report.
const counts = (status: Status, key: "upstream" | "overlay"): number =>
  rows.filter((row) => row[key] === status).length;
console.error(
  `Inventory: ${String(rows.length)} items. Pinned C library: ${String(counts("provided", "upstream"))} provided, ` +
    `${String(counts("hidden", "upstream"))} hidden, ${String(counts("missing", "upstream") + counts("unlinked", "upstream"))} missing. ` +
    `With the overlay: ${String(counts("provided", "overlay"))} provided.`,
);
console.error(
  `Units: ${String(units.length)}, each tested in ${STANDARDS.join(" and ")}. ${String((performance.now() - started) / 1000)} s.`,
);

if (process.argv.includes("--markdown")) {
  // Shown verbatim: escape Markdown punctuation such as the underscores in __STDC_*.
  const text = (value: string): string => value.replace(/[\\`*_<>|[\]]/g, (char) => `\\${char}`);
  const lines = [
    "# C23 library inventory",
    "",
    "Generated by `pnpm check --markdown > INVENTORY.md` in `packages/c23-compat`. Do not edit by hand.",
    "",
    `Toolchain: ${overlay.manifest.toolchain} (${overlay.manifest.clang}), target wasm32-wasip1, \`-std=c23\`.`,
    "",
    "- **Pinned C library**: the probe result without this module. **With overlay**: the result with it.",
    "- **provided**: declared in strict C23 mode and links, defined, or behaves as C23 says. **hidden**: defined, but declared only when the program defines `_GNU_SOURCE`. **missing**: absent, or behaves as before C23.",
    "- **Planned**: the backlog task expected to cover a remaining gap.",
    "",
    "| Header | Item | Pinned C library | With overlay | Unit | Planned |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map(({ item, upstream, overlay: status, unit }) => {
      const planned = item.plan ?? (isOptional(item) ? "optional" : "");
      const unitCell = unit === undefined ? "" : `[${unit.id}](units/${unit.id})`;
      return `| \`<${item.header}>\` | ${text(item.id)} | ${upstream} | ${status} | ${unitCell} | ${planned} |`;
    }),
  ];
  console.log(lines.join("\n"));
}

if (failures.length > 0) {
  console.error(`\n${String(failures.length)} check(s) failed.`);
  process.exit(1);
}
console.error("All checks passed.");
