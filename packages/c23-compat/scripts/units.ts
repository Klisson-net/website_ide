/**
 * Reads the units in `units/`. A unit is one folder, so adding or removing a
 * unit never requires editing a shared list. See README.md for the layout.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
export const UNITS_DIR = join(PACKAGE_ROOT, "units");

/** Contents of `units/<id>/unit.json`. */
export interface UnitMetadata {
  /** One line for people: what the unit adds. */
  readonly title: string;
  /** Clause of ISO/IEC 9899:2024 (C23) that specifies what the unit adds. */
  readonly reference: string;
  /** Inventory item IDs this unit makes available (see inventory.ts). */
  readonly provides: readonly string[];
  /**
   * Every identifier that is not reserved (7.1.3) and that the unit's headers
   * add, after brace expansion: "stdc_bit_floor{,_uc}" is stdc_bit_floor and
   * stdc_bit_floor_uc. `pnpm check` verifies that the headers add exactly these.
   * Empty for a unit whose headers add reserved names only, such as a
   * header's version macro or a change to the C library's own macros.
   */
  readonly identifiers: readonly string[];
  /**
   * C library functions whose C23 behaviour the unit supplies, such as printf
   * for "%b". Its headers redeclare each one with the assembler name
   * `__klisson_c23_<name>`, for C23 and later only, and its sources define
   * that symbol; the C library's own function stays untouched for older
   * standards and for the C library's internal calls. A unit that only
   * replaces functions may list no `identifiers`.
   */
  readonly replaces: readonly string[];
  /** Extra link arguments for this unit's own test, if any. */
  readonly testLinkFlags?: readonly string[];
  /**
   * Why the unit has no crosscheck.c: for example, the native C library used as
   * the second implementation does not have the function yet.
   */
  readonly crossCheckSkipped?: string;
  /**
   * For a unit whose functions approximate a mathematical result: the largest
   * error `pnpm accuracy` accepts for each function, in units in the last
   * place (ulps) of its result type, after brace expansion of the names. 0.5
   * means correctly rounded: every result must equal the exact result
   * rounded to nearest. The unit's accuracy.c prints the cases to check.
   */
  readonly accuracy?: Readonly<Record<string, number>>;
}

export interface Unit extends UnitMetadata {
  readonly id: string;
  readonly dir: string;
  /** New headers, from `include/`: file name to text. */
  readonly headers: ReadonlyMap<string, string>;
  /** Additions to existing headers, from `extends/`: header name to text. */
  readonly extends: ReadonlyMap<string, string>;
  /** C sources compiled into the archive, from `src/`: file name to text. */
  readonly sources: ReadonlyMap<string, string>;
  /** Private headers in `src/` that only the unit's own sources include. */
  readonly privateHeaders: ReadonlyMap<string, string>;
  /** `test.c` and its expected standard output. */
  readonly test: { readonly source: string; readonly expected: string };
  /** `fail-*.c` programs that must not compile, with the diagnostic they must show. */
  readonly failTests: ReadonlyMap<string, { readonly source: string; readonly expect: string }>;
  /** `asm-*.c` programs whose -O2 assembly must match a regular expression. */
  readonly asmTests: ReadonlyMap<string, { readonly source: string; readonly expect: RegExp }>;
  /**
   * `same-*.c` programs that must print the same output in C23 with and without
   * the overlay: they show that a unit that replaces functions, or changes the
   * C library's own macros, keeps the C library's behaviour for everything C23
   * did not change.
   */
  readonly sameTests: ReadonlyMap<string, string>;
  /**
   * `crosscheck.c`: a program that must print the same output with this unit
   * (WebAssembly) and with a native C library that has the same functions.
   */
  readonly crossCheck: string | null;
  /**
   * `accuracy.c`: a program that prints "function arguments = result" lines
   * for `pnpm accuracy` to compare with MPFR, for the functions in `accuracy`.
   */
  readonly accuracyTest: string | null;
}

const UNIT_ID = /^[a-z0-9][a-z0-9_-]*$/;
const HEADER_NAME = /^[a-z0-9_]+\.h$/;

/** Expands one "{a,b}" group per call, recursively: "x{,_y}" is "x" and "x_y". */
export function expandBraces(pattern: string): string[] {
  const match = /^([^{]*)\{([^{}]*)\}(.*)$/.exec(pattern);
  if (match === null) return [pattern];
  const [, head = "", options = "", tail = ""] = match;
  return options.split(",").flatMap((option) => expandBraces(`${head}${option}${tail}`));
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

const readDir = (dir: string): Map<string, string> => {
  const files = new Map<string, string>();
  if (!existsSync(dir)) return files;
  for (const name of readdirSync(dir).sort())
    files.set(name, readFileSync(join(dir, name), "utf8"));
  return files;
};

function parseMetadata(id: string, text: string): UnitMetadata {
  const value = JSON.parse(text) as Partial<Record<keyof UnitMetadata, unknown>>;
  const strings = (field: unknown): field is string[] =>
    Array.isArray(field) && field.every((item) => typeof item === "string");
  if (typeof value.title !== "string" || typeof value.reference !== "string") {
    throw new Error(`units/${id}/unit.json: "title" and "reference" must be strings`);
  }
  if (!strings(value.provides) || value.provides.length === 0) {
    throw new Error(`units/${id}/unit.json: "provides" must list at least one inventory item`);
  }
  if (value.replaces !== undefined && !strings(value.replaces)) {
    throw new Error(`units/${id}/unit.json: "replaces" must be a list of function names`);
  }
  const replaces = value.replaces ?? [];
  if (!strings(value.identifiers)) {
    throw new Error(
      `units/${id}/unit.json: "identifiers" must list the names the unit adds (empty if they are all reserved)`,
    );
  }
  const badReplaced = replaces.filter((name) => !/^[a-z][a-z0-9_]*$/.test(name));
  if (badReplaced.length > 0)
    throw new Error(`units/${id}/unit.json: not function names: ${badReplaced.join(", ")}`);
  if (new Set(replaces).size !== replaces.length) {
    throw new Error(`units/${id}/unit.json: "replaces" lists a function twice`);
  }
  const identifiers = value.identifiers.flatMap(expandBraces);
  const bad = identifiers.filter((name) => !IDENTIFIER.test(name));
  if (bad.length > 0) throw new Error(`units/${id}/unit.json: not identifiers: ${bad.join(", ")}`);
  if (new Set(identifiers).size !== identifiers.length) {
    throw new Error(`units/${id}/unit.json: "identifiers" lists a name twice`);
  }
  if (value.testLinkFlags !== undefined && !strings(value.testLinkFlags)) {
    throw new Error(`units/${id}/unit.json: "testLinkFlags" must be a list of strings`);
  }
  if (value.crossCheckSkipped !== undefined && typeof value.crossCheckSkipped !== "string") {
    throw new Error(`units/${id}/unit.json: "crossCheckSkipped" must be a string`);
  }
  let accuracy: Record<string, number> | undefined;
  if (value.accuracy !== undefined) {
    const bounds = value.accuracy;
    if (typeof bounds !== "object" || bounds === null || Array.isArray(bounds)) {
      throw new Error(`units/${id}/unit.json: "accuracy" must map function names to ulps`);
    }
    accuracy = {};
    for (const [pattern, bound] of Object.entries(bounds as Record<string, unknown>)) {
      if (typeof bound !== "number" || !(bound >= 0.5)) {
        throw new Error(
          `units/${id}/unit.json: accuracy "${pattern}" must be a number of ulps, at least 0.5`,
        );
      }
      for (const name of expandBraces(pattern)) {
        if (!IDENTIFIER.test(name) || name in accuracy) {
          throw new Error(`units/${id}/unit.json: accuracy lists "${name}" twice or badly`);
        }
        accuracy[name] = bound;
      }
    }
  }
  const known = new Set([
    "title",
    "reference",
    "provides",
    "identifiers",
    "replaces",
    "testLinkFlags",
    "crossCheckSkipped",
    "accuracy",
  ]);
  const unknown = Object.keys(value).filter((key) => !known.has(key));
  if (unknown.length > 0)
    throw new Error(`units/${id}/unit.json: unknown fields ${unknown.join(", ")}`);
  return {
    title: value.title,
    reference: value.reference,
    provides: value.provides,
    identifiers,
    replaces,
    ...(value.testLinkFlags === undefined ? {} : { testLinkFlags: value.testLinkFlags }),
    ...(value.crossCheckSkipped === undefined
      ? {}
      : { crossCheckSkipped: value.crossCheckSkipped }),
    ...(accuracy === undefined ? {} : { accuracy }),
  };
}

/** Loads every unit in `units/`, sorted by ID, and validates its layout. */
export function loadUnits(dir: string = UNITS_DIR): Unit[] {
  const units: Unit[] = [];
  for (const id of readdirSync(dir).sort()) {
    const unitDir = join(dir, id);
    // units/LICENSE and other plain files are not units.
    if (!statSync(unitDir).isDirectory()) continue;
    if (!UNIT_ID.test(id))
      throw new Error(`units/${id}: unit folders use lowercase letters, digits, - and _`);
    const metadata = parseMetadata(id, readFileSync(join(unitDir, "unit.json"), "utf8"));
    const headers = readDir(join(unitDir, "include"));
    const extensions = readDir(join(unitDir, "extends"));
    const sources = new Map<string, string>();
    const privateHeaders = new Map<string, string>();
    for (const [name, text] of readDir(join(unitDir, "src"))) {
      if (/^[a-z0-9_]+\.c$/.test(name)) sources.set(name, text);
      else if (HEADER_NAME.test(name)) privateHeaders.set(name, text);
      else throw new Error(`units/${id}/src: unexpected file ${name}`);
    }
    for (const name of [...headers.keys(), ...extensions.keys()]) {
      if (!HEADER_NAME.test(name)) throw new Error(`units/${id}: unexpected header name ${name}`);
    }
    const failTests = new Map<string, { source: string; expect: string }>();
    for (const name of readdirSync(unitDir)
      .filter((file) => /^fail-.*\.c$/.test(file))
      .sort()) {
      const source = readFileSync(join(unitDir, name), "utf8");
      const expect = /^\/\/ expect-error: (.+)$/m.exec(source)?.[1];
      if (expect === undefined)
        throw new Error(`units/${id}/${name}: missing "// expect-error: …" line`);
      failTests.set(name, { source, expect });
    }
    const asmTests = new Map<string, { source: string; expect: RegExp }>();
    for (const name of readdirSync(unitDir)
      .filter((file) => /^asm-.*\.c$/.test(file))
      .sort()) {
      const source = readFileSync(join(unitDir, name), "utf8");
      const expect = /^\/\/ expect-asm: (.+)$/m.exec(source)?.[1];
      if (expect === undefined)
        throw new Error(`units/${id}/${name}: missing "// expect-asm: <regular expression>" line`);
      asmTests.set(name, { source, expect: new RegExp(expect) });
    }
    const sameTests = new Map<string, string>();
    for (const name of readdirSync(unitDir)
      .filter((file) => /^same-.*\.c$/.test(file))
      .sort()) {
      sameTests.set(name, readFileSync(join(unitDir, name), "utf8"));
    }
    const crossCheckPath = join(unitDir, "crosscheck.c");
    const crossCheck = existsSync(crossCheckPath) ? readFileSync(crossCheckPath, "utf8") : null;
    const accuracyPath = join(unitDir, "accuracy.c");
    const accuracyTest = existsSync(accuracyPath) ? readFileSync(accuracyPath, "utf8") : null;
    if ((accuracyTest === null) !== (metadata.accuracy === undefined)) {
      throw new Error(
        `units/${id}: accuracy.c and the "accuracy" bounds in unit.json go together (both or neither)`,
      );
    }
    if ((crossCheck === null) === (metadata.crossCheckSkipped === undefined)) {
      throw new Error(
        `units/${id}: add crosscheck.c, or explain in unit.json "crossCheckSkipped" why there is none (not both)`,
      );
    }
    units.push({
      id,
      dir: unitDir,
      ...metadata,
      headers,
      extends: extensions,
      sources,
      privateHeaders,
      test: {
        source: readFileSync(join(unitDir, "test.c"), "utf8"),
        expected: readFileSync(join(unitDir, "test.expected.txt"), "utf8"),
      },
      failTests,
      asmTests,
      sameTests,
      crossCheck,
      accuracyTest,
    });
  }
  return units;
}
