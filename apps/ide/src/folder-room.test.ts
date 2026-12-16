import { DEFAULT_RUN_LIMITS, MAX_RUN_LIMITS } from "@klisson/browser-runtime";
import { describe, expect, it } from "vitest";
import {
  DESKTOP_DOWNLOAD_URL,
  fileLimitsFor,
  MORE_ROOM_ISSUE_URL,
  RAISED_FILE_LIMITS,
} from "./folder-room";

describe("the room programs get in their temporary folder (WEB-09)", () => {
  it("starts with the runtime's default file limits", () => {
    expect(fileLimitsFor("default")).toEqual({
      files: DEFAULT_RUN_LIMITS.files,
      fileCount: DEFAULT_RUN_LIMITS.fileCount,
    });
  });

  it("raises them to four times the defaults", () => {
    expect(fileLimitsFor("raised")).toEqual({ files: 256 * 1024 * 1024, fileCount: 40_000 });
    expect(RAISED_FILE_LIMITS.files).toBe(4 * DEFAULT_RUN_LIMITS.files);
    expect(RAISED_FILE_LIMITS.fileCount).toBe(4 * DEFAULT_RUN_LIMITS.fileCount);
  });

  it("keeps the raised limits within what the runtime accepts", () => {
    expect(RAISED_FILE_LIMITS.files).toBeLessThanOrEqual(MAX_RUN_LIMITS.files);
    expect(RAISED_FILE_LIMITS.fileCount).toBeLessThanOrEqual(MAX_RUN_LIMITS.fileCount);
  });

  it("gives each run its own copy, so a run cannot change the next one's limits", () => {
    const first = fileLimitsFor("raised");
    expect(first).not.toBe(fileLimitsFor("raised"));
    expect(Object.isFrozen(RAISED_FILE_LIMITS)).toBe(true);
  });

  it("links to a new GitHub issue with its title filled in, and to no desktop app yet", () => {
    const url = new URL(MORE_ROOM_ISSUE_URL);
    expect(url.origin + url.pathname).toBe("https://github.com/Klisson-net/website_ide/issues/new");
    expect(url.searchParams.get("title")).toBe(
      "An exercise needs more room in the program's temporary folder",
    );
    expect(DESKTOP_DOWNLOAD_URL).toBeNull();
  });
});
