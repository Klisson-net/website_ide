/** A value that survives `JSON.stringify` and `JSON.parse` unchanged. */
export type JsonValue =
  null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Deepest nesting accepted, so that a hostile record cannot exhaust the call stack. */
export const MAX_JSON_DEPTH = 64;

/**
 * Finds the first part of `value` that JSON cannot represent exactly: `undefined`, a function, a
 * symbol, a bigint, `NaN` or an infinity, an object that is not a plain object or array (a `Date`,
 * a `Map`, a typed array), an array with holes or a cycle. `JSON.stringify` would silently drop or
 * change these, so a body containing one would not read back as written.
 *
 * Returns a JSON Pointer (RFC 6901) to that part, or `undefined` when the whole value is JSON.
 */
export function findNonJson(value: unknown, pointer = "", depth = 0): string | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return undefined;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? undefined : pointer;
  }
  if (typeof value !== "object" || depth >= MAX_JSON_DEPTH) {
    return pointer;
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const at = `${pointer}/${String(index)}`;
      if (!(index in value)) {
        return at;
      }
      const found = findNonJson(value[index], at, depth + 1);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
  if (!isPlainObject(value)) {
    return pointer;
  }
  for (const key of Object.keys(value)) {
    const found = findNonJson(value[key], `${pointer}/${escapePointer(key)}`, depth + 1);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Escapes one reference token of a JSON Pointer (RFC 6901, section 3). */
export function escapePointer(token: string): string {
  return token.replaceAll("~", "~0").replaceAll("/", "~1");
}
