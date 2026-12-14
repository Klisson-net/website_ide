/**
 * What the labs cover. REL-12 asks for a lab for every C23 addition: each
 * language feature of language.ts that the pinned Clang supports, and each
 * library item of inventory.ts that the pinned toolchain or a unit provides.
 * The other features and items are listed with the reason that no lab shows
 * them: the pinned Clang lacks the feature (language.ts says why), the item
 * waits for a unit (the task planned for it), or C23 makes it optional.
 *
 * `pnpm test` and `pnpm labs` check the rule, and `pnpm labs --markdown`
 * prints the whole list, labs/COVERAGE.md.
 */
import { ANNEX_M2 } from "../annex-m.ts";
import { INVENTORY, isOptional, type InventoryItem } from "../inventory.ts";
import { FEATURE_GROUPS, LANGUAGE_FEATURES, type LanguageFeature } from "../language.ts";
import type { Lab } from "./load-labs.ts";
import { markdownText } from "./markdown.ts";
import type { Unit } from "./units.ts";

export interface FeatureCoverage {
  readonly feature: LanguageFeature;
  /** The labs that show it, in the order of loadLabs. */
  readonly labs: readonly Lab[];
}

/**
 * What provides an item to a C23 program built with the overlay: a unit,
 * the pinned toolchain (its C library or the compiler's headers), or nothing
 * yet. A unit counts first, as its definition is the one the program gets.
 */
export type ItemSource = { readonly unit: string } | "toolchain" | null;

export interface ItemCoverage {
  readonly item: InventoryItem;
  readonly source: ItemSource;
  /** The labs that show it, in the order of loadLabs. */
  readonly labs: readonly Lab[];
}

export interface Coverage {
  readonly labs: readonly Lab[];
  /** Every feature of language.ts, in its order. */
  readonly language: readonly FeatureCoverage[];
  /** Every item of inventory.ts, in its order. */
  readonly library: readonly ItemCoverage[];
  /** Each broken rule, in a sentence; empty when the labs cover everything. */
  readonly problems: readonly string[];
}

/** Matches the labs with the features and items they show, and checks the rule. */
export function labCoverage(labs: readonly Lab[], units: readonly Unit[]): Coverage {
  const problems: string[] = [];
  const unitOf = new Map<string, string>();
  for (const unit of units) for (const id of unit.provides) unitOf.set(id, unit.id);
  const sourceOf = (item: InventoryItem): ItemSource => {
    const unit = unitOf.get(item.id);
    if (unit !== undefined) return { unit };
    return item.upstream === "provided" ? "toolchain" : null;
  };
  const features = new Map(LANGUAGE_FEATURES.map((feature) => [feature.id, feature]));
  const items = new Map(INVENTORY.map((item) => [item.id, item]));

  for (const lab of labs) {
    const where = `labs/${lab.kind}/${lab.id}`;
    for (const id of lab.language) {
      const feature = features.get(id);
      if (feature === undefined) {
        problems.push(`${where}: language.ts has no feature "${id}".`);
      } else if (feature.support.status !== "supported") {
        problems.push(`${where}: shows "${id}", which language.ts marks unsupported.`);
      }
    }
    for (const id of lab.library) {
      const item = items.get(id);
      if (item === undefined) {
        problems.push(`${where}: inventory.ts has no item "${id}".`);
      } else if (sourceOf(item) === null) {
        problems.push(
          `${where}: shows "${id}", which neither the pinned toolchain nor a unit provides.`,
        );
      }
    }
  }

  const language = LANGUAGE_FEATURES.map((feature) => {
    const shown = labs.filter((lab) => lab.language.includes(feature.id));
    if (feature.support.status === "supported" && shown.length === 0) {
      problems.push(`language.ts: no lab shows "${feature.id}", which the pinned Clang supports.`);
    }
    return { feature, labs: shown };
  });
  const library = INVENTORY.map((item) => {
    const source = sourceOf(item);
    const shown = labs.filter((lab) => lab.library.includes(item.id));
    if (source !== null && shown.length === 0) {
      const provider = source === "toolchain" ? "the pinned toolchain" : `unit ${source.unit}`;
      problems.push(`inventory.ts: no lab shows "${item.id}", which ${provider} provides.`);
    }
    return { item, source, labs: shown };
  });
  return { labs, language, library, problems };
}

const labLinks = (labs: readonly Lab[]): string =>
  labs.map((lab) => `[${lab.id}](${lab.kind}/${lab.id})`).join(", ");

/** Why no lab shows an item that nothing provides, in a few words. */
const itemGap = (item: InventoryItem): string =>
  isOptional(item)
    ? "optional, not provided"
    : `not yet${item.plan === undefined ? "" : ` (${item.plan})`}`;

const UNSUPPORTED = "not supported by the pinned Clang";

/** "Not yet (REL-01d): a; b. Optional, not provided: c." from [reason, name] pairs. */
function gapList(gaps: readonly (readonly [string, string])[]): string {
  const byReason = new Map<string, string[]>();
  for (const [reason, name] of gaps) byReason.set(reason, [...(byReason.get(reason) ?? []), name]);
  return [...byReason]
    .map(
      ([reason, names]) =>
        `${reason.charAt(0).toUpperCase()}${reason.slice(1)}: ${names.join("; ")}.`,
    )
    .join(" ");
}

/** labs/COVERAGE.md: every feature and item, with its labs or why none shows it. */
export function coverageMarkdown(coverage: Coverage): string {
  const { labs, language, library } = coverage;
  const count = (list: readonly unknown[]): string => String(list.length);
  const shownFeatures = language.filter((entry) => entry.labs.length > 0);
  const unsupported = language.filter((entry) => entry.feature.support.status !== "supported");
  const shownItems = library.filter((entry) => entry.labs.length > 0);
  const waiting = library.filter((entry) => entry.source === null && !isOptional(entry.item));
  const optional = library.filter((entry) => entry.source === null && isOptional(entry.item));
  const plans = [...new Set(waiting.flatMap((entry) => entry.item.plan ?? []))];

  const featureSections = Object.entries(FEATURE_GROUPS).flatMap(([group, heading]) => [
    `### ${heading}`,
    "",
    "| Feature | Clause | Labs | Notes |",
    "| --- | --- | --- | --- |",
    ...language
      .filter((entry) => entry.feature.group === group)
      .map(({ feature, labs: shown }) => {
        const { support } = feature;
        const cell = support.status === "supported" ? labLinks(shown) : `none: ${UNSUPPORTED}`;
        const note = support.status === "supported" ? (support.note ?? "") : support.reason;
        return `| ${markdownText(feature.title)} | ${feature.clause} | ${cell} | ${markdownText(note)} |`;
      }),
    "",
  ]);

  const headers = [...new Set(library.map((entry) => entry.item.header))];
  const itemSections = headers.flatMap((header) => [
    `### \`<${header}>\``,
    "",
    "| Item | Clause | Provided by | Labs | Notes |",
    "| --- | --- | --- | --- | --- |",
    ...library
      .filter((entry) => entry.item.header === header)
      .map(({ item, source, labs: shown }) => {
        const provider =
          source === null
            ? itemGap(item)
            : source === "toolchain"
              ? "toolchain"
              : `unit [${source.unit}](../units/${source.unit})`;
        const cell = shown.length > 0 ? labLinks(shown) : "none";
        return `| ${markdownText(item.id)} | ${item.clause} | ${provider} | ${cell} | ${markdownText(item.note ?? "")} |`;
      }),
    "",
  ]);

  const features = new Map(language.map((entry) => [entry.feature.id, entry]));
  const items = new Map(library.map((entry) => [entry.item.id, entry]));
  const annex = ANNEX_M2.map((change) => {
    const parts = [
      ...(change.language ?? []).map((id) => features.get(id)),
      ...(change.library ?? []).map((id) => items.get(id)),
    ];
    const shownBy = new Set(parts.flatMap((part) => part?.labs ?? []));
    const gaps = parts.flatMap((part): (readonly [string, string])[] => {
      if (part === undefined || part.labs.length > 0) return [];
      return "feature" in part
        ? [[UNSUPPORTED, part.feature.id]]
        : [[itemGap(part.item), part.item.id]];
    });
    return {
      change,
      shown: labs.filter((lab) => shownBy.has(lab)),
      notShown: change.noLab ?? gapList(gaps),
    };
  });
  const annexRows = annex.map(
    ({ change, shown, notShown }) =>
      `| ${markdownText(change.change)} | ${labLinks(shown)} | ${markdownText(notShown)} |`,
  );
  const annexShown = annex.filter((entry) => entry.shown.length > 0);
  const noProgram = ANNEX_M2.filter((change) => change.noLab !== undefined);
  const annexWaiting = annex.length - annexShown.length - noProgram.length;

  const lines = [
    "# C23 labs coverage",
    "",
    "Generated by `pnpm labs --markdown > labs/COVERAGE.md` in `packages/c23-compat`. Do not edit by hand.",
    "",
    "Which [labs](README.md) show each C23 addition: every feature of the language that [language.ts](../language.ts) lists, and every item of the library that [inventory.ts](../inventory.ts) lists. Each feature that the pinned Clang supports, and each item that the pinned toolchain or a [unit](../units) of the overlay provides, has at least one lab: `pnpm test` and `pnpm labs` fail otherwise. The others are listed with the reason that no lab shows them. [INVENTORY.md](../INVENTORY.md) names the pinned toolchain.",
    "",
    `- **Labs:** ${count(labs)}, ${count(labs.filter((lab) => lab.kind === "language"))} of the language and ${count(labs.filter((lab) => lab.kind === "library"))} of the library.`,
    `- **Language features:** ${count(shownFeatures)} of ${count(language)} have labs. ${count(unsupported)} are not supported by the pinned Clang.`,
    `- **Library items:** ${count(shownItems)} of ${count(library)} have labs. ${count(waiting)} are not provided yet (planned: ${plans.join(", ") || "none"}), and ${count(optional)} are optional in C23 and not provided.`,
    `- **Annex M.2:** ${count(annexShown)} of the ${count(ANNEX_M2)} changes that the annex lists have labs, for all or part of the change. ${String(annexWaiting)} wait for features or items that the toolchain lacks, and ${count(noProgram)} are changes that no program can show.`,
    "",
    "## Language features",
    "",
    ...featureSections,
    "## Library items",
    "",
    "**Provided by:** a unit of the overlay; the pinned toolchain, which is its C library or the compiler's headers; or nothing yet, with the task planned to add it.",
    "",
    ...itemSections,
    "## Annex M.2",
    "",
    "Annex M.2 of C23 lists the major changes of the edition. [annex-m.ts](../annex-m.ts) splits each one into the features and items above, so that the standard's own list shows what the labs cover.",
    "",
    "| Change | Labs | Not shown |",
    "| --- | --- | --- |",
    ...annexRows,
  ];
  return `${lines.join("\n")}\n`;
}
