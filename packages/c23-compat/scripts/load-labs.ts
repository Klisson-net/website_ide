/**
 * Reads the labs in `labs/`: short, commented C23 programs, one folder each,
 * with the exact output they must print. The labs are the C23 example suite:
 * `pnpm labs` builds every one with the overlay and compares its output.
 * See labs/README.md for the layout.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PACKAGE_ROOT } from "./units.ts";

export const LABS_DIR = join(PACKAGE_ROOT, "labs");

/** The two kinds of lab, each a folder of `labs/`. */
export const LAB_KINDS = ["language", "library"] as const;
export type LabKind = (typeof LAB_KINDS)[number];

/** Contents of `labs/<kind>/<id>/lab.json`. */
export interface LabMetadata {
  /** One line for people: the feature and what the lab shows. */
  readonly title: string;
  /** IDs of the C23 language features the lab shows (see language.ts). */
  readonly language: readonly string[];
  /** IDs of the C23 library items the lab shows (see inventory.ts). */
  readonly library: readonly string[];
  /** Extra link arguments, such as -lc-printscan-long-double for `%Lf`. */
  readonly linkFlags: readonly string[];
}

export interface Lab extends LabMetadata {
  readonly id: string;
  readonly kind: LabKind;
  readonly dir: string;
  /** The program's file name, `<id>.c`. */
  readonly fileName: string;
  readonly source: string;
  /** Its exact standard output, from `expected.txt`. */
  readonly expected: string;
  /** `fail-*.c` programs that must not compile, with the diagnostic they must show. */
  readonly failTests: ReadonlyMap<string, { readonly source: string; readonly expect: string }>;
  /** Other files of the folder, which the programs may include or `#embed`. */
  readonly dataFiles: ReadonlyMap<string, Uint8Array>;
}

const LAB_ID = /^[a-z0-9][a-z0-9-]*$/;
const RESERVED_FILES = new Set(["lab.json", "expected.txt"]);

function parseMetadata(where: string, text: string): LabMetadata {
  const value = JSON.parse(text) as Partial<Record<keyof LabMetadata, unknown>>;
  const strings = (field: unknown): field is string[] =>
    Array.isArray(field) && field.every((item) => typeof item === "string" && item !== "");
  if (typeof value.title !== "string" || value.title.trim() === "") {
    throw new Error(`${where}: "title" must be a non-empty string`);
  }
  for (const field of ["language", "library", "linkFlags"] as const) {
    if (value[field] !== undefined && !strings(value[field])) {
      throw new Error(`${where}: "${field}" must be a list of non-empty strings`);
    }
  }
  const language = (value.language ?? []) as string[];
  const library = (value.library ?? []) as string[];
  if (language.length + library.length === 0) {
    throw new Error(
      `${where}: list what the lab shows in "language" (language.ts) or "library" (inventory.ts)`,
    );
  }
  for (const list of [language, library]) {
    if (new Set(list).size !== list.length)
      throw new Error(`${where}: an item is listed twice: ${list.join(", ")}`);
  }
  const known = new Set(["title", "language", "library", "linkFlags"]);
  const unknown = Object.keys(value).filter((key) => !known.has(key));
  if (unknown.length > 0) throw new Error(`${where}: unknown fields ${unknown.join(", ")}`);
  return {
    title: value.title,
    language,
    library,
    linkFlags: (value.linkFlags ?? []) as string[],
  };
}

function loadLab(kind: LabKind, id: string, dir: string): Lab {
  const where = `labs/${kind}/${id}`;
  if (!LAB_ID.test(id))
    throw new Error(`${where}: lab folders use lowercase letters, digits and hyphens`);
  const fileName = `${id}.c`;
  for (const required of ["lab.json", fileName, "expected.txt"]) {
    if (!existsSync(join(dir, required))) throw new Error(`${where}: missing ${required}`);
  }
  const metadata = parseMetadata(`${where}/lab.json`, readFileSync(join(dir, "lab.json"), "utf8"));
  const failTests = new Map<string, { source: string; expect: string }>();
  const dataFiles = new Map<string, Uint8Array>();
  for (const name of readdirSync(dir).sort()) {
    if (RESERVED_FILES.has(name) || name === fileName) continue;
    if (statSync(join(dir, name)).isDirectory())
      throw new Error(`${where}: a lab has no subfolders (${name})`);
    if (/^fail-[a-z0-9-]+\.c$/.test(name)) {
      const source = readFileSync(join(dir, name), "utf8");
      const expect = /^\/\/ expect-error: (.+)$/m.exec(source)?.[1];
      if (expect === undefined)
        throw new Error(`${where}/${name}: missing "// expect-error: …" line`);
      failTests.set(name, { source, expect });
    } else if (name.endsWith(".c")) {
      throw new Error(`${where}/${name}: a lab has one program, ${fileName}, and fail-*.c files`);
    } else {
      dataFiles.set(name, new Uint8Array(readFileSync(join(dir, name))));
    }
  }
  return {
    id,
    kind,
    dir,
    ...metadata,
    fileName,
    source: readFileSync(join(dir, fileName), "utf8"),
    expected: readFileSync(join(dir, "expected.txt"), "utf8"),
    failTests,
    dataFiles,
  };
}

/** Loads every lab in `labs/language` and `labs/library`, sorted by kind and ID. */
export function loadLabs(dir: string = LABS_DIR): Lab[] {
  const labs: Lab[] = [];
  const seen = new Map<string, LabKind>();
  for (const kind of LAB_KINDS) {
    const kindDir = join(dir, kind);
    if (!existsSync(kindDir)) continue;
    for (const id of readdirSync(kindDir).sort()) {
      const labDir = join(kindDir, id);
      // Plain files, such as a README, are not labs.
      if (!statSync(labDir).isDirectory()) continue;
      const other = seen.get(id);
      if (other !== undefined)
        throw new Error(`labs/${kind}/${id}: labs/${other}/${id} has the same ID`);
      seen.set(id, kind);
      labs.push(loadLab(kind, id, labDir));
    }
  }
  return labs;
}
