// Runs real programs, built with the npm copy of the bundle's toolchain, under
// the same WASI host as the runner worker.
import { beforeAll, describe, expect, it } from "vitest";
import { buildC17 } from "../src/build.ts";
import { DEFAULT_RUN_LIMITS, WASM_PAGE } from "../src/limits.ts";
import { readMemoryImport } from "../src/memory.ts";
import { c17BuildArguments, PROGRAM_FILE, SOURCE_FILE } from "../src/profile.ts";
import { runProgram } from "../src/run.ts";
import { NO_OUTPUT, streamLimits, type OutputChunk, type StreamCounts } from "../src/streams.ts";
import { bytes, clang, fixture, loadClang, program, streamText } from "./helpers.ts";

beforeAll(loadClang, 60_000);

describe("the hello-world fixture (WEB-05)", () => {
  it("builds and runs as expected.json says", async () => {
    const { source, expected } = fixture("c17-hello");
    const built = await buildC17(clang, source);
    if (!built.ok) throw new Error(built.diagnostics);
    const result = await runProgram(built.wasm);

    expect(expected.standard).toBe("c17");
    expect(built.diagnostics).toBe(expected.diagnostics);
    expect(result).toMatchObject({ kind: expected.outcome, exitCode: expected.exitCode });
    expect(streamText(result.output, "stdout")).toBe(expected.stdout);
    expect(streamText(result.output, "stderr")).toBe(expected.stderr);
  });
});

/**
 * `(module (type (func)) (import "<module>" "<name>" (func (type 0)))
 * (import "env" "memory" (memory 1)))`, in binary: a program with the
 * profile's imported memory that also imports one function.
 */
function importingModule(module: string, name: string): Uint8Array {
  const text = (value: string): number[] => [value.length, ...bytes(value)];
  const imports = [2, ...text(module), ...text(name), 0x00, 0x00];
  imports.push(...text("env"), ...text("memory"), 0x02, 0x00, 0x01);
  return new Uint8Array([
    ...[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00],
    ...[0x01, 0x04, 0x01, 0x60, 0x00, 0x00],
    ...[0x02, imports.length, ...imports],
  ]);
}

describe("runProgram", () => {
  it("reports the exit code from main's return value and from exit()", async () => {
    const returned = await runProgram(await program("int main(void) { return 3; }\n"));
    const exited = await runProgram(
      await program("#include <stdlib.h>\nint main(void) { exit(4); }\n"),
    );

    const nothing = { output: [], counts: NO_OUTPUT, files: [], fileLimit: null };
    expect(returned).toEqual({ kind: "exited", exitCode: 3, ...nothing });
    expect(exited).toEqual({ kind: "exited", exitCode: 4, ...nothing });
  });

  it("keeps standard output and error apart, in the order the program wrote them", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "int main(void) {",
        '  printf("a\\n");',
        '  fprintf(stderr, "b\\n");',
        '  printf("c");',
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );
    const { output } = await runProgram(wasm);

    expect(output.map((chunk) => [chunk.stream, new TextDecoder().decode(chunk.bytes)])).toEqual([
      ["stdout", "a\n"],
      ["stderr", "b\n"],
      ["stdout", "c"],
    ]);
  });

  it("returns output bytes exactly as written, UTF-8 included", async () => {
    const wasm = await program('#include <stdio.h>\nint main(void) { puts("« Bonjour »"); }\n');
    const { output } = await runProgram(wasm);

    expect(Buffer.concat(output.map((chunk) => chunk.bytes))).toEqual(
      Buffer.from(bytes("« Bonjour »\n")),
    );
  });

  it("gives the program its name, no environment and, by default, an empty standard input", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "int main(int argc, char **argv) {",
        '  printf("%d %s %d %d\\n", argc, argv[0], getenv("HOME") == NULL, getchar() == EOF);',
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );
    const result = await runProgram(wasm);

    expect(result.kind).toBe("exited");
    expect(streamText(result.output, "stdout")).toBe("1 main 1 1\n");
  });

  it("reports abort() as a runtime failure and keeps the output written before it", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "int main(void) {",
        '  printf("before\\n");',
        "  fflush(stdout);",
        "  abort();",
        "}",
        "",
      ].join("\n"),
    );
    const result = await runProgram(wasm);

    expect(result).toMatchObject({ kind: "runtime-failure", message: "RuntimeError: unreachable" });
    expect(streamText(result.output, "stdout")).toBe("before\n");
  });

  it("reports an integer division by zero as a runtime failure", async () => {
    const wasm = await program("int main(void) { volatile int zero = 0; return 1 / zero; }\n");

    await expect(runProgram(wasm)).resolves.toMatchObject({
      kind: "runtime-failure",
      message: "RuntimeError: divide by zero",
    });
  });

  it("stops a stack overflow with a trap instead of overwriting the program's data", async () => {
    const wasm = await program(
      [
        "static int depth(int n) {",
        "  volatile char frame[1024];",
        "  frame[0] = (char)n;",
        "  return depth(n + 1) + frame[0];",
        "}",
        "int main(void) { return depth(0); }",
        "",
      ].join("\n"),
    );

    await expect(runProgram(wasm)).resolves.toMatchObject({
      kind: "runtime-failure",
      message: "RuntimeError: memory access out of bounds",
    });
  });

  it("offers nothing but WASI and the memory: a module importing anything else is refused (WEB-09)", async () => {
    const refused = (module: string, name: string): unknown => ({
      kind: "refused",
      imports: [{ module, name, kind: "function", capability: "unknown" }],
      output: [],
      counts: NO_OUTPUT,
      files: [],
      fileLimit: null,
    });

    await expect(runProgram(importingModule("js", "f"))).resolves.toEqual(refused("js", "f"));
    await expect(runProgram(importingModule("env", "f"))).resolves.toEqual(refused("env", "f"));
    await expect(runProgram(importingModule("wasi_snapshot_preview1", "nope"))).resolves.toEqual(
      refused("wasi_snapshot_preview1", "nope"),
    );
  });

  it("reports bytes that are not WebAssembly as a runtime failure", async () => {
    const result = await runProgram(bytes("not wasm"));

    expect(result).toMatchObject({ kind: "runtime-failure", output: [] });
    expect(result.kind === "runtime-failure" && result.message).toMatch(/^CompileError: /);
  });
});

describe("the standard input sample (WEB-07)", () => {
  it("reads its input and writes separated streams as expected.json says", async () => {
    const { source, stdin, expected } = fixture("c17-stdin-sum");
    const built = await buildC17(clang, source);
    if (!built.ok) throw new Error(built.diagnostics);
    const result = await runProgram(built.wasm, { stdin });

    expect(stdin.length).toBeGreaterThan(0);
    expect(built.diagnostics).toBe(expected.diagnostics);
    expect(result).toMatchObject({ kind: expected.outcome, exitCode: expected.exitCode });
    expect(streamText(result.output, "stdout")).toBe(expected.stdout);
    expect(streamText(result.output, "stderr")).toBe(expected.stderr);
    const length = (text: string): number => bytes(text).length;
    expect(result.counts).toEqual({
      stdout: { written: length(expected.stdout), kept: length(expected.stdout) },
      stderr: { written: length(expected.stderr), kept: length(expected.stderr) },
    });
  });
});

describe("runProgram: standard input (WEB-07)", () => {
  const echo = [
    "#include <stdio.h>",
    "int main(void) {",
    "  int c;",
    "  long n = 0;",
    "  while ((c = getchar()) != EOF) { putchar(c); n++; }",
    '  printf("[%ld]\\n", n);',
    "  return 0;",
    "}",
    "",
  ].join("\n");

  it("gives the program its input byte for byte, then end of file", async () => {
    const input = new Uint8Array([0x61, 0x00, 0x0d, 0x0a, 0xff, 0xc3, 0xa9]);
    const result = await runProgram(await program(echo), { stdin: input });

    const out = Buffer.concat(result.output.map((chunk) => chunk.bytes));
    expect(out.subarray(0, input.length)).toEqual(Buffer.from(input));
    expect(out.subarray(input.length).toString()).toBe("[7]\n");
  });

  it("answers sequential scanf calls from the same input", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "int main(void) {",
        "  int a, b; char name[16];",
        '  printf("Name? ");',
        '  if (scanf("%15s", name) != 1) return 1;',
        '  printf("Two numbers? ");',
        '  if (scanf("%d %d", &a, &b) != 2) return 2;',
        '  printf("%s: %d\\n", name, a * b);',
        '  printf("more: %d\\n", scanf("%d", &a));',
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );
    const result = await runProgram(wasm, { stdin: bytes("Ada\n6 7\n") });

    expect(result).toMatchObject({ kind: "exited", exitCode: 0 });
    expect(streamText(result.output, "stdout")).toBe("Name? Two numbers? Ada: 42\nmore: -1\n");
  });

  it("reads input larger than libc's buffer whole", async () => {
    const input = bytes("x".repeat(200_000));
    const result = await runProgram(await program(echo), { stdin: input });

    expect(streamText(result.output, "stdout")).toBe(`${"x".repeat(200_000)}[200000]\n`);
  });

  it("lets the program only read its input: writing fails with EBADF, seeking with ESPIPE", async () => {
    const wasm = await program(
      [
        "#include <errno.h>",
        "#include <stdio.h>",
        "#include <unistd.h>",
        "int main(void) {",
        '  errno = 0; long w = (long)write(0, "x", 1); int we = errno;',
        "  errno = 0; int s = fseek(stdin, 0, SEEK_SET); int se = errno;",
        "  errno = 0; char c; long r = (long)read(1, &c, 1); int re = errno;",
        '  printf("%ld %d %d %d %ld %d\\n", w, we == EBADF, s, se == ESPIPE, r, re == EBADF);',
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );

    const result = await runProgram(wasm, { stdin: bytes("abc") });

    expect(streamText(result.output, "stdout")).toBe("-1 1 -1 1 -1 1\n");
  });
});

describe("runProgram: bounded output (WEB-07)", () => {
  const flood = (stream: "stdout" | "stderr", lines: number): string =>
    [
      "#include <stdio.h>",
      "int main(void) {",
      `  for (int i = 0; i < ${String(lines)}; i++) fprintf(${stream}, "line %06d\\n", i);`,
      `  fprintf(${stream === "stdout" ? "stderr" : "stdout"}, "done\\n");`,
      "  return 0;",
      "}",
      "",
    ].join("\n");

  it("keeps the first bytes of a stream up to its limit and counts the rest", async () => {
    // 1,000 lines of 12 bytes: 12,000 bytes written to stdout.
    const wasm = await program(flood("stdout", 1000));
    const result = await runProgram(wasm, { limits: streamLimits({ stdout: 100 }) });

    expect(result).toMatchObject({ kind: "exited", exitCode: 0 });
    expect(streamText(result.output, "stdout")).toBe(
      Array.from({ length: 1000 }, (_, i) => `line ${String(i).padStart(6, "0")}\n`)
        .join("")
        .slice(0, 100),
    );
    // The other stream has its own limit and is complete.
    expect(streamText(result.output, "stderr")).toBe("done\n");
    expect(result.counts).toEqual({
      stdout: { written: 12_000, kept: 100 },
      stderr: { written: 5, kept: 5 },
    });
  });

  it("bounds standard error separately", async () => {
    const wasm = await program(flood("stderr", 1000));
    const result = await runProgram(wasm, { limits: streamLimits({ stderr: 30 }) });

    expect(streamText(result.output, "stderr")).toBe("line 000000\nline 000001\nline 0");
    expect(streamText(result.output, "stdout")).toBe("done\n");
    expect(result.counts.stderr).toEqual({ written: 12_000, kept: 30 });
  });

  it("keeps no more than the default 1 MiB of each stream", async () => {
    // 200,000 lines of 12 bytes: 2.4 MB.
    const result = await runProgram(await program(flood("stdout", 200_000)));

    const kept = result.output
      .filter((chunk) => chunk.stream === "stdout")
      .reduce((total, chunk) => total + chunk.bytes.length, 0);
    expect(kept).toBe(1024 * 1024);
    expect(result.counts.stdout).toEqual({ written: 2_400_000, kept: 1024 * 1024 });
  });

  it("reports each write as it happens, in order, with the counts so far", async () => {
    const wasm = await program(flood("stdout", 3));
    const seen: [OutputChunk | null, StreamCounts][] = [];

    const result = await runProgram(wasm, {
      limits: streamLimits({ stdout: 20 }),
      onOutput: (chunk, counts) => seen.push([chunk, counts]),
    });

    // stdout is line-buffered: one write per line; the third is past the limit.
    expect(
      seen.map(([chunk, counts]) => [
        chunk && chunk.stream,
        chunk && new TextDecoder().decode(chunk.bytes),
        counts.stdout.written,
        counts.stdout.kept,
      ]),
    ).toEqual([
      ["stdout", "line 000000\n", 12, 12],
      ["stdout", "line 000", 24, 20],
      [null, null, 36, 20],
      ["stderr", "done\n", 36, 20],
    ]);
    expect(result.output).toEqual(seen.flatMap(([chunk]) => (chunk === null ? [] : [chunk])));
  });

  it("keeps the output written before a trap, within the limit", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "int main(void) {",
        '  for (int i = 0; i < 100; i++) printf("%d\\n", i);',
        "  abort();",
        "}",
        "",
      ].join("\n"),
    );
    const result = await runProgram(wasm, { limits: streamLimits({ stdout: 6 }) });

    expect(result).toMatchObject({ kind: "runtime-failure" });
    expect(streamText(result.output, "stdout")).toBe("0\n1\n2\n");
    expect(result.counts.stdout).toEqual({ written: 290, kept: 6 });
  });
});

describe("runProgram: the memory limit (WEB-08)", () => {
  const MIB = 1024 * 1024;
  /** Allocates 1 MiB blocks until malloc fails, then says how many it got. */
  const allocateAll = [
    "#include <stdio.h>",
    "#include <stdlib.h>",
    "int main(void) {",
    "  size_t blocks = 0;",
    "  char *block;",
    "  while ((block = malloc(1 << 20)) != NULL) { block[0] = 1; blocks++; }",
    '  printf("%zu\\n", blocks);',
    "  return 0;",
    "}",
    "",
  ].join("\n");

  /** How many 1 MiB blocks the program got under `memory`. */
  async function blocksUnder(memory: number): Promise<number> {
    const result = await runProgram(await program(allocateAll), { limits: { memory } });
    expect(result).toMatchObject({ kind: "exited", exitCode: 0 });
    return Number(streamText(result.output, "stdout"));
  }

  it("gives the program a memory it imports, sized to what it needs to start", async () => {
    const wasm = await program("int main(void) { return 0; }\n");

    // 1 MiB of stack and a little data, and no maximum of its own: the run sets it.
    const { initialPages, maximumPages } = readMemoryImport(wasm);
    expect(initialPages).toBeGreaterThanOrEqual(16);
    expect(initialPages).toBeLessThan(20);
    expect(maximumPages).toBeNull();
    await expect(runProgram(wasm)).resolves.toMatchObject({ kind: "exited", exitCode: 0 });
  });

  it("makes malloc return NULL at the limit, and the program goes on", async () => {
    // About 1 MiB goes to the stack and data, and a little to malloc's own records.
    const small = await blocksUnder(16 * MIB);
    const larger = await blocksUnder(64 * MIB);

    expect(small).toBeGreaterThanOrEqual(13);
    expect(small).toBeLessThan(16);
    expect(larger).toBeGreaterThanOrEqual(61);
    expect(larger).toBeLessThan(64);
  });

  it("allows 512 MiB by default", async () => {
    const blocks = await blocksUnder(DEFAULT_RUN_LIMITS.memory);

    expect(blocks).toBeGreaterThanOrEqual(506);
    expect(blocks).toBeLessThan(512);
  });

  it("refuses to start a program whose stack and static data need more than the limit", async () => {
    const wasm = await program(
      "static char grid[4 << 20];\nint main(void) { grid[1] = 1; return grid[1] - 1; }\n",
    );
    const needed = readMemoryImport(wasm).initialPages * WASM_PAGE;
    const seen: unknown[] = [];

    const refused = await runProgram(wasm, {
      limits: { memory: 4 * MIB },
      onOutput: (chunk) => seen.push(chunk),
    });
    const started = await runProgram(wasm, { limits: { memory: 8 * MIB } });

    // 4 MiB of array, 1 MiB of stack and a little data.
    expect(needed).toBeGreaterThan(5 * MIB);
    expect(refused).toEqual({
      kind: "limit-exceeded",
      limit: "memory",
      bytes: 4 * MIB,
      neededBytes: needed,
      output: [],
      counts: NO_OUTPUT,
      files: [],
      fileLimit: null,
    });
    expect(seen).toEqual([]);
    expect(started).toMatchObject({ kind: "exited", exitCode: 0 });
  });

  it("rejects a memory limit that is not a whole number of pages", async () => {
    const wasm = await program("int main(void) { return 0; }\n");

    await expect(runProgram(wasm, { limits: { memory: 1_000_000 } })).rejects.toThrow(
      "the memory limit must be a whole number of bytes",
    );
  });

  it("refuses a program that defines its own memory, which could not be limited", async () => {
    // Built without the profile's --import-memory.
    const built = await clang(
      c17BuildArguments().filter((flag) => !flag.endsWith("-memory")),
      { [SOURCE_FILE]: bytes("int main(void) { return 0; }\n") },
    );
    const wasm = built.files[PROGRAM_FILE];
    if (!(wasm instanceof Uint8Array)) throw new Error(built.output);

    await expect(runProgram(wasm)).resolves.toMatchObject({
      kind: "runtime-failure",
      message:
        "ProgramMemoryError: Klisson runtime: the program's memory cannot be limited: it defines a memory of its own.",
      output: [],
    });
  });
});

describe("runProgram: the output limit (WEB-08)", () => {
  /** Writes a numbered 10-byte line for ever: 000000000, 000000001... */
  const forever = [
    "#include <stdio.h>",
    "int main(void) {",
    '  for (unsigned long i = 0;; i++) printf("%09lu\\n", i);',
    "}",
    "",
  ].join("\n");
  const lines = (count: number): string =>
    Array.from({ length: count }, (_, i) => `${String(i).padStart(9, "0")}\n`).join("");

  it("stops a program that writes for ever once it has written as much as the limit allows", async () => {
    const seen: StreamCounts[] = [];
    const result = await runProgram(await program(forever), {
      limits: { output: 100_000 },
      onOutput: (_chunk, counts) => seen.push(counts),
    });

    expect(result).toMatchObject({ kind: "limit-exceeded", limit: "output", bytes: 100_000 });
    // 10,000 whole lines: the 10,001st write was the one stopped.
    expect(streamText(result.output, "stdout")).toBe(lines(10_000));
    expect(result.counts).toEqual({
      stdout: { written: 100_000, kept: 100_000 },
      stderr: { written: 0, kept: 0 },
    });
    expect(seen).toHaveLength(10_000);
    expect(seen.at(-1)).toEqual(result.counts);
  });

  // Five million writes of 10 bytes take about 3 s, which a busy machine can stretch past Vitest's usual 5 s.
  it(
    "stops a program writing for ever by default, after 50 MB, keeping the first 1 MiB",
    { timeout: 60_000 },
    async () => {
      const result = await runProgram(await program(forever));

      expect(result).toMatchObject({ kind: "limit-exceeded", limit: "output", bytes: 50_000_000 });
      expect(result.counts.stdout).toEqual({ written: 50_000_000, kept: 1024 * 1024 });
      expect(streamText(result.output, "stdout")).toBe(lines(1_000_000).slice(0, 1024 * 1024));
    },
  );

  it("counts both streams together", async () => {
    const wasm = await program(
      [
        "#include <stdio.h>",
        "int main(void) {",
        '  for (int i = 0; i < 100; i++) { puts("out"); fputs("err\\n", stderr); }',
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );

    const result = await runProgram(wasm, { limits: { output: 20 } });

    expect(result).toMatchObject({ kind: "limit-exceeded", limit: "output" });
    // out, err, out, err, then "out" fits whole and the next "err" not at all.
    expect(result.counts).toEqual({
      stdout: { written: 12, kept: 12 },
      stderr: { written: 8, kept: 8 },
    });
  });

  it("lets a program that writes exactly the limit finish normally", async () => {
    const wasm = await program(
      '#include <stdio.h>\nint main(void) { fputs("12345", stdout); fputs("6789\\n", stderr); return 7; }\n',
    );

    const result = await runProgram(wasm, { limits: { output: 10 } });

    expect(result).toMatchObject({ kind: "exited", exitCode: 7 });
    expect(result.counts).toEqual({
      stdout: { written: 5, kept: 5 },
      stderr: { written: 5, kept: 5 },
    });
  });

  it("stops a single huge write in its middle", async () => {
    // One fwrite of 8 MiB, under a 1 MiB output limit.
    const wasm = await program(
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "#include <string.h>",
        "int main(void) {",
        "  size_t size = 8 << 20;",
        "  char *buffer = malloc(size);",
        "  if (buffer == NULL) return 1;",
        "  memset(buffer, 'x', size);",
        "  fwrite(buffer, 1, size, stdout);",
        '  fputs("not reached\\n", stderr);',
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );

    const result = await runProgram(wasm, {
      limits: { output: 1024 * 1024, stdout: 1000 },
    });

    expect(result).toMatchObject({ kind: "limit-exceeded", limit: "output", bytes: 1024 * 1024 });
    expect(result.counts).toEqual({
      stdout: { written: 1024 * 1024, kept: 1000 },
      stderr: { written: 0, kept: 0 },
    });
    expect(streamText(result.output, "stdout")).toBe("x".repeat(1000));
  });
});
