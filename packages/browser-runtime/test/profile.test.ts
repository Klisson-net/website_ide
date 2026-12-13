import { describe, expect, it } from "vitest";
import { c17BuildArguments } from "../src/profile.ts";

describe("C17 build arguments", () => {
  it("compile strict ISO C17 for the bundle's target and link with the stack first and an imported memory", () => {
    expect(c17BuildArguments()).toEqual([
      "--target=wasm32-wasip1",
      "-std=c17",
      "-pedantic-errors",
      "-Wall",
      "-Wextra",
      "-O0",
      "-fno-color-diagnostics",
      "-Wl,--stack-first",
      "-Wl,-z,stack-size=1048576",
      "-Wl,--import-memory",
      "-Wl,--export-memory",
      "main.c",
      "-o",
      "main.wasm",
    ]);
  });

  it("return a new array each time, so a caller cannot change the profile", () => {
    const first = c17BuildArguments();
    first.push("-fplugin=evil.so");
    expect(c17BuildArguments()).not.toContain("-fplugin=evil.so");
  });
});
