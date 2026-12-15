import { describe, expect, it } from "vitest";
import { defineStoreInventory, KLISSON_STORES, type StoreDescriptor } from "../src/index";
import { inventory } from "./helpers";

const notes: StoreDescriptor = {
  id: "ide.notes",
  name: "klisson-notes",
  location: "indexeddb",
  content: "user-data",
  scope: "profile",
  retention: "until-erased",
  kinds: ["ide.note"],
  opaqueBytes: false,
};

const problemsOf = (stores: StoreDescriptor[]): string[] => {
  try {
    defineStoreInventory(stores);
  } catch (error) {
    expect(error).toMatchObject({ code: "invalid-inventory" });
    return (error as Error).message.split("\n- ").slice(1);
  }
  return [];
};

describe("store inventory", () => {
  it("lists each store with its location, content, scope and retention", () => {
    expect(inventory.get("test.notes")).toMatchObject({
      location: "indexeddb",
      content: "user-data",
      scope: "profile",
      retention: "until-erased",
    });
    expect(inventory.storeOf("test.note")?.id).toBe("test.notes");
    expect(inventory.storeOf("test.missing")).toBeUndefined();
  });

  it("rejects a store that is not registered", () => {
    expect(() => inventory.require("ide.drafts")).toThrow(
      expect.objectContaining({ code: "unregistered-store" }),
    );
    expect(inventory.get("ide.drafts")).toBeUndefined();
  });

  it("is frozen, so that code cannot register a store after the fact", () => {
    expect(Object.isFrozen(inventory.stores)).toBe(true);
    expect(Object.isFrozen(inventory.stores[0])).toBe(true);
    expect(Object.isFrozen(inventory.stores[0]?.kinds)).toBe(true);
  });

  it("accepts a valid entry", () => {
    expect(problemsOf([notes])).toEqual([]);
  });

  it.each<[string, Partial<StoreDescriptor>, RegExp]>([
    ["an invalid ID", { id: "Notes" }, /ID must be dotted lowercase/],
    ["an empty name", { name: "" }, /name must start with "klisson"/],
    ["a name with spaces around it", { name: " klisson-notes" }, /name must start with "klisson"/],
    ["a name of another app", { name: "notes" }, /name must start with "klisson"/],
    ["a name with a path in it", { name: "klisson/../notes" }, /name must start with "klisson"/],
    ["an unknown location", { location: "cookies" as never }, /unknown location/],
    ["an unknown content", { content: "secrets" as never }, /unknown content/],
    ["an unknown scope", { scope: "school" as never }, /unknown scope/],
    ["an unknown retention", { retention: "forever" as never }, /unknown retention/],
    [
      "user data the browser may drop",
      { retention: "until-evicted" },
      /user data must never be dropped/,
    ],
    [
      "a memory store that outlives the session",
      { location: "memory" },
      /cannot outlive the session/,
    ],
    ["no records and no bytes", { kinds: [] }, /neither records nor bytes/],
    ["an invalid kind", { kinds: ["Note"] }, /not a valid kind ID/],
  ])("refuses an entry with %s", (_, change, problem) => {
    expect(problemsOf([{ ...notes, ...change }])).toEqual([expect.stringMatching(problem)]);
  });

  it("refuses two stores with one ID, one place or one kind, and reports them together", () => {
    const problems = problemsOf([
      notes,
      { ...notes, name: "klisson-other" },
      { ...notes, id: "ide.copy", kinds: ["ide.other"] },
      { ...notes, id: "ide.third", name: "klisson-third", kinds: ["ide.note"] },
    ]);

    expect(problems).toEqual([
      expect.stringMatching(/"ide.notes" is listed twice/),
      expect.stringMatching(/"ide.note" is in both "ide.notes" and "ide.notes"/),
      expect.stringMatching(/same indexeddb name as "ide.notes"/),
      expect.stringMatching(/"ide.note" is in both "ide.notes" and "ide.third"/),
    ]);
  });
});

describe("Klisson's data inventory", () => {
  it("lists the toolchain cache as a replaceable, device-wide cache", () => {
    expect(KLISSON_STORES.stores).toEqual([
      {
        id: "toolchain.bundles",
        name: "klisson-toolchain",
        location: "cache-storage",
        content: "cache",
        scope: "device",
        retention: "until-evicted",
        kinds: [],
        opaqueBytes: true,
      },
    ]);
  });

  it("never lets the browser or Klisson drop user data on its own", () => {
    for (const store of KLISSON_STORES.stores) {
      if (store.content === "user-data") {
        expect(store.retention, store.id).not.toBe("until-evicted");
      }
    }
  });
});
