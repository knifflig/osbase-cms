import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// A page's title and its description, each in a box of its own that does not depend on the text, so the
// body below starts at the same height on every page of a kind (the fit-rows utility in
// app/globals.css): a text starts as one row at full size and shrinks to fill two rows, then three, in
// the same box. The title's box holds two rows of its smallest size; a title too long even for that takes
// more room, it is never cut. The description's box holds three rows of small text; past them it is cut
// with an ellipsis. A missing description leaves its box empty.

const chars = (text: string) => ({ "--chars": Math.max([...text].length, 1) }) as CSSProperties;

const titles = {
  // homes: display size, down to the size of a page title
  display:
    "[--fit-box:calc(2*var(--fit-leading)*var(--text-2xl))] [--fit-leading:1.05] [--fit-min:var(--text-2xl)] [--fit-size:var(--text-display)] tracking-[-0.035em]",
  // posts, pages, overviews
  page: "[--fit-box:calc(2*var(--fit-leading)*var(--text-lg))] [--fit-leading:1.15] [--fit-min:var(--text-lg)] [--fit-size:var(--text-2xl)] tracking-tight",
};

export function FitTitle({
  text,
  size = "page",
  className,
}: {
  text: string;
  size?: keyof typeof titles;
  /** the wrapper's (its place in the page grid) */
  className?: string;
}) {
  return (
    <div className={cn("@container", className)}>
      <h1 className={cn("fit-rows font-semibold text-balance", titles[size])} style={chars(text)}>
        {text}
      </h1>
    </div>
  );
}

export function FitDescription({ text, className }: { text?: string | null; className?: string }) {
  return (
    // the measure is set on the wrapper, in the description's own size, so 100cqi is the line's length;
    // the box (three rows of small text) is set there too, for the text and for the empty space alike
    <div
      data-slot="description"
      className={cn(
        "@container max-w-(--measure) text-lg [--fit-box:calc(3*var(--fit-leading)*var(--text-sm))] [--fit-leading:1.35]",
        className,
      )}
    >
      {text ? (
        <p
          className="line-clamp-3 h-(--fit-box) fit-rows text-muted-foreground [--fit-min:var(--text-sm)] [--fit-size:var(--text-lg)]"
          style={chars(text)}
        >
          {text}
        </p>
      ) : (
        <div aria-hidden="true" className="h-(--fit-box)" />
      )}
    </div>
  );
}
