// Fast checks that need no compiler: units, inventory and generated headers
// agree. `pnpm check` runs the toolchain checks.
import { describe, expect, it } from "vitest";
import { INVENTORY, isVersionMacro, requiredGaps, type InventoryItem } from "../inventory.ts";
import { identifiersIn, isReserved } from "../scripts/names.ts";
import { overlayHeaders } from "../scripts/overlay.ts";
import { expandBraces, loadUnits, type Unit } from "../scripts/units.ts";

const units = loadUnits();
const items = new Map(INVENTORY.map((item) => [item.id, item]));
const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

const fakeUnit = (id: string, parts: Partial<Unit>): Unit => ({
  id,
  dir: id,
  title: id,
  reference: "test",
  provides: ["test"],
  identifiers: ["test"],
  replaces: [],
  headers: new Map(),
  extends: new Map(),
  sources: new Map(),
  privateHeaders: new Map(),
  test: { source: "", expected: "" },
  failTests: new Map(),
  asmTests: new Map(),
  sameTests: new Map(),
  crossCheck: null,
  accuracyTest: null,
  ...parts,
});

describe("inventory", () => {
  it("has unique item IDs", () => {
    expect(items.size).toBe(INVENTORY.length);
  });

  it("gives every gap a unit, a planned task or a note", () => {
    const provided = new Set(units.flatMap((unit) => unit.provides));
    const unplanned = INVENTORY.filter(
      (item) =>
        item.upstream !== "provided" &&
        !provided.has(item.id) &&
        item.plan === undefined &&
        item.note === undefined,
    );
    expect(unplanned.map((item) => item.id)).toEqual([]);
  });

  it("finds what a header still lacks, leaving out its version macro and optional items", () => {
    const item = (id: string, header: string, note?: string): InventoryItem => ({
      id,
      header,
      clause: "7.0",
      probe: { kind: "header" },
      upstream: "missing",
      ...(note === undefined ? {} : { note }),
    });
    const version = item("__STDC_VERSION_X_H__", "x.h");
    const inventory = [
      version,
      item("f", "x.h"),
      item("g", "x.h", "Optional in C23."),
      item("h", "y.h"),
    ];
    expect(isVersionMacro(version)).toBe(true);
    expect(isVersionMacro(item("__STDC_ENDIAN_LITTLE__", "stdbit.h"))).toBe(false);
    expect(requiredGaps(inventory, "x.h", new Set()).map((gap) => gap.id)).toEqual(["f"]);
    expect(requiredGaps(inventory, "x.h", new Set(["f"]))).toEqual([]);
    expect(requiredGaps(inventory, "y.h", new Set(["f"])).map((gap) => gap.id)).toEqual(["h"]);
  });
});

describe("units", () => {
  it("provide only inventory items that the C library lacks, each once", () => {
    const seen = new Set<string>();
    for (const unit of units) {
      for (const id of unit.provides) {
        expect(items.get(id)?.upstream, `${unit.id}: ${id}`).toMatch(/^(missing|hidden|unlinked)$/);
        expect(seen.has(id), `${id} provided twice`).toBe(false);
        seen.add(id);
      }
    }
  });

  it("define a header's version macro only when the header has everything C23 requires", () => {
    // `pnpm check` verifies the same with the probes' results.
    const provided = new Set([
      ...INVENTORY.filter((item) => item.upstream === "provided").map((item) => item.id),
      ...units.flatMap((unit) => unit.provides),
    ]);
    for (const unit of units) {
      for (const id of unit.provides) {
        const item = items.get(id);
        if (item === undefined || !isVersionMacro(item)) continue;
        const gaps = requiredGaps(INVENTORY, item.header, provided);
        expect(
          gaps.map((gap) => gap.id),
          `${unit.id}: ${id}`,
        ).toEqual([]);
      }
    }
  });

  it("each have a test and something to add", () => {
    for (const unit of units) {
      expect(unit.test.expected.length, unit.id).toBeGreaterThan(0);
      expect(unit.headers.size + unit.extends.size, unit.id).toBeGreaterThan(0);
    }
  });

  it("mark every C file as MIT-0", () => {
    for (const unit of units) {
      for (const source of [
        ...unit.headers.values(),
        ...unit.extends.values(),
        ...unit.sources.values(),
        ...unit.privateHeaders.values(),
        ...unit.sameTests.values(),
        unit.test.source,
        ...[...unit.failTests.values()].map((test) => test.source),
        ...[...unit.asmTests.values()].map((test) => test.source),
        unit.crossCheck ?? "/* SPDX-License-Identifier: MIT-0 */",
        unit.accuracyTest ?? "/* SPDX-License-Identifier: MIT-0 */",
      ]) {
        expect(source, unit.id).toContain("SPDX-License-Identifier: MIT-0");
      }
    }
  });

  it("each have a cross-check against another C library, or a reason why not", () => {
    for (const unit of units) {
      expect(unit.crossCheck !== null || (unit.crossCheckSkipped ?? "").length > 0, unit.id).toBe(
        true,
      );
    }
  });

  it("redirect every function they replace, under its __klisson_c23_ name, in a header they extend", () => {
    for (const unit of units) {
      const headers = [...unit.extends.values()].join("\n");
      for (const name of unit.replaces) {
        expect(headers, `${unit.id}: ${name}`).toMatch(
          new RegExp(`\\b${name}\\([^;]*\\)\\s*__asm__\\("__klisson_c23_${name}"\\)`),
        );
      }
      // Every redirection in the headers is listed, so the checks cover it.
      for (const match of headers.matchAll(/__asm__\("__klisson_c23_(\w+)"\)/g)) {
        expect(unit.replaces, unit.id).toContain(match[1]);
      }
    }
  });

  it("give accuracy bounds only to functions they declare", () => {
    // `pnpm accuracy` checks that accuracy.c has cases for each of them.
    for (const unit of units) {
      const bounded = Object.keys(unit.accuracy ?? {});
      expect(
        bounded.filter((name) => !unit.identifiers.includes(name)),
        unit.id,
      ).toEqual([]);
      expect(unit.accuracyTest === null, unit.id).toBe(bounded.length === 0);
    }
  });

  it("list identifiers that are not reserved, since reserved ones need no listing", () => {
    for (const unit of units) {
      expect(unit.identifiers.filter(isReserved), unit.id).toEqual([]);
    }
  });
});

describe("names", () => {
  it("expands braces in unit.json identifiers", () => {
    expect(expandBraces("stdc_bit_floor{,_uc,_us}")).toEqual([
      "stdc_bit_floor",
      "stdc_bit_floor_uc",
      "stdc_bit_floor_us",
    ]);
    expect(expandBraces("INT{8,16}_{MAX,WIDTH}")).toEqual([
      "INT8_MAX",
      "INT8_WIDTH",
      "INT16_MAX",
      "INT16_WIDTH",
    ]);
  });

  it("knows which identifiers are reserved in every context (7.1.3)", () => {
    expect(["__x", "_X", "__STDC_VERSION_STDBIT_H__"].every(isReserved)).toBe(true);
    expect(["_x", "x", "value", "size_t"].some(isReserved)).toBe(false);
  });

  it("finds the identifiers a macro could replace, skipping comments, strings and ## operands", () => {
    const found = identifiersIn(
      '/* value */ #include <stdint.h>\n#define f(__v) __v##_uc\nint g(int value); // n\nconst char *s = "text";',
    );
    expect([...found].sort()).toEqual([
      "__v",
      "char",
      "const",
      "define",
      "f",
      "g",
      "int",
      "s",
      "value",
    ]);
  });
});

describe("overlay headers", () => {
  it("wrap an extended header and include each unit's additions in unit order", () => {
    const files = overlayHeaders([
      fakeUnit("a", { extends: new Map([["string.h", "/* a */"]]) }),
      fakeUnit("b", { extends: new Map([["string.h", "/* b */"]]) }),
    ]);
    const wrapper = text(files.get("c23-compat/include/string.h"));
    expect(wrapper).toContain("#include_next <string.h>");
    expect(wrapper.indexOf("__klisson_c23compat/a/string.h")).toBeLessThan(
      wrapper.indexOf("__klisson_c23compat/b/string.h"),
    );
    expect(text(files.get("c23-compat/include/__klisson_c23compat/b/string.h"))).toBe("/* b */");
  });

  it("only add declarations for C23 and later", () => {
    const files = overlayHeaders([fakeUnit("a", { extends: new Map([["time.h", ""]]) })]);
    expect(text(files.get("c23-compat/include/time.h"))).toMatch(
      /#if defined\(__STDC_VERSION__\) && __STDC_VERSION__ >= 202311L\n#include <__klisson_c23compat\/a\/time\.h>\n#endif/,
    );
  });

  it("refuse a header that two units both create, or that one creates and another extends", () => {
    const creates = fakeUnit("a", { headers: new Map([["stdbit.h", ""]]) });
    expect(() =>
      overlayHeaders([creates, fakeUnit("b", { headers: new Map([["stdbit.h", ""]]) })]),
    ).toThrow(/both a and b/);
    expect(() =>
      overlayHeaders([creates, fakeUnit("b", { extends: new Map([["stdbit.h", ""]]) })]),
    ).toThrow(/both new \(a\) and extended/);
  });
});
