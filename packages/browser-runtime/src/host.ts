/**
 * The WASI host a program runs against (WEB-09): the shim's WASI preview 1
 * functions, limited to those capabilities.ts grants, given the program's
 * three standard streams and its virtual directory (file-system.ts) as file
 * descriptors 0 to 3, and nothing else.
 *
 * @bjorn3/browser_wasi_shim does the decoding and encoding of most calls.
 * A few of its functions are replaced here, where the runner needs a rule the
 * shim does not have:
 *
 * - `fd_write` joins the parts of a gathered write and copies only what a
 *   stream keeps or a file has room for (WEB-07, WEB-08).
 * - `path_open` gives the lowest free descriptor number, as POSIX does, and
 *   refuses more than MAX_OPEN_FILES open at once (EMFILE). The shim's
 *   numbers only grow, and it has no limit.
 * - `path_rename` moves a file or folder inside the virtual directory in one
 *   step (file-system.ts), instead of the shim's unlink then link.
 * - Every function that takes a path first checks it: at most PATH_MAX bytes
 *   (ENAMETOOLONG), inside the program's memory (EFAULT) and valid UTF-8
 *   (EILSEQ). The shim would decode any bytes, replacing invalid ones, so two
 *   different names could open the same file.
 *
 * The host always reads and writes the memory the runner created with the
 * run's memory limit, never a memory the module exports.
 */
import { WASI, wasi, type Fd } from "@bjorn3/browser_wasi_shim";
import { grantedImports, WASI_MODULE } from "./capabilities.ts";
import { DirectoryFd, FileFd, type VirtualFileSystem } from "./file-system.ts";
import { MEMORY_IMPORT } from "./memory.ts";
import { StreamFd, type CopyWrite } from "./streams.ts";
import { PATH_MAX } from "./virtual-files.ts";

/**
 * The most file descriptors a program may have open at once, its standard
 * streams and its directory included: Linux's usual default.
 */
export const MAX_OPEN_FILES = 1024;

/** The positions of the (pointer, length) pairs of each WASI function that takes a path. */
const PATH_ARGUMENTS: Readonly<Record<string, readonly number[]>> = {
  path_create_directory: [1],
  path_filestat_get: [2],
  path_filestat_set_times: [2],
  path_link: [2, 5],
  path_open: [2],
  path_readlink: [1],
  path_remove_directory: [1],
  path_rename: [1, 4],
  path_symlink: [0, 3],
  path_unlink_file: [1],
};

const pathDecoder = new TextDecoder("utf-8", { fatal: true });

/** A program's WASI host, for one run. */
export class WasiHost {
  readonly #wasi: WASI;
  readonly #memory: WebAssembly.Memory;
  readonly #files: VirtualFileSystem;

  /**
   * `args` are the program's arguments, `stdio` its standard input, output
   * and error, `files` its directory and `memory` the memory the runner
   * created for it.
   */
  constructor(
    args: readonly string[],
    stdio: readonly [Fd, Fd, Fd],
    files: VirtualFileSystem,
    memory: WebAssembly.Memory,
  ) {
    this.#files = files;
    this.#memory = memory;
    // No environment variables. Without debug: false, the shim logs every call.
    this.#wasi = new WASI([...args], [], [...stdio, files.preopen()], { debug: false });
    // The shim's functions read and write `inst.exports.memory`: from the
    // start, that is the memory the runner created, never one of the module's.
    this.#wasi.inst = { exports: { memory } };
    const functions = this.#wasi.wasiImport;
    functions["fd_write"] = this.#fdWrite;
    functions["path_open"] = this.#pathOpen;
    functions["path_rename"] = this.#pathRename;
    for (const [name, positions] of Object.entries(PATH_ARGUMENTS)) {
      const call = functions[name];
      if (call === undefined) continue;
      functions[name] = (...args: unknown[]): unknown => {
        for (const position of positions) {
          const problem = this.#checkPath(args[position], args[position + 1]);
          if (problem !== wasi.ERRNO_SUCCESS) return problem;
        }
        return call(...args);
      };
    }
  }

  /** What the program is instantiated with: its memory and the granted WASI functions, nothing else. */
  get imports(): WebAssembly.Imports {
    return {
      [MEMORY_IMPORT.module]: { [MEMORY_IMPORT.name]: this.#memory },
      [WASI_MODULE]: grantedImports(this.#wasi.wasiImport),
    };
  }

  /**
   * Runs the program's `_start` and returns its exit code. Throws what the
   * program's run throws: a trap, or OutputLimitExceeded from a write.
   */
  start(instance: WebAssembly.Instance): number {
    const start = instance.exports["_start"];
    if (typeof start !== "function") {
      throw new TypeError("Klisson runtime: the program has no _start function.");
    }
    // The shim reads `exports.memory`: give it the runner's memory, whatever
    // the module exports under that name.
    return this.#wasi.start({
      exports: { memory: this.#memory, _start: start as () => unknown },
    });
  }

  get #fds(): (Fd | undefined)[] {
    return this.#wasi.fds;
  }

  #checkPath(pointer: unknown, length: unknown): number {
    if (typeof pointer !== "number" || typeof length !== "number") return wasi.ERRNO_INVAL;
    if (length > PATH_MAX) return wasi.ERRNO_NAMETOOLONG;
    const pointerU32 = pointer >>> 0;
    if (pointerU32 + (length >>> 0) > this.#memory.buffer.byteLength) return wasi.ERRNO_FAULT;
    try {
      this.#readPath(pointerU32, length >>> 0);
    } catch {
      return wasi.ERRNO_ILSEQ;
    }
    return wasi.ERRNO_SUCCESS;
  }

  #readPath(pointer: number, length: number): string {
    return pathDecoder.decode(new Uint8Array(this.#memory.buffer, pointer, length));
  }

  /**
   * Makes each `fd_write` call one write. The shim hands each part of a
   * gathered write (an iovec) to the file descriptor on its own, and
   * wasi-libc writes a line of standard output as two parts, the buffered
   * text and the newline, so the program's output would arrive in twice as
   * many pieces as it wrote. Joined, a line is one chunk, as one `write` on a
   * real system is.
   *
   * A standard stream or a file is given the write's length and copies only
   * the bytes it keeps (StreamFd, FileFd), so the runner never holds more of
   * the program's output than the limits allow, however large the write
   * (WEB-08, WEB-09).
   */
  readonly #fdWrite = (
    fd: number,
    iovsPtr: number,
    iovsLen: number,
    nwrittenPtr: number,
  ): number => {
    const target = this.#fds[fd];
    if (target === undefined) return wasi.ERRNO_BADF;
    const { buffer } = this.#memory;
    const view = new DataView(buffer);
    const memory = new Uint8Array(buffer);
    const parts = wasi.Ciovec.read_bytes_array(view, iovsPtr, iovsLen);
    let length = 0;
    for (const part of parts) {
      if (part.buf + part.buf_len > memory.length) return wasi.ERRNO_FAULT;
      length += part.buf_len;
    }
    // A copy: the file descriptor may keep it after the program's memory changes.
    const copy: CopyWrite = (count) => {
      const data = new Uint8Array(count);
      let offset = 0;
      for (const part of parts) {
        if (offset === count) break;
        const take = Math.min(part.buf_len, count - offset);
        data.set(memory.subarray(part.buf, part.buf + take), offset);
        offset += take;
      }
      return data;
    };
    const { ret, nwritten } =
      target instanceof StreamFd || target instanceof FileFd
        ? target.write(length, copy)
        : target.fd_write(copy(length));
    view.setUint32(nwrittenPtr, nwritten, true);
    return ret;
  };

  readonly #pathOpen = (
    fd: number,
    dirflags: number,
    pathPtr: number,
    pathLen: number,
    oflags: number,
    rightsBase: bigint,
    rightsInheriting: bigint,
    fdflags: number,
    openedPtr: number,
  ): number => {
    const folder = this.#fds[fd];
    if (folder === undefined) return wasi.ERRNO_BADF;
    if (!(folder instanceof DirectoryFd)) return wasi.ERRNO_NOTDIR;
    const fds = this.#fds;
    let open = 0;
    let free = -1;
    for (let index = 0; index < fds.length; index++) {
      if (fds[index] === undefined) {
        if (free === -1) free = index;
      } else {
        open++;
      }
    }
    if (open >= MAX_OPEN_FILES) return wasi.ERRNO_MFILE;
    const path = this.#readPath(pathPtr >>> 0, pathLen >>> 0);
    const opened = folder.path_open(dirflags, path, oflags, rightsBase, rightsInheriting, fdflags);
    if (opened.ret !== wasi.ERRNO_SUCCESS || opened.fd_obj === null) return opened.ret;
    const number = free === -1 ? fds.length : free;
    fds[number] = opened.fd_obj;
    new DataView(this.#memory.buffer).setUint32(openedPtr, number, true);
    return wasi.ERRNO_SUCCESS;
  };

  readonly #pathRename = (
    fd: number,
    oldPtr: number,
    oldLen: number,
    newFd: number,
    newPtr: number,
    newLen: number,
  ): number => {
    const from = this.#fds[fd];
    const to = this.#fds[newFd];
    if (from === undefined || to === undefined) return wasi.ERRNO_BADF;
    if (!(from instanceof DirectoryFd) || !(to instanceof DirectoryFd)) return wasi.ERRNO_NOTDIR;
    const oldPath = this.#readPath(oldPtr >>> 0, oldLen >>> 0);
    const newPath = this.#readPath(newPtr >>> 0, newLen >>> 0);
    return this.#files.rename(from.node, oldPath, to.node, newPath);
  };
}
