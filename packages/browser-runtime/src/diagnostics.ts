import { sourceMapper, type Diagnostic, type DiagnosticSource } from "@klisson/core";

export interface ClangDiagnostic extends Diagnostic {
  /** Zero-based line of the message in the original compiler output. */
  readonly outputLine: number;
}

/**
 * Read the pinned Clang and LLD plain-text headers. Keep the original output
 * separately: excerpts, carets and unrecognised messages are still useful.
 * The caret is a point. Tildes in display columns cannot tell us a byte range.
 */
export function clangDiagnostics(
  output: string,
  sources: readonly DiagnosticSource[],
): ClangDiagnostic[] {
  const map = sourceMapper(sources);
  const diagnostics: ClangDiagnostic[] = [];
  for (const [outputLine, line] of output.split(/\r?\n/).entries()) {
    // Numbered source and caret rows can themselves contain apparent messages.
    if (/^\s*(?:\d+\s*)?\|/.test(line)) continue;
    const header =
      /^(?:([^:]+):(\d+):(\d+)|clang(?:-\d+)?|wasm-ld): (fatal error|error|warning|remark|note): (.*)$/.exec(
        line,
      );
    if (!header) continue;
    const [, path, row, column, severity, message] = header;
    const location =
      path === undefined ? null : { path, line: Number(row), byteColumn: Number(column) };
    // Quoted includes can be reported as "./include/answer.h".
    const range = location && map(location.path.replace(/^\.\//, ""), location);
    diagnostics.push({
      outputLine,
      severity: severity as Diagnostic["severity"],
      message: message ?? "",
      location,
      range,
    });
  }
  return diagnostics;
}
