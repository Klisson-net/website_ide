/*
 * UTF-8 through the platform's TextEncoder and TextDecoder. Every target (browsers, workers,
 * Node.js and the desktop webview) has them, but they are not part of ECMAScript, so this package's
 * ES2023-only type library does not declare them. They are typed here, locally, rather than with a
 * global declaration that would clash with the DOM library of the packages that import this one.
 */

interface Utf8Encoder {
  encode(input: string): Uint8Array;
}

interface Utf8Decoder {
  decode(input: Uint8Array): string;
}

interface TextCodecs {
  readonly TextEncoder: new () => Utf8Encoder;
  readonly TextDecoder: new (label: "utf-8", options: { fatal: boolean }) => Utf8Decoder;
}

const codecs = globalThis as unknown as TextCodecs;
const encoder = new codecs.TextEncoder();
// `fatal` rejects malformed bytes instead of replacing them with U+FFFD, which would change the
// record silently on its next save. The decoder also removes a leading byte-order mark.
const decoder = new codecs.TextDecoder("utf-8", { fatal: true });

export function encodeUtf8(text: string): Uint8Array {
  return encoder.encode(text);
}

/** Decodes UTF-8, or returns `undefined` if the bytes are not valid UTF-8. */
export function decodeUtf8(bytes: Uint8Array): string | undefined {
  try {
    return decoder.decode(bytes);
  } catch {
    return undefined;
  }
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) {
      return false;
    }
  }
  return true;
}
