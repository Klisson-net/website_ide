// Fast checks of the C23 language catalogue (language.ts) and of the Annex M.2
// map (annex-m.ts). `pnpm labs` compiles the probes of unsupported features.
import { describe, expect, it } from "vitest";
import { ANNEX_M2 } from "../annex-m.ts";
import { INVENTORY } from "../inventory.ts";
import { FEATURE_GROUPS, LANGUAGE_FEATURES } from "../language.ts";

const features = new Map(LANGUAGE_FEATURES.map((feature) => [feature.id, feature]));
const items = new Set(INVENTORY.map((item) => item.id));

describe("language features", () => {
  it("have unique IDs in lowercase words joined by hyphens", () => {
    expect(features.size).toBe(LANGUAGE_FEATURES.length);
    for (const feature of LANGUAGE_FEATURES) {
      expect(feature.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("each name a group, a C23 clause and the papers that brought them", () => {
    for (const feature of LANGUAGE_FEATURES) {
      expect(Object.keys(FEATURE_GROUPS), feature.id).toContain(feature.group);
      expect(feature.title, feature.id).not.toBe("");
      // A clause such as 6.7.13.5, or an annex such as H.2.
      expect(feature.clause, feature.id).toMatch(/^([1-7]|[A-M])(\.[0-9]+)*$/);
      for (const paper of feature.papers) {
        expect(paper, feature.id).toMatch(/^(N[0-9]{4}|TS 18661-[1-5])$/);
      }
    }
  });

  it("are listed group by group, in the order of FEATURE_GROUPS", () => {
    const order = Object.keys(FEATURE_GROUPS);
    const groups = LANGUAGE_FEATURES.map((feature) => order.indexOf(feature.group));
    expect(groups).toEqual([...groups].sort((a, b) => a - b));
  });

  it("give each unsupported feature a reason and a probe that uses it", () => {
    const unsupported = LANGUAGE_FEATURES.filter((f) => f.support.status === "unsupported");
    expect(unsupported.length).toBeGreaterThan(0);
    for (const { id, support } of unsupported) {
      if (support.status !== "unsupported") continue;
      expect(support.reason, id).toMatch(/\S.*\.$/);
      expect(support.probe, id).toMatch(/\bint main\(void\)/);
      expect(support.probe, id).toMatch(/\n$/);
      expect(support.expect, id).not.toBe("");
    }
  });
});

describe("Annex M.2", () => {
  it("lists the 54 changes of the annex, the ISO/IEC 60559 one in its 5 parts", () => {
    expect(ANNEX_M2).toHaveLength(54 - 1 + 5);
    expect(new Set(ANNEX_M2.map((entry) => entry.change)).size).toBe(ANNEX_M2.length);
  });

  it("maps each change to features or library items, or says why no lab shows it", () => {
    for (const entry of ANNEX_M2) {
      const covered = (entry.language?.length ?? 0) + (entry.library?.length ?? 0);
      if (entry.noLab === undefined) {
        expect(covered, entry.change).toBeGreaterThan(0);
      } else {
        expect(covered, entry.change).toBe(0);
        expect(entry.noLab, entry.change).toMatch(/\S.*\.$/);
      }
    }
  });

  it("names only features of language.ts and items of inventory.ts", () => {
    for (const entry of ANNEX_M2) {
      expect(
        (entry.language ?? []).filter((id) => !features.has(id)),
        entry.change,
      ).toEqual([]);
      expect(
        (entry.library ?? []).filter((id) => !items.has(id)),
        entry.change,
      ).toEqual([]);
    }
  });
});
