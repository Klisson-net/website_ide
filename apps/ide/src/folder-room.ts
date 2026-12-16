/**
 * How much room programs get in their temporary folder (WEB-09).
 *
 * Every run starts with the runtime's default file limits. When a program
 * fills its folder, the page offers to raise the limits once, after the
 * learner confirms: from then on, every run gets the raised limits until the
 * page is closed or reloaded. The choice is kept in the page's memory only,
 * never stored, so a new visit starts with the default limits again, and it
 * cannot be raised a second time.
 */
import { DEFAULT_RUN_LIMITS, type FileLimits } from "@klisson/browser-runtime";

/** Whether the learner raised the limits for this page. */
export type FolderRoom = "default" | "raised";

const MIB = 1024 * 1024;

/**
 * The raised limits: four times the defaults. The runner holds each file in
 * a buffer at most twice its size, so 256 MiB of files can cost it about
 * 512 MiB beside the program's own memory: still within reach of a 4 GB
 * Chromebook, which a larger step would not be.
 */
export const RAISED_FILE_LIMITS: FileLimits = Object.freeze({
  files: 256 * MIB,
  fileCount: 40_000,
});

/** The file limits a run gets with this much room. */
export function fileLimitsFor(room: FolderRoom): FileLimits {
  const limits = room === "raised" ? RAISED_FILE_LIMITS : DEFAULT_RUN_LIMITS;
  return { files: limits.files, fileCount: limits.fileCount };
}

/**
 * Where a learner can tell us that an exercise needs more room: a new issue
 * in this repository, with its title filled in. Nothing is sent by the page
 * itself: Klisson sends no reports (F-18), the learner chooses to write one.
 */
export const MORE_ROOM_ISSUE_URL =
  "https://github.com/Klisson-net/website_ide/issues/new?title=" +
  encodeURIComponent("An exercise needs more room in the program's temporary folder");

/**
 * Where to get the desktop app, which gives programs the computer's own
 * folders instead of a temporary one. The desktop app is not released yet
 * (desktop-ide is at its design stage), so the warning does not suggest it;
 * set this to its download page once it exists, and the warning will.
 */
export const DESKTOP_DOWNLOAD_URL: string | null = null;
