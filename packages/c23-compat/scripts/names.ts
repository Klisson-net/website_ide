/**
 * Checks the names the overlay adds to each header (C23 7.1.2 and 7.1.3).
 *
 * A standard header declares or defines only the identifiers its subclause
 * lists, plus reserved ones. So for every header a unit adds or extends, the
 * overlay may add only:
 *
 * - the identifiers listed in unit.json "identifiers" by the units that add to
 *   that header (and they must all appear, in C23 and later);
 * - reserved identifiers: starting with two underscores, or with an underscore
 *   and a capital letter;
 * - names that arrive because the C library's own header already includes
 *   another extended header (wasi-libc's <time.h> includes <stdint.h>, so the
 *   <stdint.h> widths appear there too).
 *
 * Before C23 the overlay must add nothing at all.
 *
 * The headers' own text must also use no other identifier, for example as a
 * parameter name: a program may define a macro with that name before it
 * includes the header.
 */
import type { Overlay } from "./overlay.ts";
import { TARGET_FLAGS, clang } from "./toolchain.ts";
import type { Unit } from "./units.ts";

/** Reserved for the implementation in every context (C23 7.1.3). */
export const isReserved = (name: string): boolean => /^(__|_[A-Z])/.test(name);

const KEYWORDS = new Set(
  (
    "alignas alignof auto bool break case char const constexpr continue default do double else " +
    "enum extern false float for goto if inline int long nullptr register restrict return short " +
    "signed sizeof static static_assert struct switch thread_local true typedef typeof " +
    "typeof_unqual union unsigned void volatile while"
  ).split(" "),
);
const DIRECTIVES = new Set(
  "define undef include include_next if ifdef ifndef elif elifdef elifndef else endif error warning pragma line defined".split(
    " ",
  ),
);

interface HeaderNames {
  readonly compiled: boolean;
  readonly output: string;
  /** Macros, ordinary identifiers and tags. */
  readonly names: ReadonlySet<string>;
  /** Headers included, as `#include <...>` would name them. */
  readonly includes: ReadonlySet<string>;
}

const headerName = (path: string): string =>
  path.replace(/^.*?\/include\/(wasm32-wasip1\/)?/, "").replace(/^c23-compat\/include\//, "");

interface AstNode {
  readonly kind?: string;
  readonly name?: string;
  readonly isImplicit?: boolean;
  readonly inner?: readonly AstNode[];
}

/** Names visible after `#include <header>`, with or without the overlay. */
export async function namesAfterInclude(
  header: string,
  standard: string,
  overlay: Overlay | null,
): Promise<HeaderNames> {
  const files = { ...(overlay?.tree ?? {}), "main.c": `#include <${header}>\n` };
  const flags = [
    ...TARGET_FLAGS,
    `-std=${standard}`,
    ...(overlay === null ? [] : overlay.manifest.compileFlags),
  ];
  const macros = await clang([...flags, "-dM", "-E", "main.c"], files);
  const ast = await clang(
    [...flags, "-fsyntax-only", "-H", "-Xclang", "-ast-dump=json", "main.c"],
    files,
  );
  const names = new Set<string>();
  const includes = new Set<string>();
  if (!macros.ok || !ast.ok) return { compiled: false, output: ast.output, names, includes };
  for (const line of macros.output.split("\n")) {
    const name = /^#define (\w+)/.exec(line)?.[1];
    if (name !== undefined) names.add(name);
  }
  // -H writes one ". path" line per included file before the JSON dump.
  const jsonStart = ast.output.indexOf("{");
  for (const line of ast.output.slice(0, jsonStart).split("\n")) {
    const path = /^\.+ (.+)$/.exec(line.trim())?.[1];
    if (path !== undefined) includes.add(headerName(path));
  }
  const root = JSON.parse(ast.output.slice(jsonStart)) as AstNode;
  for (const node of root.inner ?? []) {
    if (node.isImplicit === true) continue;
    if (node.name !== undefined && node.name !== "") names.add(node.name);
    for (const child of node.inner ?? []) {
      if (child.kind === "EnumConstantDecl" && child.name !== undefined) names.add(child.name);
    }
  }
  return { compiled: true, output: "", names, includes };
}

/** Every header a unit adds (include/) or extends (extends/), with its units. */
export function headersByUnit(units: readonly Unit[]): Map<string, Unit[]> {
  const headers = new Map<string, Unit[]>();
  for (const unit of units) {
    for (const header of [...unit.headers.keys(), ...unit.extends.keys()]) {
      headers.set(header, [...(headers.get(header) ?? []), unit]);
    }
  }
  return new Map([...headers].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Runs the name checks; returns one message per problem. */
export async function checkNames(
  units: readonly Unit[],
  overlay: Overlay,
  standards: readonly string[],
): Promise<string[]> {
  const problems: string[] = [];
  const byHeader = headersByUnit(units);
  for (const [header, owners] of byHeader) {
    const isNew = owners.some((unit) => unit.headers.has(header));
    // Before C23: nothing changes, and a new header refuses to compile.
    const before = await namesAfterInclude(header, "c17", null);
    const beforeOverlaid = await namesAfterInclude(header, "c17", overlay);
    if (isNew) {
      if (beforeOverlaid.compiled) problems.push(`<${header}> must not compile before C23`);
    } else {
      const added = [...beforeOverlaid.names].filter((name) => !before.names.has(name));
      const real = added.filter((name) => !isReserved(name));
      if (real.length > 0)
        problems.push(`<${header}> in C17 gains ${real.join(", ")}: the overlay must add nothing`);
    }
    for (const standard of standards) {
      const base = await namesAfterInclude(header, standard, null);
      const overlaid = await namesAfterInclude(header, standard, overlay);
      if (!overlaid.compiled) {
        problems.push(
          `<${header}> (${standard}) does not compile with the overlay:\n${overlaid.output}`,
        );
        continue;
      }
      // Units whose names may appear: this header's, and those of headers the
      // C library's own version of this header already includes.
      const reach = [...byHeader].filter(([other]) => other === header || base.includes.has(other));
      const allowed = new Set(
        reach.flatMap(([, list]) => list.flatMap((unit) => unit.identifiers)),
      );
      const added = [...overlaid.names].filter((name) => !base.names.has(name));
      const extra = added.filter((name) => !isReserved(name) && !allowed.has(name)).sort();
      if (extra.length > 0) {
        problems.push(
          `<${header}> (${standard}) declares names C23 does not list for it: ${extra.join(", ")}`,
        );
      }
      for (const unit of owners) {
        const absent = unit.identifiers.filter((name) => !overlaid.names.has(name));
        if (absent.length > 0) {
          problems.push(
            `units/${unit.id}/unit.json lists ${absent.join(", ")}, but <${header}> (${standard}) does not declare them`,
          );
        }
      }
    }
  }
  return problems;
}

/**
 * Identifiers in C source that macros could replace: not in comments,
 * strings, header names or ## operands.
 */
export function identifiersIn(source: string): Set<string> {
  const text = source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/.*$/gm, " ")
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, " ")
    .replace(/^\s*#\s*include(?:_next)?\s*<[^>]*>/gm, " ")
    // Operands of ## are pasted before any macro expansion.
    .replace(/\w*\s*##\s*\w*/g, " ");
  const found = new Set<string>();
  for (const match of text.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) found.add(match[0]);
  return found;
}

/**
 * Checks that the overlay's header text uses only keywords, reserved names,
 * the unit's own identifiers, names the C library's header already declares
 * (such as size_t or struct tm), and the identifiers other units add to the
 * headers that the C library's header includes (such as the <math.h>
 * functions that the <tgmath.h> macros call). A program may not define a
 * macro with one of those names either, since the header that declares it
 * is then included (C23 7.1.3).
 */
export async function checkHeaderText(units: readonly Unit[], standard: string): Promise<string[]> {
  const problems: string[] = [];
  const known = new Map<string, ReadonlySet<string>>();
  for (const unit of units) {
    const texts: [string, string, string][] = [
      ...[...unit.headers].map(([name, text]): [string, string, string] => [
        `include/${name}`,
        name,
        text,
      ]),
      ...[...unit.extends].map(([name, text]): [string, string, string] => [
        `extends/${name}`,
        name,
        text,
      ]),
    ];
    for (const [path, header, text] of texts) {
      let base = known.get(header);
      if (base === undefined) {
        if (unit.headers.has(header)) {
          base = new Set<string>();
        } else {
          const library = await namesAfterInclude(header, standard, null);
          const reached = [...headersByUnit(units)]
            .filter(([other]) => other !== header && library.includes.has(other))
            .flatMap(([, list]) => list.flatMap((other) => other.identifiers));
          base = new Set([...library.names, ...reached]);
        }
        known.set(header, base);
      }
      const own = new Set(unit.identifiers);
      const stray = [...identifiersIn(text)].filter(
        (name) =>
          !KEYWORDS.has(name) &&
          !DIRECTIVES.has(name) &&
          !isReserved(name) &&
          !own.has(name) &&
          !base.has(name),
      );
      if (stray.length > 0) {
        problems.push(
          `units/${unit.id}/${path} uses ${stray.sort().join(", ")}: a program may define macros with ` +
            `these names before including the header. Use reserved names (__x) or leave parameters unnamed.`,
        );
      }
    }
  }
  return problems;
}

/** The headers of C23 clause 7. */
const STANDARD_HEADERS = (
  "assert complex ctype errno fenv float inttypes iso646 limits locale math setjmp signal " +
  "stdalign stdarg stdatomic stdbit stdbool stdckdint stddef stdint stdio stdlib stdnoreturn " +
  "string tgmath threads time uchar wchar wctype"
)
  .split(" ")
  .map((name) => `${name}.h`);

const STRICT = ["-pedantic-errors", "-Wall", "-Wextra", "-Werror", "-fsyntax-only"];

/**
 * C23 7.1.2: standard headers may be included in any order, and more than
 * once. Each header the overlay touches is included twice before all other
 * standard headers, and once after them. Headers that the C library cannot
 * compile on their own in strict mode (for example <signal.h> on WASI) are
 * left out, and returned in `skipped`.
 */
export async function checkIncludeOrder(
  units: readonly Unit[],
  overlay: Overlay,
  standards: readonly string[],
): Promise<{ problems: string[]; skipped: string[] }> {
  const problems: string[] = [];
  const compiles = async (source: string, standard: string) =>
    clang(
      [...TARGET_FLAGS, `-std=${standard}`, ...STRICT, ...overlay.manifest.compileFlags, "main.c"],
      {
        ...overlay.tree,
        // A declaration, so that headers with only macros are not an empty file.
        "main.c": `${source}int main(void);\n`,
      },
    );
  const available: string[] = [];
  const skipped: string[] = [];
  for (const header of STANDARD_HEADERS) {
    ((await compiles(`#include <${header}>\n`, "c23")).ok ? available : skipped).push(header);
  }
  const includeAll = available.map((header) => `#include <${header}>\n`).join("");
  for (const header of headersByUnit(units).keys()) {
    const twiceFirst = `#include <${header}>\n#include <${header}>\n${includeAll}`;
    const last = `${includeAll}#include <${header}>\n`;
    for (const standard of standards) {
      for (const [order, source] of [
        ["twice, before the others", twiceFirst],
        ["after the others", last],
      ] as const) {
        const result = await compiles(source, standard);
        if (!result.ok)
          problems.push(
            `<${header}> included ${order} (${standard}) does not compile:\n${result.output}`,
          );
      }
    }
  }
  return { problems, skipped };
}
