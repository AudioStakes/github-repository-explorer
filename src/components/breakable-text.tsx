import { Fragment } from "react";

const graphemes = new Intl.Segmenter("ja", { granularity: "grapheme" });

// Break only inside words so selection keeps normal whitespace boundaries.
export function BreakableText({ children }: { children: string }) {
  return (
    <span>
      {Array.from(graphemes.segment(children)).map(({ segment, index }, position, segments) => (
        <Fragment key={index}>
          {position > 0 && !/\s/u.test((segments[position - 1]?.segment ?? "") + segment) && (
            <wbr />
          )}
          {segment}
        </Fragment>
      ))}
    </span>
  );
}
