import type { FileId } from "./ids";
import type { ProjectFile } from "./project";

/** The exact UTF-8 source as text, including any leading BOM and original line endings. */
export interface DiagnosticSource extends Pick<ProjectFile, "id" | "path"> {
  readonly text: string;
}

/** One-based line and UTF-8 byte column, as reported by a compiler. */
export interface BytePosition {
  readonly line: number;
  readonly byteColumn: number;
}

/** One-based line and column, zero-based offset from the start of the file. Both count UTF-16 units. */
export interface SourcePosition {
  readonly line: number;
  readonly column: number;
  readonly offset: number;
}

/** Half-open editor range. A diagnostic with only a caret has start === end. */
export interface SourceRange {
  readonly fileId: FileId;
  readonly start: SourcePosition;
  readonly end: SourcePosition;
}

export interface Diagnostic {
  readonly severity: "fatal error" | "error" | "warning" | "remark" | "note";
  readonly message: string;
  /** What the compiler reported, even for an unknown file. Null for e.g. a linker error. */
  readonly location: (BytePosition & { readonly path: string }) | null;
  /** Only a range in the supplied snapshot can be used for navigation. */
  readonly range: SourceRange | null;
}

/** Index line starts once per referenced file, only as far as a diagnostic needs. */
function positions(text: string) {
  const starts = [0];
  const newline = /\r\n?|\n/g;
  let exhausted = false;

  return ({ line, byteColumn }: BytePosition): SourcePosition | null => {
    if (
      !Number.isSafeInteger(line) ||
      line < 1 ||
      !Number.isSafeInteger(byteColumn) ||
      byteColumn < 1
    ) {
      return null;
    }
    while (starts.length < line && !exhausted) {
      if (newline.test(text)) starts.push(newline.lastIndex);
      else exhausted = true;
    }
    const start = starts[line - 1];
    if (start === undefined) return null;

    let offset = start;
    let column = 1;
    while (column < byteColumn) {
      const point = text.codePointAt(offset);
      if (
        point === undefined ||
        point === 10 ||
        point === 13 ||
        (point >= 0xd800 && point <= 0xdfff)
      ) {
        return null;
      }
      column += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
      offset += point < 0x10000 ? 1 : 2;
    }
    // A column in the middle of a UTF-8 sequence must not jump to the next character.
    return column === byteColumn ? { line, column: offset - start + 1, offset } : null;
  };
}

/**
 * Resolve compiler positions only against the sources captured for this build.
 * No disk lookup, case folding, basename matching or traversal resolution.
 */
export function sourceMapper(sources: readonly DiagnosticSource[]) {
  const files = new Map<string, { id: FileId; position: ReturnType<typeof positions> } | null>();
  for (const { id, path, text } of sources) {
    // Even an ambiguous or malformed snapshot cannot turn a path into a navigation target.
    if (
      path.includes("\0") ||
      /[:\\\r\n]/.test(path) ||
      path.split("/").some((part) => !part || part === "." || part === "..")
    ) {
      continue;
    }
    files.set(path, files.has(path) ? null : { id, position: positions(text) });
  }

  return (path: string, from: BytePosition, to: BytePosition = from): SourceRange | null => {
    const file = files.get(path);
    if (!file) return null;
    const start = file.position(from);
    if (!start) return null;
    const end = from === to ? start : file.position(to);
    if (!end || end.offset < start.offset) return null;
    return { fileId: file.id, start, end };
  };
}
