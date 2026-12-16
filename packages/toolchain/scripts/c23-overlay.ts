/**
 * Reads the c23-compat package, a release of the C23 compatibility module
 * (https://github.com/S-L-A-K-E-R/C23_compat, REL-11). package.json names the
 * release by the address of its package file, and pnpm-lock.yaml pins that
 * file's hash. The package holds the overlay already built, `dist/c23-compat/`,
 * described by `dist/manifest.json`, and no code.
 *
 * Nothing leaves this module unchecked: the manifest's format, the compiler the
 * overlay was built for and every overlay file's SHA-256 are verified first.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { BundleOverlay } from "../src/manifest.ts";
import { writeTar } from "../src/tar.ts";

/** The manifest format that this module reads (c23-compat README, "The manifest"). */
export const C23_MANIFEST_FORMAT = "klisson-c23-compat";
export const C23_MANIFEST_FORMAT_VERSION = 0;

export interface C23Package {
  /** The folder of `manifest.json`, and of the overlay's `c23-compat/` folder. */
  readonly dist: string;
  readonly version: string;
  /** The repository that publishes the releases, as https://github.com/<owner>/<name>. */
  readonly repository: string;
  /** The package's licence text (MIT-0). */
  readonly license: string;
}

export interface C23Overlay {
  /** The overlay's files as one archive, written as src/tar.ts writes every archive. */
  readonly archive: Uint8Array;
  readonly overlay: BundleOverlay;
  /** The `clang --version` line of the compiler the overlay was built with. */
  readonly clang: string;
}

/** Finds a file of the package by its export name, or gives undefined. */
export type C23Resolve = (name: string) => string | undefined;

/** The c23-compat package that pnpm installed for this package. */
export const installedC23: C23Resolve = (name) => {
  try {
    return fileURLToPath(import.meta.resolve(`c23-compat/${name}`));
  } catch {
    return undefined;
  }
};

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

/** Reads the package through its exports: `manifest.json`, `LICENSE` and `package.json`. */
export function readC23Package(resolve: C23Resolve = installedC23): C23Package {
  const file = (name: string): string => {
    const path = resolve(name);
    if (path === undefined || !existsSync(path)) {
      throw new Error(`c23-compat/${name} is missing: run \`pnpm install --frozen-lockfile\`.`);
    }
    return path;
  };
  const pkg = JSON.parse(readFileSync(file("package.json"), "utf8")) as {
    version: string;
    repository?: { url?: string };
  };
  // "git+https://github.com/<owner>/<name>.git", as npm writes it.
  const repository = /^git\+(https:\/\/github\.com\/[\w.-]+\/[\w.-]+)\.git$/.exec(
    pkg.repository?.url ?? "",
  )?.[1];
  if (repository === undefined) {
    throw new Error("c23-compat/package.json names no GitHub repository.");
  }
  return {
    dist: dirname(file("manifest.json")),
    version: pkg.version,
    repository,
    license: readFileSync(file("LICENSE"), "utf8"),
  };
}

/** The overlay, checked against its own manifest and the compiler it was built for. */
export function c23Overlay(c23: C23Package, runtime: string): C23Overlay {
  const { dist, version } = c23;
  const manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8")) as {
    format: string;
    formatVersion: number;
    toolchain: string;
    clang: string;
    standards: string[];
    compileFlags: string[];
    linkInputs: string[];
    files: Record<string, string>;
  };
  if (
    manifest.format !== C23_MANIFEST_FORMAT ||
    manifest.formatVersion !== C23_MANIFEST_FORMAT_VERSION
  ) {
    throw new Error(
      `c23-compat ${version} has a manifest in format ${manifest.format} ` +
        `${String(manifest.formatVersion)}, which the bundle does not read.`,
    );
  }
  if (manifest.toolchain !== runtime) {
    throw new Error(
      `c23-compat ${version} was built for ${manifest.toolchain}, not ${runtime}: ` +
        "use a release built for this compiler.",
    );
  }
  const files = new Map<string, Uint8Array>();
  for (const path of walk(join(dist, "c23-compat"))) {
    const name = relative(dist, path).split("\\").join("/");
    const bytes = new Uint8Array(readFileSync(path));
    if (manifest.files[name] !== sha256(bytes)) {
      throw new Error(`c23-compat ${version}: ${name} does not match the overlay's manifest.`);
    }
    files.set(name, bytes);
  }
  const missing = Object.keys(manifest.files).filter((name) => !files.has(name));
  if (missing.length > 0) {
    throw new Error(`c23-compat ${version} is missing ${missing.join(", ")}.`);
  }
  return {
    archive: writeTar(files),
    clang: manifest.clang,
    overlay: {
      name: "c23-compat",
      file: "c23-compat.tar",
      standards: manifest.standards,
      compileFlags: manifest.compileFlags,
      linkInputs: manifest.linkInputs,
      files: manifest.files,
    },
  };
}
