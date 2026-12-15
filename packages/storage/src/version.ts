declare const versionBrand: unique symbol;

/**
 * A Klisson release version in Semantic Versioning 2.0 form, such as `0.4.0` or `1.0.0-beta.2`.
 * Each record keeps the version that last wrote it, so that a message can say which release is
 * needed to open a record from a newer one, and a bug report can tell which release wrote bad data.
 */
export type KlissonVersion = string & { readonly [versionBrand]: true };

/** Longest version string accepted: enough for any real release, small enough to show. */
export const MAX_VERSION_LENGTH = 64;

const NUMBER = "(?:0|[1-9][0-9]*)";
const IDENTIFIERS = "[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*";
const VERSION_PATTERN = new RegExp(
  `^${NUMBER}\\.${NUMBER}\\.${NUMBER}(?:-${IDENTIFIERS})?(?:\\+${IDENTIFIERS})?$`,
);

export function isKlissonVersion(value: unknown): value is KlissonVersion {
  return (
    typeof value === "string" && value.length <= MAX_VERSION_LENGTH && VERSION_PATTERN.test(value)
  );
}
