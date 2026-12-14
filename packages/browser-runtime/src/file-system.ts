/**
 * The program's virtual directory (WEB-09): an in-memory file system made
 * for one run, and the WASI file descriptors through which the program uses
 * it. See virtual-files.ts for the contract.
 *
 * It replaces the WASI shim's in-memory file system, which the runner cannot
 * use as it is: it lets a program write through a file it opened read-only
 * (wasi-libc asks for no rights unless the directory offers them), it has no
 * limits, so one `ftruncate` or a write far past the end could make the
 * runner allocate gigabytes outside the program's memory limit, and it copies
 * the whole file at every write that makes it longer (the slowness WEB-16
 * found in the compiler's file system).
 *
 * What it guarantees:
 *
 * - **One directory.** Every path is resolved from a directory the program
 *   holds, one name at a time. An absolute path, or `..` above the directory
 *   a path starts from, fails with ENOTCAPABLE, "Capabilities insufficient".
 *   There is nothing else to reach: no links, no devices, no other files.
 * - **Rights.** A file opened for reading cannot be written, and one opened
 *   for writing cannot be read: EBADF, as on Linux.
 * - **Limits.** The bytes of all files (each file counts up to its size,
 *   gaps included: files are never sparse) and the number of files and
 *   folders are bounded by FileLimits; past them, writes and creations fail
 *   with ENOSPC. A file's buffer is at most twice its size, so the runner
 *   holds at most about twice the bytes limit.
 *
 * Nothing here touches the page or a worker, so the same code runs in the
 * runner worker and in Node.js tests.
 */
import { Fd, wasi } from "@bjorn3/browser_wasi_shim";
import type { CopyWrite } from "./streams.ts";
import {
  NAME_MAX,
  pathNames,
  ROOT_DIRECTORY,
  utf8Length,
  type FileLimitName,
  type FileLimits,
  type VirtualFile,
} from "./virtual-files.ts";

/** Every right WASI preview 1 defines: bits 0 to 28. */
const ALL_RIGHTS = (1n << 29n) - 1n;
const READ = BigInt(wasi.RIGHTS_FD_READ);
const WRITE = BigInt(wasi.RIGHTS_FD_WRITE);

/** Nanoseconds since 1970, as WASI counts time. */
export type Clock = () => bigint;

const realTime: Clock = () => BigInt(Date.now()) * 1_000_000n;

/** The three times WASI keeps for a file or folder. */
interface Times {
  atim: bigint;
  mtim: bigint;
  ctim: bigint;
}

class FileNode {
  readonly ino: bigint;
  readonly times: Times;
  /** The file's bytes are the first `size` bytes of `buffer`; the rest is spare room. */
  buffer: Uint8Array;
  size: number;
  /** False once the file has been deleted; its bytes stay while it is open. */
  linked = true;
  /** How many file descriptors have it open. */
  opens = 0;

  constructor(ino: bigint, now: bigint, data: Uint8Array) {
    this.ino = ino;
    this.times = { atim: now, mtim: now, ctim: now };
    this.buffer = data.slice();
    this.size = data.length;
  }
}

class DirectoryNode {
  readonly ino: bigint;
  readonly times: Times;
  /** Its files and folders, in the order they were created. */
  readonly entries = new Map<string, Node>();
  /** The folder it is in, or null for the root. */
  parent: DirectoryNode | null;
  /** True once it has been deleted: nothing can be created in it any more. */
  removed = false;
  /** Changes whenever `entries` changes, so a listing in progress knows to look again. */
  version = 0;

  constructor(ino: bigint, now: bigint, parent: DirectoryNode | null) {
    this.ino = ino;
    this.times = { atim: now, mtim: now, ctim: now };
    this.parent = parent;
  }
}

type Node = FileNode | DirectoryNode;

/** Where a path leads, as far as it exists. */
type Resolved =
  | { readonly ret: number }
  | {
      readonly ret: typeof wasi.ERRNO_SUCCESS;
      /** What the path names, or null when its last name does not exist (yet). */
      readonly node: Node | null;
      /**
       * The folder holding the last name, and the name. Both null when the
       * path ends in `.`, `..` or names the starting folder itself, which
       * has no name to create, delete or rename.
       */
      readonly parent: DirectoryNode | null;
      readonly name: string | null;
      /** The path ends with `/`: it must name a folder. */
      readonly trailingSlash: boolean;
    };

/**
 * A WASI filestat with its fields where WASI puts them. The shim's own
 * Filestat (0.4.2) writes the three times at offsets 38, 46 and 52 instead
 * of 40, 48 and 56, which corrupts the size's top bytes and the times; it is
 * fixed in the shim's repository but not released.
 */
class Filestat extends wasi.Filestat {
  constructor(node: Node) {
    const file = node instanceof FileNode;
    super(
      node.ino,
      file ? wasi.FILETYPE_REGULAR_FILE : wasi.FILETYPE_DIRECTORY,
      BigInt(file ? node.size : 0),
    );
    this.nlink = 1n;
    this.atim = node.times.atim;
    this.mtim = node.times.mtim;
    this.ctim = node.times.ctim;
  }

  override write_bytes(view: DataView, ptr: number): void {
    view.setBigUint64(ptr, this.dev, true);
    view.setBigUint64(ptr + 8, this.ino, true);
    view.setUint8(ptr + 16, this.filetype);
    view.setBigUint64(ptr + 24, this.nlink, true);
    view.setBigUint64(ptr + 32, this.size, true);
    view.setBigUint64(ptr + 40, this.atim, true);
    view.setBigUint64(ptr + 48, this.mtim, true);
    view.setBigUint64(ptr + 56, this.ctim, true);
  }
}

/** Sets a file's or folder's times as `fd_filestat_set_times` asks. */
function setTimes(times: Times, atim: bigint, mtim: bigint, flags: number, now: bigint): number {
  const { FSTFLAGS_ATIM, FSTFLAGS_ATIM_NOW, FSTFLAGS_MTIM, FSTFLAGS_MTIM_NOW } = wasi;
  const both = (given: number, current: number): boolean =>
    (flags & given) !== 0 && (flags & current) !== 0;
  if (both(FSTFLAGS_ATIM, FSTFLAGS_ATIM_NOW) || both(FSTFLAGS_MTIM, FSTFLAGS_MTIM_NOW)) {
    return wasi.ERRNO_INVAL;
  }
  if ((flags & FSTFLAGS_ATIM) !== 0) times.atim = atim;
  if ((flags & FSTFLAGS_ATIM_NOW) !== 0) times.atim = now;
  if ((flags & FSTFLAGS_MTIM) !== 0) times.mtim = mtim;
  if ((flags & FSTFLAGS_MTIM_NOW) !== 0) times.mtim = now;
  times.ctim = now;
  return wasi.ERRNO_SUCCESS;
}

/**
 * One run's directory. The runner creates it with the run's input files,
 * gives the program `preopen()` as its file descriptor 3, and reads it back
 * with `files()` once the program has ended.
 */
export class VirtualFileSystem {
  readonly #limits: FileLimits;
  readonly #now: Clock;
  readonly #root: DirectoryNode;
  #nextIno = 1n;
  /** The bytes of every file still in the directory or still open. */
  #bytes = 0;
  /** The files and folders in the directory, the root not counted. */
  #count = 0;
  #limitReached: FileLimitName | null = null;

  /**
   * `files` must have passed checkVirtualFiles with the same limits: an
   * invalid path or a file over the limits here is a mistake in the runner.
   */
  constructor(files: readonly VirtualFile[], limits: FileLimits, now: Clock = realTime) {
    this.#limits = limits;
    this.#now = now;
    this.#root = new DirectoryNode(this.#ino(), now(), null);
    for (const { path, data } of files) this.#addInput(path, data);
  }

  /** The bytes all files hold, and how many files and folders there are. */
  get usage(): { readonly bytes: number; readonly count: number } {
    return { bytes: this.#bytes, count: this.#count };
  }

  /** The first limit a write or creation ran into, or null. */
  get limitReached(): FileLimitName | null {
    return this.#limitReached;
  }

  /** The program's file descriptor for its directory, `/`. */
  preopen(): DirectoryFd {
    return new RootFd(this, this.#root);
  }

  /** Every file in the directory, with a copy of its bytes, folder by folder in creation order. */
  files(): VirtualFile[] {
    const files: VirtualFile[] = [];
    // The folders being walked, deepest last, each with its path: a deep
    // tree needs no recursion, and the order is that of a depth-first walk.
    const pending: Iterator<[string, Node]>[] = [this.#root.entries.entries()];
    const prefixes: string[] = [""];
    while (pending.length > 0) {
      const next = pending.at(-1)?.next();
      if (next === undefined || next.done === true) {
        pending.pop();
        prefixes.pop();
        continue;
      }
      const [name, node] = next.value;
      const path = `${prefixes.at(-1) ?? ""}${name}`;
      if (node instanceof FileNode) {
        files.push({ path, data: node.buffer.slice(0, node.size) });
      } else {
        pending.push(node.entries.entries());
        prefixes.push(`${path}/`);
      }
    }
    return files;
  }

  #ino(): bigint {
    return this.#nextIno++;
  }

  #addInput(path: string, data: Uint8Array): void {
    const names = pathNames(path);
    if (names === null) throw new Error(`Klisson runtime: invalid input path "${path}".`);
    const fileName = names.pop() ?? "";
    let folder = this.#root;
    for (const name of names) {
      let next = folder.entries.get(name);
      if (next === undefined) {
        next = new DirectoryNode(this.#ino(), this.#now(), folder);
        folder.entries.set(name, next);
        this.#count++;
      }
      if (!(next instanceof DirectoryNode)) {
        throw new Error(`Klisson runtime: input path "${path}" goes through a file.`);
      }
      folder = next;
    }
    if (folder.entries.has(fileName)) {
      throw new Error(`Klisson runtime: input path "${path}" is given twice.`);
    }
    folder.entries.set(fileName, new FileNode(this.#ino(), this.#now(), data));
    this.#count++;
    this.#bytes += data.length;
  }

  // The operations below are the file descriptors' (FileFd, DirectoryFd).

  /** Where `path` leads from `base`, which it may not leave. */
  resolve(base: DirectoryNode, path: string): Resolved {
    if (path.length === 0) return { ret: wasi.ERRNO_NOENT };
    if (path.startsWith("/")) return { ret: wasi.ERRNO_NOTCAPABLE };
    if (path.includes("\0")) return { ret: wasi.ERRNO_INVAL };
    const parts = path.split("/").filter((part) => part !== "" && part !== ".");
    const last = path
      .split("/")
      .filter((part) => part !== "")
      .at(-1);
    const named = last !== undefined && last !== "." && last !== "..";
    const trailingSlash = path.endsWith("/");
    const walk = named ? parts.slice(0, -1) : parts;
    let folder = base;
    for (const part of walk) {
      if (part === "..") {
        if (folder === base || folder.parent === null) return { ret: wasi.ERRNO_NOTCAPABLE };
        folder = folder.parent;
        continue;
      }
      if (utf8Length(part) > NAME_MAX) return { ret: wasi.ERRNO_NAMETOOLONG };
      const next = folder.entries.get(part);
      if (next === undefined) return { ret: wasi.ERRNO_NOENT };
      if (!(next instanceof DirectoryNode)) return { ret: wasi.ERRNO_NOTDIR };
      folder = next;
    }
    if (!named) {
      return { ret: wasi.ERRNO_SUCCESS, node: folder, parent: null, name: null, trailingSlash };
    }
    const name = parts.at(-1) ?? "";
    if (utf8Length(name) > NAME_MAX) return { ret: wasi.ERRNO_NAMETOOLONG };
    const node = folder.entries.get(name) ?? null;
    if (node instanceof FileNode && trailingSlash) return { ret: wasi.ERRNO_NOTDIR };
    return { ret: wasi.ERRNO_SUCCESS, node, parent: folder, name, trailingSlash };
  }

  stat(node: Node): Filestat {
    return new Filestat(node);
  }

  setTimes(node: Node, atim: bigint, mtim: bigint, flags: number): number {
    return setTimes(node.times, atim, mtim, flags, this.#now());
  }

  /** Room for one more file or folder, or ENOSPC. */
  #makeRoom(): number {
    if (this.#count + 1 > this.#limits.fileCount) {
      this.#limitReached ??= "fileCount";
      return wasi.ERRNO_NOSPC;
    }
    this.#count++;
    return wasi.ERRNO_SUCCESS;
  }

  #changed(folder: DirectoryNode): void {
    folder.version++;
    const now = this.#now();
    folder.times.mtim = now;
    folder.times.ctim = now;
  }

  /** `path_open`: opens, and creates or truncates, a file or folder. */
  open(
    base: DirectoryNode,
    path: string,
    oflags: number,
    rights: bigint,
    fdflags: number,
  ): { ret: number; fd_obj: Fd | null } {
    const fail = (ret: number): { ret: number; fd_obj: null } => ({ ret, fd_obj: null });
    const resolved = this.resolve(base, path);
    if (!("node" in resolved)) return fail(resolved.ret);
    const create = (oflags & wasi.OFLAGS_CREAT) !== 0;
    const wantsFolder = (oflags & wasi.OFLAGS_DIRECTORY) !== 0;
    const truncate = (oflags & wasi.OFLAGS_TRUNC) !== 0;
    const writable = (rights & WRITE) !== 0n;
    let node = resolved.node;
    if (node === null) {
      const { parent, name } = resolved;
      if (!create || parent === null || name === null) return fail(wasi.ERRNO_NOENT);
      if (wantsFolder) return fail(wasi.ERRNO_INVAL);
      if (resolved.trailingSlash) return fail(wasi.ERRNO_ISDIR);
      if (parent.removed) return fail(wasi.ERRNO_NOENT);
      const room = this.#makeRoom();
      if (room !== wasi.ERRNO_SUCCESS) return fail(room);
      node = new FileNode(this.#ino(), this.#now(), new Uint8Array(0));
      parent.entries.set(name, node);
      this.#changed(parent);
    } else if (create && (oflags & wasi.OFLAGS_EXCL) !== 0) {
      return fail(wasi.ERRNO_EXIST);
    }
    if (node instanceof DirectoryNode) {
      if (writable || truncate) return fail(wasi.ERRNO_ISDIR);
      return { ret: wasi.ERRNO_SUCCESS, fd_obj: new DirectoryFd(this, node, rights) };
    }
    if (wantsFolder) return fail(wasi.ERRNO_NOTDIR);
    if (truncate) {
      if (!writable) return fail(wasi.ERRNO_INVAL);
      this.resize(node, 0);
    }
    node.opens++;
    const append = (fdflags & wasi.FDFLAGS_APPEND) !== 0;
    return { ret: wasi.ERRNO_SUCCESS, fd_obj: new FileFd(this, node, rights, append) };
  }

  /** `path_create_directory`. */
  createDirectory(base: DirectoryNode, path: string): number {
    const resolved = this.resolve(base, path);
    if (!("node" in resolved)) return resolved.ret;
    const { node, parent, name } = resolved;
    if (node !== null || parent === null || name === null) return wasi.ERRNO_EXIST;
    if (parent.removed) return wasi.ERRNO_NOENT;
    const room = this.#makeRoom();
    if (room !== wasi.ERRNO_SUCCESS) return room;
    parent.entries.set(name, new DirectoryNode(this.#ino(), this.#now(), parent));
    this.#changed(parent);
    return wasi.ERRNO_SUCCESS;
  }

  /** `path_unlink_file`: deletes a file; its bytes stay while it is open. */
  unlinkFile(base: DirectoryNode, path: string): number {
    const resolved = this.resolve(base, path);
    if (!("node" in resolved)) return resolved.ret;
    const { node, parent, name } = resolved;
    if (node instanceof DirectoryNode) return wasi.ERRNO_ISDIR;
    if (node === null || parent === null || name === null) return wasi.ERRNO_NOENT;
    if (resolved.trailingSlash) return wasi.ERRNO_NOTDIR;
    this.#detach(parent, name, node);
    return wasi.ERRNO_SUCCESS;
  }

  /** `path_remove_directory`: deletes an empty folder. */
  removeDirectory(base: DirectoryNode, path: string): number {
    const resolved = this.resolve(base, path);
    if (!("node" in resolved)) return resolved.ret;
    const { node, parent, name } = resolved;
    if (parent === null || name === null) return wasi.ERRNO_INVAL;
    if (node === null) return wasi.ERRNO_NOENT;
    if (node instanceof FileNode) return wasi.ERRNO_NOTDIR;
    if (node.entries.size > 0) return wasi.ERRNO_NOTEMPTY;
    this.#detach(parent, name, node);
    return wasi.ERRNO_SUCCESS;
  }

  /** `path_rename`: moves a file or folder, replacing a file or an empty folder in the way. */
  rename(fromBase: DirectoryNode, fromPath: string, toBase: DirectoryNode, toPath: string): number {
    const from = this.resolve(fromBase, fromPath);
    if (!("node" in from)) return from.ret;
    if (from.parent === null || from.name === null) return wasi.ERRNO_INVAL;
    const moving = from.node;
    if (moving === null) return wasi.ERRNO_NOENT;
    const to = this.resolve(toBase, toPath);
    if (!("node" in to)) return to.ret;
    if (to.parent === null || to.name === null) return wasi.ERRNO_INVAL;
    const target = to.node;
    if (target === moving) return wasi.ERRNO_SUCCESS;
    if (moving instanceof DirectoryNode) {
      for (let folder: DirectoryNode | null = to.parent; folder !== null; folder = folder.parent) {
        if (folder === moving) return wasi.ERRNO_INVAL;
      }
      if (target instanceof FileNode) return wasi.ERRNO_NOTDIR;
      if (target !== null && target.entries.size > 0) return wasi.ERRNO_NOTEMPTY;
    } else {
      if (target instanceof DirectoryNode) return wasi.ERRNO_ISDIR;
      if (to.trailingSlash) return wasi.ERRNO_NOTDIR;
    }
    if (to.parent.removed) return wasi.ERRNO_NOENT;
    if (target !== null) this.#detach(to.parent, to.name, target);
    from.parent.entries.delete(from.name);
    this.#changed(from.parent);
    to.parent.entries.set(to.name, moving);
    this.#changed(to.parent);
    if (moving instanceof DirectoryNode) moving.parent = to.parent;
    moving.times.ctim = this.#now();
    return wasi.ERRNO_SUCCESS;
  }

  /** Takes `node` out of `parent`. A deleted file's bytes are released once no one has it open. */
  #detach(parent: DirectoryNode, name: string, node: Node): void {
    parent.entries.delete(name);
    this.#changed(parent);
    this.#count--;
    if (node instanceof DirectoryNode) {
      node.removed = true;
    } else {
      node.linked = false;
      this.#release(node);
    }
  }

  /** A file descriptor closed `node`. */
  close(node: FileNode): void {
    node.opens--;
    this.#release(node);
  }

  #release(node: FileNode): void {
    if (node.linked || node.opens > 0) return;
    this.#bytes -= node.size;
    node.size = 0;
    node.buffer = new Uint8Array(0);
  }

  /** Makes room in `node`'s buffer for `size` bytes, at most twice its size. */
  #reserve(node: FileNode, size: number): void {
    if (size <= node.buffer.length) return;
    // Doubling keeps writes at the end of a file cheap: each byte is copied
    // a few times in all, not once per write.
    const room = this.#limits.files - this.#bytes + node.size;
    const capacity = Math.max(size, Math.min(node.buffer.length * 2, room));
    const buffer = new Uint8Array(capacity);
    buffer.set(node.buffer.subarray(0, node.size));
    node.buffer = buffer;
  }

  /** Grows `node` by `growth` bytes of the space left, or records the limit and says no. */
  #grow(growth: number): boolean {
    if (growth <= this.#limits.files - this.#bytes) return true;
    this.#limitReached ??= "files";
    return false;
  }

  #modified(node: FileNode): void {
    const now = this.#now();
    node.times.mtim = now;
    node.times.ctim = now;
  }

  /** Sets `node`'s size to `size`, adding zeros or dropping its end. ENOSPC past the limit. */
  resize(node: FileNode, size: number): number {
    if (size > node.size) {
      if (!this.#grow(size - node.size)) return wasi.ERRNO_NOSPC;
      this.#reserve(node, size);
      // The spare room may hold bytes from before a shrink.
      node.buffer.fill(0, node.size, size);
    } else if (node.buffer.length > 2 * size + 4096) {
      // Give back the room, so a file grown then cut does not keep it.
      node.buffer = node.buffer.slice(0, size);
    }
    this.#bytes += size - node.size;
    node.size = size;
    this.#modified(node);
    return wasi.ERRNO_SUCCESS;
  }

  /**
   * Writes `length` bytes, copied with `copy`, at `position`. Writes what
   * fits within the bytes limit, which may be only part of it; ENOSPC when
   * nothing fits.
   */
  write(
    node: FileNode,
    position: number,
    length: number,
    copy: CopyWrite,
  ): { ret: number; nwritten: number } {
    if (length === 0) return { ret: wasi.ERRNO_SUCCESS, nwritten: 0 };
    const room = this.#limits.files - this.#bytes;
    const count = Math.min(length, node.size + room - position);
    if (count < length) this.#limitReached ??= "files";
    if (count <= 0) return { ret: wasi.ERRNO_NOSPC, nwritten: 0 };
    const end = position + count;
    if (end > node.size) {
      this.#reserve(node, end);
      if (position > node.size) node.buffer.fill(0, node.size, position);
      this.#bytes += end - node.size;
      node.size = end;
    }
    node.buffer.set(copy(count), position);
    this.#modified(node);
    return { ret: wasi.ERRNO_SUCCESS, nwritten: count };
  }

  /** Up to `length` bytes of `node` from `position`, copied. */
  read(node: FileNode, position: number, length: number): Uint8Array {
    const end = Math.min(node.size, position + length);
    return position >= end ? new Uint8Array(0) : node.buffer.slice(position, end);
  }
}

/** The largest offset a file descriptor accepts: beyond it, positions lose precision. */
const MAX_OFFSET = BigInt(Number.MAX_SAFE_INTEGER);

/** An open file: a position, and the rights it was opened with. */
export class FileFd extends Fd {
  readonly #system: VirtualFileSystem;
  readonly #node: FileNode;
  #rights: bigint;
  #append: boolean;
  #position = 0;
  #closed = false;

  constructor(system: VirtualFileSystem, node: FileNode, rights: bigint, append: boolean) {
    super();
    this.#system = system;
    this.#node = node;
    this.#rights = rights & ALL_RIGHTS;
    this.#append = append;
  }

  get #readable(): boolean {
    return (this.#rights & READ) !== 0n;
  }

  get #writable(): boolean {
    return (this.#rights & WRITE) !== 0n;
  }

  override fd_fdstat_get(): { ret: number; fdstat: wasi.Fdstat } {
    const flags = this.#append ? wasi.FDFLAGS_APPEND : 0;
    const fdstat = new wasi.Fdstat(wasi.FILETYPE_REGULAR_FILE, flags);
    fdstat.fs_rights_base = this.#rights;
    return { ret: wasi.ERRNO_SUCCESS, fdstat };
  }

  override fd_fdstat_set_flags(flags: number): number {
    this.#append = (flags & wasi.FDFLAGS_APPEND) !== 0;
    return wasi.ERRNO_SUCCESS;
  }

  override fd_fdstat_set_rights(base: bigint): number {
    // Rights can be dropped, never added.
    if ((base & ~this.#rights) !== 0n) return wasi.ERRNO_NOTCAPABLE;
    this.#rights = base;
    return wasi.ERRNO_SUCCESS;
  }

  override fd_filestat_get(): { ret: number; filestat: wasi.Filestat } {
    return { ret: wasi.ERRNO_SUCCESS, filestat: this.#system.stat(this.#node) };
  }

  override fd_filestat_set_times(atim: bigint, mtim: bigint, flags: number): number {
    return this.#system.setTimes(this.#node, atim, mtim, flags);
  }

  override fd_filestat_set_size(size: bigint): number {
    if (!this.#writable) return wasi.ERRNO_BADF;
    if (size > MAX_OFFSET) return wasi.ERRNO_FBIG;
    return this.#system.resize(this.#node, Number(size));
  }

  override fd_allocate(offset: bigint, length: bigint): number {
    if (!this.#writable) return wasi.ERRNO_BADF;
    const end = offset + length;
    if (end > MAX_OFFSET) return wasi.ERRNO_FBIG;
    return end > BigInt(this.#node.size) ? this.#system.resize(this.#node, Number(end)) : 0;
  }

  override fd_read(size: number): { ret: number; data: Uint8Array } {
    if (!this.#readable) return { ret: wasi.ERRNO_BADF, data: new Uint8Array(0) };
    const data = this.#system.read(this.#node, this.#position, size);
    this.#position += data.length;
    return { ret: wasi.ERRNO_SUCCESS, data };
  }

  override fd_pread(size: number, offset: bigint): { ret: number; data: Uint8Array } {
    if (!this.#readable) return { ret: wasi.ERRNO_BADF, data: new Uint8Array(0) };
    if (offset > MAX_OFFSET) return { ret: wasi.ERRNO_SUCCESS, data: new Uint8Array(0) };
    return { ret: wasi.ERRNO_SUCCESS, data: this.#system.read(this.#node, Number(offset), size) };
  }

  /** One write of `length` bytes at the position, or at the end in append mode. */
  write(length: number, copy: CopyWrite): { ret: number; nwritten: number } {
    if (!this.#writable) return { ret: wasi.ERRNO_BADF, nwritten: 0 };
    const position = this.#append ? this.#node.size : this.#position;
    const result = this.#system.write(this.#node, position, length, copy);
    this.#position = position + result.nwritten;
    return result;
  }

  override fd_write(data: Uint8Array): { ret: number; nwritten: number } {
    return this.write(data.length, (count) => data.subarray(0, count));
  }

  override fd_pwrite(data: Uint8Array, offset: bigint): { ret: number; nwritten: number } {
    if (!this.#writable) return { ret: wasi.ERRNO_BADF, nwritten: 0 };
    if (offset > MAX_OFFSET) return { ret: wasi.ERRNO_FBIG, nwritten: 0 };
    const copy = (count: number): Uint8Array => data.subarray(0, count);
    return this.#system.write(this.#node, Number(offset), data.length, copy);
  }

  override fd_seek(offset: bigint, whence: number): { ret: number; offset: bigint } {
    let base: bigint;
    switch (whence) {
      case wasi.WHENCE_SET:
        base = 0n;
        break;
      case wasi.WHENCE_CUR:
        base = BigInt(this.#position);
        break;
      case wasi.WHENCE_END:
        base = BigInt(this.#node.size);
        break;
      default:
        return { ret: wasi.ERRNO_INVAL, offset: 0n };
    }
    const target = base + offset;
    if (target < 0n || target > MAX_OFFSET) return { ret: wasi.ERRNO_INVAL, offset: 0n };
    this.#position = Number(target);
    return { ret: wasi.ERRNO_SUCCESS, offset: target };
  }

  override fd_tell(): { ret: number; offset: bigint } {
    return { ret: wasi.ERRNO_SUCCESS, offset: BigInt(this.#position) };
  }

  override fd_readdir_single(): { ret: number; dirent: wasi.Dirent | null } {
    return { ret: wasi.ERRNO_NOTDIR, dirent: null };
  }

  // Paths work only from a folder.
  override path_create_directory(): number {
    return wasi.ERRNO_NOTDIR;
  }
  override path_filestat_get(): { ret: number; filestat: wasi.Filestat | null } {
    return { ret: wasi.ERRNO_NOTDIR, filestat: null };
  }
  override path_filestat_set_times(): number {
    return wasi.ERRNO_NOTDIR;
  }
  override path_open(): { ret: number; fd_obj: Fd | null } {
    return { ret: wasi.ERRNO_NOTDIR, fd_obj: null };
  }
  override path_readlink(): { ret: number; data: string | null } {
    return { ret: wasi.ERRNO_NOTDIR, data: null };
  }
  override path_remove_directory(): number {
    return wasi.ERRNO_NOTDIR;
  }
  override path_unlink_file(): number {
    return wasi.ERRNO_NOTDIR;
  }

  override fd_close(): number {
    if (!this.#closed) {
      this.#closed = true;
      this.#system.close(this.#node);
    }
    return wasi.ERRNO_SUCCESS;
  }
}

/** An open folder: the program can list it and use paths from it, never above it. */
export class DirectoryFd extends Fd {
  readonly #system: VirtualFileSystem;
  readonly node: DirectoryNode;
  #rights: bigint;
  /** The folder's entries as last listed, and the version they are from. */
  #listing: { version: number; entries: [string, Node][] } | null = null;

  constructor(system: VirtualFileSystem, node: DirectoryNode, rights: bigint) {
    super();
    this.#system = system;
    this.node = node;
    this.#rights = rights & ALL_RIGHTS;
  }

  override fd_fdstat_get(): { ret: number; fdstat: wasi.Fdstat } {
    const fdstat = new wasi.Fdstat(wasi.FILETYPE_DIRECTORY, 0);
    fdstat.fs_rights_base = this.#rights;
    // wasi-libc opens a file with the rights its folder lets files inherit,
    // reduced to the access asked for: offering every right lets it ask for
    // exactly read, write or both, which FileFd then enforces.
    fdstat.fs_rights_inherited = ALL_RIGHTS;
    return { ret: wasi.ERRNO_SUCCESS, fdstat };
  }

  override fd_fdstat_set_flags(): number {
    return wasi.ERRNO_SUCCESS;
  }

  override fd_fdstat_set_rights(base: bigint): number {
    if ((base & ~this.#rights) !== 0n) return wasi.ERRNO_NOTCAPABLE;
    this.#rights = base;
    return wasi.ERRNO_SUCCESS;
  }

  override fd_filestat_get(): { ret: number; filestat: wasi.Filestat } {
    return { ret: wasi.ERRNO_SUCCESS, filestat: this.#system.stat(this.node) };
  }

  override fd_filestat_set_times(atim: bigint, mtim: bigint, flags: number): number {
    return this.#system.setTimes(this.node, atim, mtim, flags);
  }

  override fd_filestat_set_size(): number {
    return wasi.ERRNO_ISDIR;
  }

  override fd_allocate(): number {
    return wasi.ERRNO_ISDIR;
  }

  override fd_read(): { ret: number; data: Uint8Array } {
    return { ret: wasi.ERRNO_ISDIR, data: new Uint8Array(0) };
  }

  override fd_pread(): { ret: number; data: Uint8Array } {
    return { ret: wasi.ERRNO_ISDIR, data: new Uint8Array(0) };
  }

  override fd_write(): { ret: number; nwritten: number } {
    return { ret: wasi.ERRNO_BADF, nwritten: 0 };
  }

  override fd_pwrite(): { ret: number; nwritten: number } {
    return { ret: wasi.ERRNO_BADF, nwritten: 0 };
  }

  override fd_seek(): { ret: number; offset: bigint } {
    return { ret: wasi.ERRNO_BADF, offset: 0n };
  }

  override fd_tell(): { ret: number; offset: bigint } {
    return { ret: wasi.ERRNO_BADF, offset: 0n };
  }

  /** `.`, `..`, then the entries in creation order; cookie n is the n-th entry. */
  override fd_readdir_single(cookie: bigint): { ret: number; dirent: wasi.Dirent | null } {
    const { node } = this;
    if (cookie === 0n) {
      return {
        ret: wasi.ERRNO_SUCCESS,
        dirent: new wasi.Dirent(1n, node.ino, ".", wasi.FILETYPE_DIRECTORY),
      };
    }
    if (cookie === 1n) {
      const parent = node.parent ?? node;
      return {
        ret: wasi.ERRNO_SUCCESS,
        dirent: new wasi.Dirent(2n, parent.ino, "..", wasi.FILETYPE_DIRECTORY),
      };
    }
    if (this.#listing?.version !== node.version) {
      this.#listing = { version: node.version, entries: [...node.entries] };
    }
    const entry = this.#listing.entries[Number(cookie - 2n)];
    if (cookie > MAX_OFFSET || entry === undefined) {
      return { ret: wasi.ERRNO_SUCCESS, dirent: null };
    }
    const [name, child] = entry;
    const type = child instanceof FileNode ? wasi.FILETYPE_REGULAR_FILE : wasi.FILETYPE_DIRECTORY;
    return { ret: wasi.ERRNO_SUCCESS, dirent: new wasi.Dirent(cookie + 1n, child.ino, name, type) };
  }

  override path_open(
    _dirflags: number,
    path: string,
    oflags: number,
    rights: bigint,
    _inheriting: bigint,
    fdflags: number,
  ): { ret: number; fd_obj: Fd | null } {
    return this.#system.open(this.node, path, oflags, rights, fdflags);
  }

  override path_create_directory(path: string): number {
    return this.#system.createDirectory(this.node, path);
  }

  override path_filestat_get(
    _flags: number,
    path: string,
  ): { ret: number; filestat: wasi.Filestat | null } {
    const resolved = this.#system.resolve(this.node, path);
    if (!("node" in resolved)) return { ret: resolved.ret, filestat: null };
    if (resolved.node === null) return { ret: wasi.ERRNO_NOENT, filestat: null };
    return { ret: wasi.ERRNO_SUCCESS, filestat: this.#system.stat(resolved.node) };
  }

  override path_filestat_set_times(
    _flags: number,
    path: string,
    atim: bigint,
    mtim: bigint,
    flags: number,
  ): number {
    const resolved = this.#system.resolve(this.node, path);
    if (!("node" in resolved)) return resolved.ret;
    if (resolved.node === null) return wasi.ERRNO_NOENT;
    return this.#system.setTimes(resolved.node, atim, mtim, flags);
  }

  /** There are no symbolic links: an existing path is not one (EINVAL). */
  override path_readlink(path: string): { ret: number; data: string | null } {
    const resolved = this.#system.resolve(this.node, path);
    if (!("node" in resolved)) return { ret: resolved.ret, data: null };
    return { ret: resolved.node === null ? wasi.ERRNO_NOENT : wasi.ERRNO_INVAL, data: null };
  }

  override path_remove_directory(path: string): number {
    return this.#system.removeDirectory(this.node, path);
  }

  override path_unlink_file(path: string): number {
    return this.#system.unlinkFile(this.node, path);
  }
}

/** The program's directory, `/`, given to it as file descriptor 3. */
class RootFd extends DirectoryFd {
  constructor(system: VirtualFileSystem, node: DirectoryNode) {
    super(system, node, ALL_RIGHTS);
  }

  override fd_prestat_get(): { ret: number; prestat: wasi.Prestat } {
    return { ret: wasi.ERRNO_SUCCESS, prestat: wasi.Prestat.dir(ROOT_DIRECTORY) };
  }
}
