import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { outputBlocks, type OutputBlock, type OutputSegment } from "./run-view";

/**
 * The program's output, standard error set apart by its style, in a box that
 * scrolls. A stand-in until the terminal (IDE-20, WEB-14).
 *
 * The text is drawn as blocks of whole lines that the browser does not lay
 * out while they are out of sight (`content-visibility: auto` in app.css), so
 * the page stays responsive with a megabyte of output. While the box is
 * scrolled to its end, new output keeps it there, as a terminal does.
 */
export const OutputView = memo(function OutputView({
  segments,
}: {
  readonly segments: readonly OutputSegment[];
}) {
  const box = useRef<HTMLPreElement>(null);
  /** Whether the person left the box scrolled to its end. */
  const atEnd = useRef(true);
  const blocks = useMemo(() => outputBlocks(segments), [segments]);

  useLayoutEffect(() => {
    const element = box.current;
    if (element !== null && atEnd.current) element.scrollTop = element.scrollHeight;
  }, [segments]);

  return (
    <pre
      ref={box}
      className="output"
      dir="ltr"
      // A scrolling box must be reachable with the keyboard to be scrolled with it.
      tabIndex={0}
      role="group"
      aria-labelledby="output-title"
      onScroll={(event) => {
        const element = event.currentTarget;
        atEnd.current = element.scrollTop + element.clientHeight >= element.scrollHeight - 4;
      }}
    >
      {blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </pre>
  );
});

const sameBlock = (a: OutputBlock, b: OutputBlock): boolean =>
  a.segments.length === b.segments.length &&
  a.segments.every(
    (segment, index) =>
      segment.stream === b.segments[index]?.stream && segment.text === b.segments[index].text,
  );

/** One block; redrawn only when its text changes, which for all but the last is never. */
const Block = memo(
  function Block({ block }: { readonly block: OutputBlock }) {
    return (
      <span className="block">
        {block.segments.map((segment, part) => (
          <span key={part} className={segment.stream}>
            {segment.text}
          </span>
        ))}
      </span>
    );
  },
  (before, after) => sameBlock(before.block, after.block),
);
