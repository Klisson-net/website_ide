// Runs on the c23-compat release that package.json pins, and on altered copies of it.
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  c23Overlay,
  installedC23,
  readC23Package,
  type C23Resolve,
} from "../scripts/c23-overlay.ts";
import { readTar } from "../src/tar.ts";

const yowaspVersion = (
  JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.resolve("@yowasp/clang"))), "..", "package.json"),
      "utf8",
    ),
  ) as { version: string }
).version;
const runtime = `@yowasp/clang ${yowaspVersion}`;
/** "21.1.4" for "21.1.4-3": the LLVM release that @yowasp/clang packages. */
const llvmVersion = yowaspVersion.replace(/-\d+$/, "");
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

const installedRoot = dirname(installedC23("package.json") ?? "");
const copies: string[] = [];

/** A copy of the installed package, and a resolver that follows the copy's own exports. */
function copyOfPackage(): { root: string; resolve: C23Resolve } {
  const root = mkdtempSync(join(tmpdir(), "c23-overlay-"));
  copies.push(root);
  cpSync(installedRoot, root, { recursive: true, dereference: true });
  const resolve: C23Resolve = (name) => {
    const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      exports: Record<string, string>;
    };
    const target = exports[`./${name}`];
    return target === undefined ? undefined : join(root, target);
  };
  return { root, resolve };
}

afterEach(() => {
  for (const root of copies.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("c23-compat package", () => {
  it("is the release of the C23 compatibility module's own repository", () => {
    const c23 = readC23Package();
    expect(c23.repository).toBe("https://github.com/S-L-A-K-E-R/C23_compat");
    expect(c23.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(c23.license).toContain("MIT No Attribution");
    expect(c23.dist).toBe(join(installedRoot, "dist"));
  });

  it("gives the overlay for the bundled compiler, every file checked", () => {
    const { archive, overlay, clang } = c23Overlay(readC23Package(), runtime);
    expect(clang.startsWith(`clang version ${llvmVersion} `)).toBe(true);
    expect(overlay).toMatchObject({
      name: "c23-compat",
      file: "c23-compat.tar",
      standards: ["c23", "c2y"],
      compileFlags: ["-isystem", "c23-compat/include"],
      linkInputs: ["c23-compat/lib/libc23compat.a"],
    });
    const files = readTar(archive).filter((entry) => entry.type === "file");
    expect(files.map((entry) => entry.path).sort()).toEqual(Object.keys(overlay.files).sort());
    for (const entry of files) expect(sha256(entry.data)).toBe(overlay.files[entry.path]);
    expect(overlay.files).toHaveProperty(["c23-compat/include/stdbit.h"]);
  });
});

describe("c23-compat package, refused", () => {
  it("when it is not installed", () => {
    expect(() => readC23Package(() => undefined)).toThrow(
      "c23-compat/package.json is missing: run `pnpm install --frozen-lockfile`.",
    );
  });

  it("when it names no GitHub repository", () => {
    const { root, resolve } = copyOfPackage();
    const file = join(root, "package.json");
    const pkg = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...pkg, repository: "somewhere else" }));
    expect(() => readC23Package(resolve)).toThrow("names no GitHub repository");
  });

  it("when its manifest has another format version", () => {
    const { root, resolve } = copyOfPackage();
    const file = join(root, "dist", "manifest.json");
    const manifest = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...manifest, formatVersion: 1 }));
    expect(() => c23Overlay(readC23Package(resolve), runtime)).toThrow(
      "has a manifest in format klisson-c23-compat 1, which the bundle does not read",
    );
  });

  it("when it was built for another compiler", () => {
    expect(() => c23Overlay(readC23Package(), "@yowasp/clang 22.1.0-1")).toThrow(
      `was built for ${runtime}, not @yowasp/clang 22.1.0-1`,
    );
  });

  it("when an overlay file changed, is missing or was added", () => {
    const changed = copyOfPackage();
    writeFileSync(join(changed.root, "dist/c23-compat/include/stdbit.h"), "/* changed */\n");
    expect(() => c23Overlay(readC23Package(changed.resolve), runtime)).toThrow(
      "c23-compat/include/stdbit.h does not match the overlay's manifest",
    );

    const missing = copyOfPackage();
    unlinkSync(join(missing.root, "dist/c23-compat/lib/libc23compat.a"));
    expect(() => c23Overlay(readC23Package(missing.resolve), runtime)).toThrow(
      "is missing c23-compat/lib/libc23compat.a",
    );

    const added = copyOfPackage();
    writeFileSync(join(added.root, "dist/c23-compat/include/extra.h"), "/* extra */\n");
    expect(() => c23Overlay(readC23Package(added.resolve), runtime)).toThrow(
      "c23-compat/include/extra.h does not match the overlay's manifest",
    );
  });
});
