import { createFileId } from "@klisson/core";
import { beforeAll, describe, expect, it } from "vitest";
import { clangDiagnostics } from "../src/diagnostics.ts";
import { c17BuildArguments } from "../src/profile.ts";
import { build, bytes, clang, loadClang } from "./helpers.ts";

beforeAll(loadClang, 60_000);

const main = { id: createFileId(crypto), path: "main.c", text: "int main(void) { return 0; }\n" };

describe("Clang diagnostics", () => {
  it("maps real errors in an included header and its translation unit to separate files", async () => {
    const source = {
      ...main,
      text: '#include "sub/é.h"\r\nint main(void) { return unknown; }\r\n',
    };
    const header = {
      id: createFileId(crypto),
      path: "sub/é.h",
      text: "\ufeff// test\r\n\tint x = /*é中🌍*/ missing;\r\n",
    };
    const result = await clang(c17BuildArguments(), {
      "main.c": bytes(source.text),
      sub: { "é.h": bytes(header.text) },
    });
    expect(result.ok).toBe(false);
    const messages = clangDiagnostics(result.output, [source, header]);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({
      severity: "error",
      message: "use of undeclared identifier 'missing'",
      outputLine: 1,
      location: { path: "./sub/é.h", line: 2, byteColumn: 24 },
      range: {
        fileId: header.id,
        start: { line: 2, column: 19, offset: header.text.indexOf("missing") },
        end: { line: 2, column: 19, offset: header.text.indexOf("missing") },
      },
    });
    expect(messages[1]).toMatchObject({
      severity: "error",
      message: "use of undeclared identifier 'unknown'",
      location: { path: "main.c", line: 2, byteColumn: 25 },
      range: {
        fileId: source.id,
        start: { line: 2, column: 25, offset: source.text.indexOf("unknown") },
      },
    });
  });

  it("keeps a successful build's warning and its exact message", async () => {
    const source = { ...main, text: "int main(void) { int unused; return 0; }\n" };
    const result = await build(source.text);
    expect(result.ok).toBe(true);
    expect(clangDiagnostics(result.diagnostics, [source])).toMatchObject([
      {
        severity: "warning",
        message: "unused variable 'unused' [-Wunused-variable]",
        range: { start: { offset: source.text.indexOf("unused") } },
      },
    ]);
  });

  it("maps a missing include to the directive, never the missing file", async () => {
    const source = { ...main, text: '#include "missing.h"\n' };
    const result = await build(source.text);
    expect(clangDiagnostics(result.diagnostics, [source])).toMatchObject([
      {
        severity: "fatal error",
        message: "'missing.h' file not found",
        range: { fileId: main.id, start: { offset: 9 } },
      },
    ]);
  });

  it("reports a linker failure without inventing a source position", async () => {
    const result = await build("void absent(void);\nint main(void) { absent(); }\n");
    const [linker] = clangDiagnostics(result.diagnostics, [main]);
    expect(linker?.message).toContain("undefined symbol: absent");
    expect(linker).toMatchObject({
      severity: "error",
      location: null,
      range: null,
    });
  });

  it("retains unknown and invalid locations as non-navigable messages", () => {
    const output = [
      "In file included from main.c:1:",
      "/usr/include/x.h:1:1: note: read this: first",
      "../main.c:1:1: error: outside",
      "main.c:80:1: warning: outside",
      "main.c:1:0: remark: bad column",
      "    1 | main.c:1:1: error: inside a source excerpt",
      "clang: error: linker failed",
      "1 error generated.",
    ];
    const messages = clangDiagnostics(output.join("\n"), [main]);
    expect(messages.map((m) => m.outputLine)).toEqual([1, 2, 3, 4, 6]);
    expect(messages.map((m) => m.range)).toEqual([null, null, null, null, null]);
    expect(messages[0]?.message).toBe("read this: first");
  });
});
