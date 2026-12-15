import { describe, expect, it } from "vitest";
import {
  createFileId,
  createProfileId,
  createProjectId,
  createRecordId,
  isFileId,
  isProfileId,
  isProjectId,
  isRecordId,
  type RandomSource,
} from "../src/index";

/** Fills each request with 0x00, 0x01, 0x02, ... so generated IDs are predictable. */
const countingSource: RandomSource = {
  getRandomValues(array) {
    array.forEach((_, index) => {
      array[index] = index;
    });
    return array;
  },
};

describe("project and file IDs", () => {
  it("encode 128 random bits as lowercase hexadecimal after a kind prefix", () => {
    expect(createProjectId(countingSource)).toBe("prj_000102030405060708090a0b0c0d0e0f");
    expect(createFileId(countingSource)).toBe("fil_000102030405060708090a0b0c0d0e0f");
  });

  it("accept the platform's Web Crypto as the random source", () => {
    const random: RandomSource = globalThis.crypto;
    const first = createFileId(random);
    const second = createFileId(random);

    expect(isFileId(first)).toBe(true);
    expect(isProjectId(createProjectId(random))).toBe(true);
    expect(first).not.toBe(second);
  });

  it("keep project and file IDs distinct", () => {
    const projectId = createProjectId(countingSource);
    const fileId = createFileId(countingSource);

    expect(isFileId(projectId)).toBe(false);
    expect(isProjectId(fileId)).toBe(false);
  });

  it.each([
    ["uppercase hexadecimal", "fil_000102030405060708090A0B0C0D0E0F"],
    ["too short", "fil_000102030405060708090a0b0c0d0e"],
    ["too long", "fil_000102030405060708090a0b0c0d0e0f00"],
    ["no prefix", "000102030405060708090a0b0c0d0e0f"],
    ["surrounding whitespace", " fil_000102030405060708090a0b0c0d0e0f"],
    ["a trailing newline", "fil_000102030405060708090a0b0c0d0e0f\n"],
    ["not a string", 42],
  ])("reject a file ID with %s", (_, value) => {
    expect(isFileId(value)).toBe(false);
  });
});

describe("record and profile IDs (F-13)", () => {
  it("encode 128 random bits as lowercase hexadecimal after their own prefix", () => {
    expect(createRecordId(countingSource)).toBe("rec_000102030405060708090a0b0c0d0e0f");
    expect(createProfileId(countingSource)).toBe("prf_000102030405060708090a0b0c0d0e0f");
  });

  it("are recognised and differ on each call with Web Crypto", () => {
    const random: RandomSource = globalThis.crypto;
    const first = createRecordId(random);

    expect(isRecordId(first)).toBe(true);
    expect(isProfileId(createProfileId(random))).toBe(true);
    expect(createRecordId(random)).not.toBe(first);
  });

  it("are never mistaken for each other or for project and file IDs", () => {
    const ids = [
      createProjectId(countingSource),
      createFileId(countingSource),
      createRecordId(countingSource),
      createProfileId(countingSource),
    ];
    const checks = [isProjectId, isFileId, isRecordId, isProfileId];

    checks.forEach((check, checkIndex) => {
      ids.forEach((id, idIndex) => {
        expect(check(id)).toBe(checkIndex === idIndex);
      });
    });
  });

  it.each([
    ["uppercase hexadecimal", "rec_000102030405060708090A0B0C0D0E0F"],
    ["too short", "rec_000102030405060708090a0b0c0d0e"],
    ["a trailing newline", "rec_000102030405060708090a0b0c0d0e0f\n"],
    ["a storage counter", "rec_42"],
    ["not a string", 42],
  ])("reject a record ID with %s", (_, value) => {
    expect(isRecordId(value)).toBe(false);
  });
});
