// The WASI host a program runs against (WEB-09), without a program.
import { wasi } from "@bjorn3/browser_wasi_shim";
import { describe, expect, it } from "vitest";
import { GRANTED_WASI_FUNCTIONS, WASI_MODULE } from "../src/capabilities.ts";
import { VirtualFileSystem } from "../src/file-system.ts";
import { WasiHost } from "../src/host.ts";
import { InputFd, OutputCapture } from "../src/streams.ts";

const LIMITS = { files: 100, fileCount: 10, stdout: 100, stderr: 100, stdin: 100 };

function host() {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1 });
  const capture = new OutputCapture(LIMITS);
  const files = new VirtualFileSystem([], LIMITS);
  const stdio = [
    new InputFd(new Uint8Array(0)),
    capture.fd("stdout"),
    capture.fd("stderr"),
  ] as const;
  return { memory, host: new WasiHost(["main"], stdio, files, memory) };
}

/** Writes `path` into `memory` at `at` and returns its length. */
function put(memory: WebAssembly.Memory, at: number, path: Uint8Array): number {
  new Uint8Array(memory.buffer).set(path, at);
  return path.length;
}

describe("WasiHost", () => {
  it("offers exactly the runner's memory and the granted WASI functions", () => {
    const { memory, host: wasiHost } = host();
    const imports = wasiHost.imports;

    expect(Object.keys(imports).sort()).toEqual(["env", WASI_MODULE].sort());
    expect(imports["env"]).toEqual({ memory });
    expect(Object.keys(imports[WASI_MODULE] ?? {}).sort()).toEqual(
      [...GRANTED_WASI_FUNCTIONS.keys()].sort(),
    );
  });

  it("checks every path before the shim sees it", () => {
    const { memory, host: wasiHost } = host();
    const call = (name: string, ...args: (number | bigint)[]): unknown => {
      const fn = (wasiHost.imports[WASI_MODULE] as Record<string, (...a: unknown[]) => unknown>)[
        name
      ];
      return fn?.(...args);
    };
    const valid = put(memory, 0, new TextEncoder().encode("dir"));
    const invalid = put(memory, 100, new Uint8Array([0x61, 0xff]));

    // fd 3 is the program's folder.
    expect(call("path_create_directory", 3, 0, valid)).toBe(wasi.ERRNO_SUCCESS);
    expect(call("path_create_directory", 3, 100, invalid)).toBe(wasi.ERRNO_ILSEQ);
    expect(call("path_create_directory", 3, 0, 4097)).toBe(wasi.ERRNO_NAMETOOLONG);
    expect(call("path_create_directory", 3, 65_535, 2)).toBe(wasi.ERRNO_FAULT);
    expect(call("path_create_directory", 3, -1, 2)).toBe(wasi.ERRNO_FAULT);
    // Both paths of a rename are checked.
    expect(call("path_rename", 3, 0, valid, 3, 100, invalid)).toBe(wasi.ERRNO_ILSEQ);
    // A path from a standard stream: not a folder.
    expect(call("path_rename", 1, 0, valid, 3, 0, valid)).toBe(wasi.ERRNO_NOTDIR);
    expect(call("path_rename", 9, 0, valid, 3, 0, valid)).toBe(wasi.ERRNO_BADF);
  });

  it("opens files at the lowest free number, and only from a folder", () => {
    const { memory, host: wasiHost } = host();
    const functions = wasiHost.imports[WASI_MODULE] as Record<string, (...a: unknown[]) => unknown>;
    const length = put(memory, 0, new TextEncoder().encode("f"));
    const open = (from: number): unknown =>
      functions["path_open"]?.(
        from,
        0,
        0,
        length,
        wasi.OFLAGS_CREAT,
        BigInt(wasi.RIGHTS_FD_WRITE),
        0n,
        0,
        200,
      );
    const opened = (): number => new DataView(memory.buffer).getUint32(200, true);

    expect(open(3)).toBe(wasi.ERRNO_SUCCESS);
    expect(opened()).toBe(4);
    expect(functions["fd_close"]?.(0)).toBe(wasi.ERRNO_SUCCESS);
    expect(open(3)).toBe(wasi.ERRNO_SUCCESS);
    expect(opened()).toBe(0);
    expect(open(1)).toBe(wasi.ERRNO_NOTDIR);
    expect(open(42)).toBe(wasi.ERRNO_BADF);
  });
});
