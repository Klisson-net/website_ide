/**
 * Helpers for the Markdown files that the scripts generate: INVENTORY.md
 * (`pnpm check --markdown`) and labs/COVERAGE.md (`pnpm labs --markdown`).
 */

/**
 * Text shown verbatim, also inside a table cell: escapes Markdown punctuation,
 * such as the underscores in __STDC_* or a `|`.
 */
export const markdownText = (value: string): string =>
  value.replace(/[\\`*_<>|[\]]/g, (char) => `\\${char}`);
