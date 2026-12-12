// The runner worker's output forwarding policy, with a clock the test moves.
import { describe, expect, it } from "vitest";
import {
  chunksForPage,
  OutputForwarder,
  type ForwardPolicy,
  type OutputBatch,
} from "../src/forward.ts";
import type { OutputChunk, StreamCounts } from "../src/streams.ts";
import { bytes } from "./helpers.ts";

const chunk = (text: string): OutputChunk => ({ stream: "stdout", bytes: bytes(text) });
const counts = (written: number, kept = written): StreamCounts => ({
  stdout: { written, kept },
  stderr: { written: 0, kept: 0 },
});
const policy: ForwardPolicy = { immediatePosts: 2, intervalMs: 16, maxPendingBytes: 10 };

function setup(options: ForwardPolicy = policy) {
  const posts: { at: number; texts: string[]; written: number }[] = [];
  let now = 1000;
  const forwarder = new OutputForwarder(
    (batch: OutputBatch) =>
      posts.push({
        at: now,
        texts: batch.chunks.map((c) => new TextDecoder().decode(c.bytes)),
        written: batch.counts.stdout.written,
      }),
    () => now,
    options,
  );
  return {
    forwarder,
    posts,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("OutputForwarder", () => {
  it("posts each write at once, so output is not held back by a program that then runs on", () => {
    const { forwarder, posts } = setup();

    forwarder.write(chunk("a"), counts(1));
    forwarder.write(chunk("b"), counts(2));

    expect(posts).toEqual([
      { at: 1000, texts: ["a"], written: 1 },
      { at: 1000, texts: ["b"], written: 2 },
    ]);
    expect(forwarder.outputPosts).toBe(2);
  });

  it("groups writes after the immediate posts, posting once the interval has passed", () => {
    const { forwarder, posts, advance } = setup();
    forwarder.write(chunk("a"), counts(1));
    forwarder.write(chunk("b"), counts(2));

    forwarder.write(chunk("c"), counts(3));
    advance(10);
    forwarder.write(chunk("d"), counts(4));
    advance(6);
    forwarder.write(chunk("e"), counts(5));

    expect(posts.slice(2)).toEqual([{ at: 1016, texts: ["c", "d", "e"], written: 5 }]);
  });

  it("posts a group early once enough bytes are waiting", () => {
    const { forwarder, posts } = setup({ ...policy, immediatePosts: 0 });
    forwarder.write(chunk("first"), counts(5));

    forwarder.write(chunk("12345"), counts(10));
    forwarder.write(chunk("67890"), counts(15));

    expect(posts.map((post) => post.texts)).toEqual([["first"], ["12345", "67890"]]);
  });

  it("posts the counts of writes past the limit no more often than the interval", () => {
    const { forwarder, posts, advance } = setup();
    forwarder.write(chunk("a"), counts(1));

    forwarder.write(null, counts(2, 1));
    forwarder.write(null, counts(3, 1));
    advance(16);
    forwarder.write(null, counts(4, 1));

    expect(posts).toEqual([
      { at: 1000, texts: ["a"], written: 1 },
      { at: 1016, texts: [], written: 4 },
    ]);
    // Counts-only posts do not use up the immediate posts.
    expect(forwarder.outputPosts).toBe(1);
  });

  it("flushes what is waiting, and nothing when nothing is", () => {
    const { forwarder, posts } = setup({ ...policy, immediatePosts: 0 });
    forwarder.flush();
    expect(posts).toEqual([]);

    forwarder.write(chunk("a"), counts(1));
    forwarder.write(chunk("b"), counts(2));
    forwarder.flush();
    forwarder.flush();

    expect(posts.map((post) => post.texts)).toEqual([["a"], ["b"]]);
  });

  it("keeps every chunk, in order, across immediate and grouped posts", () => {
    const { forwarder, posts, advance } = setup();
    const written = Array.from({ length: 50 }, (_, i) => String(i));

    written.forEach((text, i) => {
      forwarder.write(chunk(text), counts(i + 1));
      advance(i % 7);
    });
    forwarder.flush();

    expect(posts.flatMap((post) => post.texts)).toEqual(written);
    expect(posts.at(-1)?.written).toBe(50);
  });
});

describe("chunksForPage", () => {
  it("leaves counts-only and immediate messages alone", () => {
    const empty: OutputChunk[] = [];
    const immediate = [chunk("first line\n")];
    expect(chunksForPage(empty)).toBe(empty);
    expect(chunksForPage(immediate)).toBe(immediate);
  });

  it("compacts thousands of short lines into one buffer before posting", () => {
    const writes = Array.from({ length: 6553 }, () => chunk("000000001\n"));
    const sent = chunksForPage(writes);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.stream).toBe("stdout");
    expect(new TextDecoder().decode(sent[0]?.bytes)).toBe("000000001\n".repeat(6553));
  });

  it("preserves raw bytes, subarray bounds and every stream change", () => {
    const data = new Uint8Array([0, 0xf0, 0x9f, 0x9a, 0x80, 0]);
    const writes: OutputChunk[] = [
      { stream: "stdout", bytes: data.subarray(1, 3) },
      { stream: "stdout", bytes: data.subarray(3, 5) },
      { stream: "stderr", bytes: new Uint8Array([0xff]) },
      { stream: "stderr", bytes: new Uint8Array([0, 0x80]) },
      chunk("last"),
    ];
    expect(chunksForPage(writes)).toEqual([
      chunk("🚀"),
      { stream: "stderr", bytes: new Uint8Array([0xff, 0, 0x80]) },
      chunk("last"),
    ]);
    expect(writes[0]?.bytes).toEqual(new Uint8Array([0xf0, 0x9f]));
  });
});
