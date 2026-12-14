/**
 * The files a run gives its program, and the files it gets back (WEB-09):
 * the contract and the checks on it. The file system itself is in
 * file-system.ts.
 *
 * A program sees one directory, `/`, which is also its working directory.
 * It holds the run's input files and nothing else: no compiler, no browser
 * storage, no files of other runs. The program can read, write, create,
 * rename and delete files and folders there, within two limits on what the
 * directory may hold (FileLimits). The directory is made for the run and
 * thrown away after it: the run's result carries what it held at the end,
 * and nothing the program wrote reaches the caller any other way.
 *
 * These are this package's own types until CORE-05 defines the shared run
 * contract and CORE-08 the project's virtual file system and path rules.
 */

/** A file in the program's directory: where it is, and its bytes. */
export interface VirtualFile {
  /**
   * Its path from the directory, with `/` between folders: "data.txt" or
   * "levels/1.txt". Folders are made as needed; there are no empty ones.
   */
  readonly path: string;
  readonly data: Uint8Array;
}

/** What the program's directory may hold. */
export interface FileLimits {
  /**
   * The most bytes all its files may hold together, input files included.
   * A write or resize that would go past it fails with ENOSPC, "No space
   * left on device", and the program goes on.
   */
  readonly files: number;
  /**
   * The most files and folders it may hold. Creating one more fails with
   * ENOSPC, and the program goes on.
   */
  readonly fileCount: number;
}

/** The name of a file limit: "files" (bytes) or "fileCount". */
export type FileLimitName = keyof FileLimits;

/** What the directory holds after the run, and whether the program reached a file limit. */
export interface FilesAfterRun {
  /** Every file in the directory at the end, in the order a walk of its folders finds them. */
  readonly files: readonly VirtualFile[];
  /** The first file limit the program reached, or null if it reached none. */
  readonly fileLimit: FileLimitName | null;
}

/** The directory's name as the program sees it, and its working directory. */
export const ROOT_DIRECTORY = "/";

/** The longest path the program may use, in UTF-8 bytes: wasi-libc's PATH_MAX. */
export const PATH_MAX = 4096;

/** The longest name of a file or folder, in UTF-8 bytes: wasi-libc's NAME_MAX. */
export const NAME_MAX = 255;

/** Why the input files of a run were refused. */
export type VirtualFilesErrorCode =
  /**
   * A path that is not a relative path of names: empty, starting or ending
   * with `/`, with an empty, `.` or `..` part, a NUL character or a lone
   * surrogate, or longer than PATH_MAX or NAME_MAX.
   */
  | "invalid-path"
  /** Two files with the same path. */
  | "duplicate-path"
  /** A file whose path is also a folder of another file's path. */
  | "file-is-a-folder"
  /** The files hold more bytes than the "files" limit. */
  | "files-limit"
  /** The files and their folders are more than the "fileCount" limit. */
  | "file-count-limit";

/**
 * The input files of a run cannot be given to the program. A RangeError, as
 * for a standard input over its limit: the caller's mistake, found before
 * anything starts. `code` says which rule, `path` which file, if one.
 */
export class VirtualFilesError extends RangeError {
  override name = "VirtualFilesError";
  readonly code: VirtualFilesErrorCode;
  readonly path: string | null;

  constructor(code: VirtualFilesErrorCode, path: string | null, detail: string) {
    super(`Klisson runtime: the input files were refused (${code}): ${detail}`);
    this.code = code;
    this.path = path;
  }
}

const encoder = new TextEncoder();

/** The length of `text` in UTF-8 bytes. */
export const utf8Length = (text: string): number => encoder.encode(text).length;

/** True when `text` has no lone surrogate, so it encodes to UTF-8 and back unchanged. */
export function isWellFormed(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index++;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/** The names in an input file's path, or null when the path breaks a rule of "invalid-path". */
export function pathNames(path: string): string[] | null {
  if (path.length === 0 || !isWellFormed(path) || path.includes("\0")) return null;
  if (utf8Length(path) > PATH_MAX) return null;
  const names = path.split("/");
  for (const name of names) {
    if (name === "" || name === "." || name === "..") return null;
    if (utf8Length(name) > NAME_MAX) return null;
  }
  return names;
}

/**
 * Checks that `files` can be a program's directory within `limits`, and
 * throws a VirtualFilesError if not. Returns the number of files and folders
 * they make.
 */
export function checkVirtualFiles(files: readonly VirtualFile[], limits: FileLimits): number {
  const filePaths = new Set<string>();
  const folderPaths = new Set<string>();
  let bytes = 0;
  for (const { path, data } of files) {
    const names = pathNames(path);
    if (names === null) {
      throw new VirtualFilesError(
        "invalid-path",
        path,
        `"${path}" is not a relative path of names.`,
      );
    }
    if (filePaths.has(path)) {
      throw new VirtualFilesError("duplicate-path", path, `"${path}" is given twice.`);
    }
    filePaths.add(path);
    for (let end = 1; end < names.length; end++) folderPaths.add(names.slice(0, end).join("/"));
    bytes += data.length;
  }
  for (const path of filePaths) {
    if (folderPaths.has(path)) {
      throw new VirtualFilesError("file-is-a-folder", path, `"${path}" is a file and a folder.`);
    }
  }
  if (bytes > limits.files) {
    throw new VirtualFilesError(
      "files-limit",
      null,
      `they hold ${String(bytes)} bytes, more than the ${String(limits.files)}-byte limit.`,
    );
  }
  const count = filePaths.size + folderPaths.size;
  if (count > limits.fileCount) {
    throw new VirtualFilesError(
      "file-count-limit",
      null,
      `they make ${String(count)} files and folders, more than the limit of ${String(limits.fileCount)}.`,
    );
  }
  return count;
}
