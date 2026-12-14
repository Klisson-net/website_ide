// The input files of a run (WEB-09): the path rules and the file limits.
import { describe, expect, it } from "vitest";
import {
  checkVirtualFiles,
  isWellFormed,
  NAME_MAX,
  PATH_MAX,
  pathNames,
  VirtualFilesError,
  type VirtualFile,
} from "../src/virtual-files.ts";
import { bytes } from "./helpers.ts";

const limits = { files: 100, fileCount: 10 };
const file = (path: string, data = ""): VirtualFile => ({ path, data: bytes(data) });

/** The code of the VirtualFilesError `files` cause, or null if they pass. */
function refusal(files: VirtualFile[], within = limits): string | null {
  try {
    checkVirtualFiles(files, within);
    return null;
  } catch (error) {
    if (!(error instanceof VirtualFilesError)) throw error;
    return error.code;
  }
}

describe("pathNames", () => {
  it("splits a relative path into its names", () => {
    expect(pathNames("data.txt")).toEqual(["data.txt"]);
    expect(pathNames("levels/1/map.txt")).toEqual(["levels", "1", "map.txt"]);
    expect(pathNames("« données ».txt")).toEqual(["« données ».txt"]);
    expect(pathNames("🙂/x")).toEqual(["🙂", "x"]);
  });

  it.each([
    ["", "empty"],
    ["/data.txt", "absolute"],
    ["data/", "ending with /"],
    ["a//b", "with an empty name"],
    ["./a", "with ."],
    ["a/../b", "with .."],
    ["..", "only .."],
    ["a\0b", "with a NUL"],
    ["a\ud800b", "with a lone surrogate"],
  ])("refuses %j (%s)", (path) => {
    expect(pathNames(path)).toBeNull();
  });

  it("allows names up to NAME_MAX and paths up to PATH_MAX bytes of UTF-8", () => {
    const longest = "é".repeat((NAME_MAX - 1) / 2) + "x";
    const deepest = `${"a/".repeat(PATH_MAX / 2 - 1)}bc`;

    expect(pathNames(longest)).toHaveLength(1);
    expect(pathNames(`${longest}y`)).toBeNull();
    expect(deepest).toHaveLength(PATH_MAX);
    expect(pathNames(deepest)).toHaveLength(PATH_MAX / 2);
    expect(pathNames(`${deepest}d`)).toBeNull();
  });
});

describe("isWellFormed", () => {
  it("accepts surrogate pairs and refuses a lone surrogate at any place", () => {
    expect(isWellFormed("a🙂b")).toBe(true);
    expect(isWellFormed("\ud83d")).toBe(false);
    expect(isWellFormed("\ude42a")).toBe(false);
    expect(isWellFormed("a\ud83d")).toBe(false);
  });
});

describe("checkVirtualFiles", () => {
  it("accepts no files, and files with folders in their paths", () => {
    expect(checkVirtualFiles([], limits)).toBe(0);
    expect(checkVirtualFiles([file("a.txt", "x"), file("d/e/f.txt"), file("d/g")], limits)).toBe(5);
  });

  it("refuses each broken rule with its code and the path", () => {
    expect(refusal([file("../x")])).toBe("invalid-path");
    expect(refusal([file("a"), file("a")])).toBe("duplicate-path");
    expect(refusal([file("a"), file("a/b")])).toBe("file-is-a-folder");
    expect(refusal([file("a/b"), file("a")])).toBe("file-is-a-folder");

    const error = (() => {
      try {
        checkVirtualFiles([file("/etc/passwd")], limits);
      } catch (thrown) {
        return thrown;
      }
      return null;
    })();
    expect(error).toBeInstanceOf(RangeError);
    expect(error).toMatchObject({ name: "VirtualFilesError", path: "/etc/passwd" });
  });

  it("counts every byte against the files limit", () => {
    expect(refusal([file("a", "x".repeat(60)), file("b", "y".repeat(40))])).toBeNull();
    expect(refusal([file("a", "x".repeat(60)), file("b", "y".repeat(41))])).toBe("files-limit");
  });

  it("counts files and the folders they need against the file count limit", () => {
    const nine = [file("a/b/c/d/e/f/g/h/i")];
    expect(refusal(nine)).toBeNull();
    expect(refusal([...nine, file("j")])).toBeNull();
    expect(refusal([...nine, file("j"), file("k")])).toBe("file-count-limit");
    expect(refusal([file("a")], { files: 100, fileCount: 0 })).toBe("file-count-limit");
  });
});
