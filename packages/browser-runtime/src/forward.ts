/**
 * How the runner worker sends a program's output to the page while the
 * program runs (WEB-07).
 *
 * A WebAssembly program runs without giving its worker's event loop a turn,
 * so the worker cannot use a timer to send output later: it can only post
 * from inside a write. Output held back for later is lost if the program then
 * runs on silently and is stopped, which is exactly when a learner needs to
 * see how far it got. So the forwarder posts every write at once, up to a
 * number of posts per run, and only then starts grouping writes, to bound
 * the cost for a program that writes in a tight loop.
 *
 * Measured in Chromium, Firefox and WebKit (Playwright engines, December
 * 2026): one post costs the worker 3 to 6 µs, so the default of 10,000
 * immediate posts adds at most about 60 ms to a run.
 */
import type { OutputChunk, StreamCounts } from "./streams.ts";

/** A batch of output: kept chunks in order, and the counts after the last write. */
export interface OutputBatch {
  readonly chunks: readonly OutputChunk[];
  readonly counts: StreamCounts;
}

export interface ForwardPolicy {
  /** Posts that carry output and are sent at once; later writes are grouped. */
  readonly immediatePosts: number;
  /** Once grouping, post when this many milliseconds passed since the last post... */
  readonly intervalMs: number;
  /** ...or when this many bytes are waiting. */
  readonly maxPendingBytes: number;
}

export const DEFAULT_FORWARD_POLICY: ForwardPolicy = Object.freeze({
  immediatePosts: 10_000,
  // About one frame: grouped output still appears smoothly.
  intervalMs: 16,
  maxPendingBytes: 64 * 1024,
});

/**
 * Collects writes from an OutputCapture listener and posts them as batches.
 * `flush` posts what is left; the worker calls it before reporting how the
 * program ended, so the page has all the kept output by then.
 */
export class OutputForwarder {
  readonly #post: (batch: OutputBatch) => void;
  readonly #now: () => number;
  readonly #policy: ForwardPolicy;
  #pending: OutputChunk[] = [];
  #pendingBytes = 0;
  /** The counts not yet posted, or null when the page has the latest. */
  #counts: StreamCounts | null = null;
  #outputPosts = 0;
  #lastPost = Number.NEGATIVE_INFINITY;

  constructor(
    post: (batch: OutputBatch) => void,
    now: () => number = () => performance.now(),
    policy: ForwardPolicy = DEFAULT_FORWARD_POLICY,
  ) {
    this.#post = post;
    this.#now = now;
    this.#policy = policy;
  }

  /** How many batches carried output so far. */
  get outputPosts(): number {
    return this.#outputPosts;
  }

  /**
   * One write: its kept part, or null when it was past the stream's limit,
   * with the counts after it. A write past the limit has nothing to show, so
   * its counts are posted only when the interval has passed.
   */
  readonly write = (chunk: OutputChunk | null, counts: StreamCounts): void => {
    this.#counts = counts;
    if (chunk !== null) {
      this.#pending.push(chunk);
      this.#pendingBytes += chunk.bytes.length;
    }
    const now = this.#now();
    const immediate = chunk !== null && this.#outputPosts < this.#policy.immediatePosts;
    if (
      immediate ||
      now - this.#lastPost >= this.#policy.intervalMs ||
      this.#pendingBytes >= this.#policy.maxPendingBytes
    ) {
      this.#send(now);
    }
  };

  /** Posts whatever is waiting, if anything. */
  flush(): void {
    this.#send(this.#now());
  }

  #send(now: number): void {
    if (this.#counts === null) return;
    const chunks = this.#pending;
    if (chunks.length > 0) this.#outputPosts += 1;
    this.#post({ chunks, counts: this.#counts });
    this.#pending = [];
    this.#pendingBytes = 0;
    this.#counts = null;
    this.#lastPost = now;
  }
}

/**
 * Before postMessage, make one buffer per uninterrupted run of a stream.
 * Otherwise a batch of short lines can clone thousands of typed arrays and
 * the page decodes each one separately. Work only on this ready batch, so
 * even a program that stops writing keeps the same delivery schedule.
 */
export function chunksForPage(chunks: readonly OutputChunk[]): readonly OutputChunk[] {
  if (chunks.length < 2) return chunks;
  const grouped: OutputChunk[] = [];
  const run: OutputChunk[] = [];
  let size = 0;
  const flush = (): void => {
    const first = run[0];
    if (first === undefined) return;
    if (run.length === 1) {
      grouped.push(first);
    } else {
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const part of run) {
        bytes.set(part.bytes, offset);
        offset += part.bytes.length;
      }
      grouped.push({ stream: first.stream, bytes });
    }
    run.length = 0;
    size = 0;
  };
  for (const chunk of chunks) {
    if (run.length > 0 && run[0]?.stream !== chunk.stream) flush();
    run.push(chunk);
    size += chunk.bytes.length;
  }
  flush();
  return grouped;
}
