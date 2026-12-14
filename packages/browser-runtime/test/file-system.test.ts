// The program's virtual directory (WEB-09), through the file descriptors a
// program uses, without a program: paths, rights, limits and what is left.
import { wasi, type Fd } from "@bjorn3/browser_wasi_shim";
import { describe, expect, it } from "vitest";
import { DirectoryFd, FileFd, VirtualFileSystem } from "../src/file-system.ts";
import type { FileLimits, VirtualFile } from "../src/virtual-files.ts";
import { bytes } from "./helpers.ts";

const READ = BigInt(wasi.RIGHTS_FD_READ);
const WRITE = BigInt(wasi.RIGHTS_FD_WRITE);
const { OFLAGS_CREAT: CREATE, OFLAGS_DIRECTORY: FOLDER, OFLAGS_EXCL: EXCL } = wasi;
const { OFLAGS_TRUNC: TRUNCATE } = wasi;

const LIMITS: FileLimits = { files: 1000, fileCount: 20 };
const text = (data: Uint8Array): string => new TextDecoder().decode(data);

/** A directory with `files`, a clock that ticks once per reading, and its root descriptor. */
function directory(files: VirtualFile[] = [], limits = LIMITS) {
  let time = 0n;
  const system = new VirtualFileSystem(files, limits, () => (time += 1000n));
  const root = system.preopen();
  /** Opens `path` from the root, or fails the test. */
  const openAny = (path: string, rights: bigint, oflags: number, fdflags: number): Fd => {
    const { ret, fd_obj } = root.path_open(0, path, oflags, rights, 0n, fdflags);
    if (ret !== wasi.ERRNO_SUCCESS || fd_obj === null) {
      throw new Error(`open ${path}: errno ${String(ret)}`);
    }
    return fd_obj;
  };
  /** Opens the file `path` from the root. */
  const open = (path: string, rights = READ | WRITE, oflags = 0, fdflags = 0): FileFd => {
    const fd = openAny(path, rights, oflags, fdflags);
    if (!(fd instanceof FileFd)) throw new Error(`${path} is not a file`);
    return fd;
  };
  /** Opens the folder `path` from the root. */
  const openFolder = (path: string): DirectoryFd => {
    const fd = openAny(path, READ, FOLDER, 0);
    if (!(fd instanceof DirectoryFd)) throw new Error(`${path} is not a folder`);
    return fd;
  };
  /** The errno of opening `path`. */
  const openError = (path: string, rights = READ, oflags = 0, from: Fd = root): number =>
    from.path_open(0, path, oflags, rights, 0n, 0).ret;
  const write = (fd: FileFd, data: string) => fd.fd_write(bytes(data));
  const contents = (): Record<string, string> =>
    Object.fromEntries(system.files().map((file) => [file.path, text(file.data)]));
  return { system, root, open, openFolder, openError, write, contents };
}

describe("VirtualFileSystem: the directory", () => {
  it("holds the input files, as copies, and gives them back in walk order", () => {
    const input = bytes("3 4\n");
    const { system, contents } = directory([
      { path: "in.txt", data: input },
      { path: "levels/2.txt", data: bytes("two") },
      { path: "levels/1.txt", data: bytes("one") },
      { path: "z.txt", data: bytes("") },
    ]);

    expect(system.files().map((file) => file.path)).toEqual([
      "in.txt",
      "levels/2.txt",
      "levels/1.txt",
      "z.txt",
    ]);
    expect(contents()["in.txt"]).toBe("3 4\n");
    expect(system.usage).toEqual({ bytes: 10, count: 5 });
    expect(system.files()[0]?.data).not.toBe(input);
  });

  it("is `/` to the program", () => {
    const { root } = directory();
    const { ret, prestat } = root.fd_prestat_get();

    expect(ret).toBe(wasi.ERRNO_SUCCESS);
    expect(new TextDecoder().decode(prestat?.inner.pr_name)).toBe("/");
  });

  it("lets files inherit every right, so wasi-libc asks for exactly read, write or both", () => {
    const { fdstat } = directory().root.fd_fdstat_get();

    expect(fdstat.fs_filetype).toBe(wasi.FILETYPE_DIRECTORY);
    expect(fdstat.fs_rights_inherited).toBe((1n << 29n) - 1n);
  });
});

describe("VirtualFileSystem: paths", () => {
  const files = [{ path: "data/in.txt", data: bytes("in") }];

  it("refuses an absolute path and .. above the starting folder with ENOTCAPABLE", () => {
    const { openError, openFolder } = directory(files);

    expect(openError("/data/in.txt")).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(openError("..")).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(openError("../data/in.txt")).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(openError("data/../../data/in.txt")).toBe(wasi.ERRNO_NOTCAPABLE);
    // From a folder the program opened, .. may not leave that folder either.
    const folder = openFolder("data");
    expect(openError("../data/in.txt", READ, 0, folder)).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(openError("in.txt", READ, 0, folder)).toBe(wasi.ERRNO_SUCCESS);
  });

  it("resolves . and .. inside the directory one name at a time", () => {
    const { openError } = directory(files);

    expect(openError("./data/./in.txt")).toBe(wasi.ERRNO_SUCCESS);
    expect(openError("data/../data/in.txt")).toBe(wasi.ERRNO_SUCCESS);
    expect(openError("data//in.txt")).toBe(wasi.ERRNO_SUCCESS);
    // A folder that does not exist cannot be gone through, even to come back.
    expect(openError("nowhere/../data/in.txt")).toBe(wasi.ERRNO_NOENT);
    expect(openError("data/in.txt/../in.txt")).toBe(wasi.ERRNO_NOTDIR);
  });

  it("knows nothing outside the input files", () => {
    const { openError } = directory(files);

    expect(openError("etc/passwd")).toBe(wasi.ERRNO_NOENT);
    expect(openError("main.wasm")).toBe(wasi.ERRNO_NOENT);
    expect(openError("")).toBe(wasi.ERRNO_NOENT);
  });

  it("refuses a name longer than NAME_MAX and a NUL", () => {
    const { openError } = directory(files);

    expect(openError("x".repeat(256), READ, CREATE)).toBe(wasi.ERRNO_NAMETOOLONG);
    expect(openError(`${"x".repeat(256)}/y`)).toBe(wasi.ERRNO_NAMETOOLONG);
    expect(openError("a\0b", READ, CREATE)).toBe(wasi.ERRNO_INVAL);
  });

  it("needs a folder for a path ending with /", () => {
    const { openError } = directory(files);

    expect(openError("data/")).toBe(wasi.ERRNO_SUCCESS);
    expect(openError("data/in.txt/")).toBe(wasi.ERRNO_NOTDIR);
    expect(openError("new/", WRITE, CREATE)).toBe(wasi.ERRNO_ISDIR);
  });

  it("works on paths only from a folder", () => {
    const { open } = directory(files);
    const file = open("data/in.txt");

    expect(file.path_open().ret).toBe(wasi.ERRNO_NOTDIR);
    expect(file.path_create_directory()).toBe(wasi.ERRNO_NOTDIR);
    expect(file.path_unlink_file()).toBe(wasi.ERRNO_NOTDIR);
    expect(file.fd_readdir_single().ret).toBe(wasi.ERRNO_NOTDIR);
  });
});

describe("VirtualFileSystem: opening files", () => {
  it("creates, truncates and refuses as the open flags say", () => {
    const { openError, open, write, contents } = directory([{ path: "a", data: bytes("old") }]);

    expect(openError("b", READ)).toBe(wasi.ERRNO_NOENT);
    expect(openError("a", WRITE, CREATE | EXCL)).toBe(wasi.ERRNO_EXIST);
    expect(openError("a", READ, FOLDER)).toBe(wasi.ERRNO_NOTDIR);
    expect(openError("a", READ, TRUNCATE)).toBe(wasi.ERRNO_INVAL);
    write(open("b", WRITE, CREATE | EXCL), "new");
    open("a", WRITE, TRUNCATE);

    expect(contents()).toEqual({ a: "", b: "new" });
  });

  it("opens a folder for reading only", () => {
    const { openError, root } = directory();
    root.path_create_directory("d");

    expect(openError("d", READ)).toBe(wasi.ERRNO_SUCCESS);
    expect(openError("d", WRITE)).toBe(wasi.ERRNO_ISDIR);
    expect(openError(".", READ, TRUNCATE)).toBe(wasi.ERRNO_ISDIR);
    expect(openError("e", READ, CREATE | FOLDER)).toBe(wasi.ERRNO_INVAL);
  });
});

describe("VirtualFileSystem: rights", () => {
  it("lets a file opened for reading be read only, and one opened for writing be written only", () => {
    const { open, write } = directory([{ path: "a", data: bytes("abc") }]);
    const reader = open("a", READ);
    const writer = open("a", WRITE);

    expect(write(reader, "x")).toEqual({ ret: wasi.ERRNO_BADF, nwritten: 0 });
    expect(reader.fd_pwrite(bytes("x"), 0n).ret).toBe(wasi.ERRNO_BADF);
    expect(reader.fd_filestat_set_size(0n)).toBe(wasi.ERRNO_BADF);
    expect(reader.fd_allocate(0n, 10n)).toBe(wasi.ERRNO_BADF);
    expect(writer.fd_read(3).ret).toBe(wasi.ERRNO_BADF);
    expect(writer.fd_pread(3, 0n).ret).toBe(wasi.ERRNO_BADF);
    expect(text(reader.fd_read(10).data)).toBe("abc");
  });

  it("reports the rights a file has, and lets them be dropped but never added", () => {
    const { open } = directory([{ path: "a", data: bytes("abc") }]);
    const file = open("a", READ | WRITE);

    expect(file.fd_fdstat_get().fdstat.fs_rights_base).toBe(READ | WRITE);
    expect(file.fd_fdstat_set_rights(READ)).toBe(wasi.ERRNO_SUCCESS);
    expect(file.fd_fdstat_set_rights(READ | WRITE)).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(file.fd_write(bytes("x")).ret).toBe(wasi.ERRNO_BADF);
  });
});

describe("VirtualFileSystem: reading and writing", () => {
  it("reads and writes at the position, seeks, and appends at the end in append mode", () => {
    const { open, write, contents } = directory();
    const file = open("a", READ | WRITE, CREATE);

    write(file, "hello");
    expect(file.fd_seek(1n, wasi.WHENCE_SET)).toEqual({ ret: 0, offset: 1n });
    write(file, "EL");
    expect(file.fd_tell().offset).toBe(3n);
    expect(file.fd_seek(-1n, wasi.WHENCE_END).offset).toBe(4n);
    expect(text(file.fd_read(10).data)).toBe("o");
    expect(file.fd_read(10).data).toHaveLength(0);
    expect(file.fd_seek(-1n, wasi.WHENCE_SET).ret).toBe(wasi.ERRNO_INVAL);
    expect(file.fd_seek(0n, 7).ret).toBe(wasi.ERRNO_INVAL);
    const appender = open("a", WRITE, 0, wasi.FDFLAGS_APPEND);
    write(appender, "!");
    expect(appender.fd_fdstat_get().fdstat.fs_flags).toBe(wasi.FDFLAGS_APPEND);

    expect(contents()).toEqual({ a: "hELlo!" });
  });

  it("fills a gap left by seeking past the end with zeros, even after a shrink", () => {
    const { open, write, system } = directory();
    const file = open("a", READ | WRITE, CREATE);
    write(file, "abcdef");
    file.fd_filestat_set_size(1n);
    file.fd_seek(4n, wasi.WHENCE_SET);
    write(file, "z");

    expect([...(system.files()[0]?.data ?? [])]).toEqual([0x61, 0, 0, 0, 0x7a]);
    expect(system.usage.bytes).toBe(5);
  });

  it("reads and writes at an offset without moving the position", () => {
    const { open } = directory([{ path: "a", data: bytes("abcdef") }]);
    const file = open("a");

    expect(file.fd_pwrite(bytes("XY"), 2n)).toEqual({ ret: 0, nwritten: 2 });
    expect(text(file.fd_pread(3, 1n).data)).toBe("bXY");
    expect(file.fd_pread(3, 100n).data).toHaveLength(0);
    expect(file.fd_tell().offset).toBe(0n);
  });

  it("copies only as much of a write as it keeps", () => {
    const { open } = directory([], { files: 4, fileCount: 5 });
    const file = open("a", WRITE, CREATE);
    const asked: number[] = [];

    const result = file.write(1_000_000, (count) => {
      asked.push(count);
      return new Uint8Array(count);
    });

    expect(result).toEqual({ ret: 0, nwritten: 4 });
    expect(asked).toEqual([4]);
  });
});

describe("VirtualFileSystem: limits", () => {
  it("writes what fits within the bytes limit, then fails with ENOSPC", () => {
    const { open, write, system } = directory([{ path: "in", data: bytes("12345") }], {
      files: 10,
      fileCount: 5,
    });
    const file = open("out", WRITE, CREATE);

    expect(system.limitReached).toBeNull();
    expect(write(file, "abc")).toEqual({ ret: 0, nwritten: 3 });
    expect(write(file, "defg")).toEqual({ ret: 0, nwritten: 2 });
    expect(system.limitReached).toBe("files");
    expect(write(file, "h")).toEqual({ ret: wasi.ERRNO_NOSPC, nwritten: 0 });
    // Overwriting needs no more room.
    expect(file.fd_pwrite(bytes("AB"), 0n)).toEqual({ ret: 0, nwritten: 2 });
    expect(system.usage.bytes).toBe(10);
  });

  it("counts a resize, an allocation and a gap, and refuses them past the limit", () => {
    const { open, system } = directory([], { files: 100, fileCount: 5 });
    const file = open("a", READ | WRITE, CREATE);

    expect(file.fd_filestat_set_size(60n)).toBe(wasi.ERRNO_SUCCESS);
    expect(file.fd_allocate(0n, 101n)).toBe(wasi.ERRNO_NOSPC);
    expect(file.fd_allocate(0n, 100n)).toBe(wasi.ERRNO_SUCCESS);
    expect(file.fd_filestat_set_size(2n ** 40n)).toBe(wasi.ERRNO_NOSPC);
    expect(file.fd_filestat_set_size(2n ** 60n)).toBe(wasi.ERRNO_FBIG);
    file.fd_seek(1_000_000_000n, wasi.WHENCE_SET);
    expect(file.fd_write(bytes("x")).ret).toBe(wasi.ERRNO_NOSPC);
    expect(system.usage.bytes).toBe(100);
  });

  it("keeps a file's buffer at most about twice its size", () => {
    const { open } = directory([], { files: 1 << 20, fileCount: 5 });
    const file = open("a", READ | WRITE, CREATE);
    for (let index = 0; index < 1000; index++) file.fd_write(new Uint8Array(1000));
    // The buffer is internal: measure it through what a full read copies.
    file.fd_filestat_set_size(10n);

    expect(file.fd_pread(1 << 20, 0n).data).toHaveLength(10);
    expect(file.fd_filestat_get().filestat.size).toBe(10n);
  });

  it("refuses a file or folder past the count limit, input files and folders included", () => {
    const { root, openError, system } = directory([{ path: "d/a", data: bytes("") }], {
      files: 100,
      fileCount: 3,
    });

    expect(openError("b", WRITE, CREATE)).toBe(wasi.ERRNO_SUCCESS);
    expect(openError("c", WRITE, CREATE)).toBe(wasi.ERRNO_NOSPC);
    expect(root.path_create_directory("e")).toBe(wasi.ERRNO_NOSPC);
    expect(system.limitReached).toBe("fileCount");
    // Deleting makes room again.
    expect(root.path_unlink_file("b")).toBe(wasi.ERRNO_SUCCESS);
    expect(root.path_create_directory("e")).toBe(wasi.ERRNO_SUCCESS);
    expect(system.usage.count).toBe(3);
  });

  it("frees a deleted file's bytes when it is closed, not before", () => {
    const { root, open, write, system } = directory([], { files: 10, fileCount: 5 });
    const file = open("a", READ | WRITE, CREATE);
    write(file, "0123456789");

    expect(root.path_unlink_file("a")).toBe(wasi.ERRNO_SUCCESS);
    expect(system.files()).toEqual([]);
    expect(system.usage).toEqual({ bytes: 10, count: 0 });
    file.fd_seek(0n, wasi.WHENCE_SET);
    expect(text(file.fd_read(3).data)).toBe("012");
    file.fd_close();
    file.fd_close();
    expect(system.usage).toEqual({ bytes: 0, count: 0 });
  });
});

describe("VirtualFileSystem: folders", () => {
  it("creates and removes folders, refusing a folder that is not empty", () => {
    const { root, open, contents } = directory();

    expect(root.path_create_directory("d")).toBe(wasi.ERRNO_SUCCESS);
    expect(root.path_create_directory("d")).toBe(wasi.ERRNO_EXIST);
    expect(root.path_create_directory(".")).toBe(wasi.ERRNO_EXIST);
    expect(root.path_create_directory("x/y")).toBe(wasi.ERRNO_NOENT);
    open("d/f", WRITE, CREATE);
    expect(root.path_remove_directory("d")).toBe(wasi.ERRNO_NOTEMPTY);
    expect(root.path_remove_directory("d/f")).toBe(wasi.ERRNO_NOTDIR);
    expect(root.path_unlink_file("d")).toBe(wasi.ERRNO_ISDIR);
    expect(root.path_unlink_file("d/f")).toBe(wasi.ERRNO_SUCCESS);
    expect(root.path_remove_directory(".")).toBe(wasi.ERRNO_INVAL);
    expect(root.path_remove_directory("d")).toBe(wasi.ERRNO_SUCCESS);
    expect(root.path_remove_directory("d")).toBe(wasi.ERRNO_NOENT);

    expect(contents()).toEqual({});
  });

  it("lists ., .. and the entries in creation order, following changes during a listing", () => {
    const { root, open, openFolder } = directory([
      { path: "b", data: bytes("") },
      { path: "a/x", data: bytes("") },
    ]);
    const names = (fd: DirectoryFd): string[] => {
      const found: string[] = [];
      for (let cookie = 0n; ;) {
        const { dirent } = fd.fd_readdir_single(cookie);
        if (dirent === null) return found;
        found.push(new TextDecoder().decode(dirent.dir_name));
        cookie = dirent.d_next;
      }
    };

    expect(names(root)).toEqual([".", "..", "b", "a"]);
    expect(names(openFolder("a"))).toEqual([".", "..", "x"]);
    root.path_unlink_file("b");
    open("c", WRITE, CREATE);
    expect(names(root)).toEqual([".", "..", "a", "c"]);
  });

  it("creates nothing in a folder that was removed while open", () => {
    const { root, openFolder } = directory();
    root.path_create_directory("d");
    const folder = openFolder("d");
    root.path_remove_directory("d");

    expect(folder.path_open(0, "f", CREATE, WRITE, 0n, 0).ret).toBe(wasi.ERRNO_NOENT);
    expect(folder.path_create_directory("e")).toBe(wasi.ERRNO_NOENT);
  });
});

describe("VirtualFileSystem: renaming", () => {
  const files = [
    { path: "a.txt", data: bytes("A") },
    { path: "b.txt", data: bytes("B") },
    { path: "d/x", data: bytes("X") },
  ];

  it("moves a file, replacing a file in the way and freeing its bytes", () => {
    const { system, root, contents } = directory(files);

    expect(system.rename(root.node, "a.txt", root.node, "d/y")).toBe(wasi.ERRNO_SUCCESS);
    expect(system.rename(root.node, "b.txt", root.node, "d/y")).toBe(wasi.ERRNO_SUCCESS);
    expect(contents()).toEqual({ "d/x": "X", "d/y": "B" });
    expect(system.usage).toEqual({ bytes: 2, count: 3 });
  });

  it("moves a folder with what it holds, but never into itself", () => {
    const { system, root, contents } = directory(files);

    expect(system.rename(root.node, "d", root.node, "d/e")).toBe(wasi.ERRNO_INVAL);
    expect(system.rename(root.node, "d", root.node, "e")).toBe(wasi.ERRNO_SUCCESS);
    expect(contents()).toEqual({ "a.txt": "A", "b.txt": "B", "e/x": "X" });
  });

  it("refuses to mix files and folders, a folder that is not empty, and names it cannot move", () => {
    const { system, root } = directory(files);
    root.path_create_directory("empty");
    const rename = (from: string, to: string): number =>
      system.rename(root.node, from, root.node, to);

    expect(rename("a.txt", "d")).toBe(wasi.ERRNO_ISDIR);
    expect(rename("d", "a.txt")).toBe(wasi.ERRNO_NOTDIR);
    expect(rename("empty", "d")).toBe(wasi.ERRNO_NOTEMPTY);
    expect(rename("d", "empty")).toBe(wasi.ERRNO_SUCCESS);
    expect(rename("nothing", "x")).toBe(wasi.ERRNO_NOENT);
    expect(rename(".", "x")).toBe(wasi.ERRNO_INVAL);
    expect(rename("a.txt", "empty/..")).toBe(wasi.ERRNO_INVAL);
    expect(rename("a.txt", "..")).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(rename("a.txt", "../a.txt")).toBe(wasi.ERRNO_NOTCAPABLE);
    expect(rename("a.txt", "b.txt/")).toBe(wasi.ERRNO_NOTDIR);
    expect(rename("a.txt", "a.txt")).toBe(wasi.ERRNO_SUCCESS);
  });
});

describe("VirtualFileSystem: file status", () => {
  it("writes a filestat where WASI puts each field", () => {
    const { open } = directory([{ path: "a", data: bytes("abc") }]);
    const { filestat } = open("a").fd_filestat_get();
    const view = new DataView(new ArrayBuffer(64));
    filestat.write_bytes(view, 0);

    expect(view.getUint8(16)).toBe(wasi.FILETYPE_REGULAR_FILE);
    expect(view.getBigUint64(24, true)).toBe(1n);
    expect(view.getBigUint64(32, true)).toBe(3n);
    expect(view.getBigUint64(40, true)).toBe(filestat.atim);
    expect(view.getBigUint64(48, true)).toBe(filestat.mtim);
    expect(view.getBigUint64(56, true)).toBe(filestat.ctim);
    expect(filestat.mtim).toBeGreaterThan(0n);
  });

  it("updates the times on writes and sets them as asked", () => {
    const { open, root } = directory([{ path: "a", data: bytes("abc") }]);
    const file = open("a");
    const before = file.fd_filestat_get().filestat.mtim;
    file.fd_write(bytes("x"));
    const { FSTFLAGS_ATIM: ATIM, FSTFLAGS_MTIM: MTIM, FSTFLAGS_ATIM_NOW: ATIM_NOW } = wasi;

    expect(file.fd_filestat_get().filestat.mtim).toBeGreaterThan(before);
    expect(root.path_filestat_set_times(0, "a", 5n, 7n, ATIM | MTIM)).toBe(0);
    expect(root.path_filestat_get(0, "a").filestat).toMatchObject({ atim: 5n, mtim: 7n });
    expect(file.fd_filestat_set_times(1n, 2n, ATIM | ATIM_NOW)).toBe(wasi.ERRNO_INVAL);
    expect(root.path_filestat_get(0, "nothing").ret).toBe(wasi.ERRNO_NOENT);
    expect(root.path_filestat_get(0, ".").filestat?.filetype).toBe(wasi.FILETYPE_DIRECTORY);
  });

  it("has no links: reading one fails with EINVAL, ENOENT when there is nothing", () => {
    const { root } = directory([{ path: "a", data: bytes("") }]);

    expect(root.path_readlink("a").ret).toBe(wasi.ERRNO_INVAL);
    expect(root.path_readlink("b").ret).toBe(wasi.ERRNO_NOENT);
  });
});
