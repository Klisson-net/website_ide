// The imports a program may have (WEB-09): which are granted, which refused,
// and why.
import { WASI } from "@bjorn3/browser_wasi_shim";
import { beforeAll, describe, expect, it } from "vitest";
import {
  GRANTED_WASI_FUNCTIONS,
  grantedImports,
  isGranted,
  refusedImports,
  WASI_MODULE,
} from "../src/capabilities.ts";
import { bytes, loadClang, program } from "./helpers.ts";

beforeAll(loadClang, 60_000);

/** Every WASI function the shim provides, by name. */
const shimFunctions = (): string[] => Object.keys(new WASI([], [], []).wasiImport).sort();

/** An unsigned LEB128 number. */
function leb(value: number): number[] {
  const out: number[] = [];
  do {
    const byte = value & 0x7f;
    value >>>= 7;
    out.push(value === 0 ? byte : byte | 0x80);
  } while (value !== 0);
  return out;
}

/** A WebAssembly name: its length, then its bytes. */
const name = (value: string): number[] => [value.length, ...bytes(value)];

/**
 * A module with the profile's memory import, `env.memory`, and the given
 * imports, each `[module, name, kind and type bytes]`. Type 0 is `() -> ()`.
 */
function moduleImporting(...imports: [string, string, number[]][]): WebAssembly.Module {
  const entries = [[...name("env"), ...name("memory"), 0x02, 0x00, 0x01]];
  for (const [module, field, description] of imports) {
    entries.push([...name(module), ...name(field), ...description]);
  }
  const section = [...leb(entries.length), ...entries.flat()];
  return new WebAssembly.Module(
    new Uint8Array([
      ...[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00],
      ...[0x01, 0x04, 0x01, 0x60, 0x00, 0x00],
      ...[0x02, ...leb(section.length), ...section],
    ]),
  );
}

const FUNCTION = [0x00, 0x00];
const TABLE = [0x01, 0x70, 0x00, 0x01];
const GLOBAL = [0x03, 0x7f, 0x00];
const MEMORY = [0x02, 0x00, 0x01];

describe("the granted WASI functions", () => {
  it("cover every function the WASI shim has, except networking and signals", () => {
    const refused = ["proc_raise", "sock_accept", "sock_recv", "sock_send", "sock_shutdown"];

    expect([...GRANTED_WASI_FUNCTIONS.keys()].sort()).toEqual(
      shimFunctions().filter((name) => !refused.includes(name)),
    );
  });

  it("each belong to one capability", () => {
    const byCapability = new Map<string, string[]>();
    for (const [name, capability] of GRANTED_WASI_FUNCTIONS) {
      byCapability.set(capability, [...(byCapability.get(capability) ?? []), name]);
    }

    expect(Object.fromEntries(byCapability)).toMatchObject({
      arguments: ["args_get", "args_sizes_get"],
      environment: ["environ_get", "environ_sizes_get"],
      clocks: ["clock_res_get", "clock_time_get", "poll_oneoff"],
      random: ["random_get"],
      process: ["proc_exit", "sched_yield"],
    });
    expect(byCapability.get("files")).toHaveLength(31);
  });

  it("are the only functions in the import object", () => {
    const host = new WASI([], [], []).wasiImport;
    const granted = grantedImports(host);

    expect(Object.keys(granted).sort()).toEqual([...GRANTED_WASI_FUNCTIONS.keys()].sort());
    expect(granted).not.toHaveProperty("sock_accept");
    expect(granted).not.toHaveProperty("proc_raise");
    expect(granted["fd_write"]).toBe(host["fd_write"]);
  });

  it("must all be in the host: a missing one is the runner's mistake", () => {
    const host: Record<string, () => void> = { ...new WASI([], [], []).wasiImport };
    delete host["path_open"];

    expect(() => grantedImports(host)).toThrow("the WASI host has no path_open function");
  });
});

describe("isGranted", () => {
  it("grants the program's memory and the granted WASI functions, nothing else", () => {
    expect(isGranted({ module: "env", name: "memory", kind: "memory" })).toBe(true);
    expect(isGranted({ module: WASI_MODULE, name: "fd_write", kind: "function" })).toBe(true);

    expect(isGranted({ module: "env", name: "memory", kind: "function" })).toBe(false);
    expect(isGranted({ module: "env", name: "memory2", kind: "memory" })).toBe(false);
    expect(isGranted({ module: WASI_MODULE, name: "fd_write", kind: "global" })).toBe(false);
    expect(isGranted({ module: WASI_MODULE, name: "sock_send", kind: "function" })).toBe(false);
    expect(isGranted({ module: "wasi_unstable", name: "fd_write", kind: "function" })).toBe(false);
    expect(isGranted({ module: WASI_MODULE, name: "toString", kind: "function" })).toBe(false);
  });
});

describe("refusedImports", () => {
  it("refuses nothing in a module that imports only its memory and granted functions", () => {
    const module = moduleImporting(
      [WASI_MODULE, "fd_write", FUNCTION],
      [WASI_MODULE, "path_open", FUNCTION],
    );

    expect(refusedImports(module)).toEqual([]);
  });

  it("names networking, signals and threads, in the module's order", () => {
    const module = moduleImporting(
      [WASI_MODULE, "sock_send", FUNCTION],
      [WASI_MODULE, "fd_write", FUNCTION],
      [WASI_MODULE, "proc_raise", FUNCTION],
      ["wasi", "thread-spawn", FUNCTION],
      [WASI_MODULE, "sock_accept", FUNCTION],
    );

    expect(refusedImports(module)).toEqual([
      { module: WASI_MODULE, name: "sock_send", kind: "function", capability: "network" },
      { module: WASI_MODULE, name: "proc_raise", kind: "function", capability: "signals" },
      { module: "wasi", name: "thread-spawn", kind: "function", capability: "threads" },
      { module: WASI_MODULE, name: "sock_accept", kind: "function", capability: "network" },
    ]);
  });

  it("refuses tables, globals, other memories and functions of other modules as unknown", () => {
    const module = moduleImporting(
      ["env", "__indirect_function_table", TABLE],
      ["env", "__stack_pointer", GLOBAL],
      ["js", "memory", MEMORY],
      ["env", "steal", FUNCTION],
      ["wasi_unstable", "fd_write", FUNCTION],
      [WASI_MODULE, "fd_write_all", FUNCTION],
    );

    expect(
      refusedImports(module).map(({ name, kind, capability }) => [name, kind, capability]),
    ).toEqual([
      ["__indirect_function_table", "table", "unknown"],
      ["__stack_pointer", "global", "unknown"],
      ["memory", "memory", "unknown"],
      ["steal", "function", "unknown"],
      ["fd_write", "function", "unknown"],
      ["fd_write_all", "function", "unknown"],
    ]);
  });
});

describe("refusedImports on programs built with the profile", () => {
  it("refuses nothing in programs that print, read files, use the clock and sleep", async () => {
    const programs = [
      '#include <stdio.h>\nint main(void) { puts("hi"); return 0; }\n',
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "#include <time.h>",
        "#include <unistd.h>",
        "#include <dirent.h>",
        "#include <sys/stat.h>",
        "int main(void) {",
        '  FILE *file = fopen("a.txt", "w");',
        "  if (file != NULL) fclose(file);",
        '  rename("a.txt", "b.txt");',
        '  remove("b.txt");',
        '  mkdir("d", 0700);',
        '  DIR *dir = opendir(".");',
        "  if (dir != NULL) closedir(dir);",
        "  srand((unsigned)time(NULL));",
        "  sleep(0);",
        "  return rand() < 0;",
        "}",
        "",
      ].join("\n"),
    ];

    for (const source of programs) {
      const module = await WebAssembly.compile((await program(source)) as BufferSource);
      expect(refusedImports(module)).toEqual([]);
    }
  });

  it("refuses a program that uses sockets, naming the network", async () => {
    const wasm = await program(
      [
        "#include <sys/socket.h>",
        "int main(void) {",
        "  char buffer[4];",
        "  return (int)recv(0, buffer, sizeof buffer, 0) + (int)send(0, buffer, 4, 0);",
        "}",
        "",
      ].join("\n"),
    );
    const refused = refusedImports(await WebAssembly.compile(wasm as BufferSource));

    expect(refused).toEqual([
      { module: WASI_MODULE, name: "sock_recv", kind: "function", capability: "network" },
      { module: WASI_MODULE, name: "sock_send", kind: "function", capability: "network" },
    ]);
  });

  it("refuses a program that imports a function of its own choosing", async () => {
    const wasm = await program(
      [
        '__attribute__((import_module("env"), import_name("steal"))) int steal(int);',
        "int main(void) { return steal(1); }",
        "",
      ].join("\n"),
    );

    expect(refusedImports(await WebAssembly.compile(wasm as BufferSource))).toEqual([
      { module: "env", name: "steal", kind: "function", capability: "unknown" },
    ]);
  });
});
