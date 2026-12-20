import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// A page's title and its description, each in a space of its own that does not depend on the text, so
// the body below starts at the same height on every page of a kind (the fit-text utility in
// app/globals.css): the title gets two lines, the description three. Longer text shrinks to fit, the
// description no smaller than body text; a short or missing description leaves its space empty.

const chars = (text: string) => ({ "--chars": Math.max([...text].length, 1) }) as CSSProperties;

const titles = {
  // homes: display size, down to the size of a page title
  display:
    "[--fit-leading:1.05] [--fit-lines:2] [--fit-min:var(--text-2xl)] [--fit-size:var(--text-display)] tracking-[-0.035em]",
  // posts, pages, overviews
  page: "[--fit-leading:1.2] [--fit-lines:2] [--fit-min:var(--text-lg)] [--fit-size:var(--text-2xl)] tracking-tight",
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
      <h1 className={cn("fit-text font-semibold text-balance", titles[size])} style={chars(text)}>
        {text}
      </h1>
    </div>
  );
}

export function FitDescription({ text, className }: { text?: string | null; className?: string }) {
  return (
    // the measure is set on the wrapper, in the description's own size, so 100cqi is the line's length
    <div className={cn("@container max-w-(--measure) text-lg", className)}>
      {text ? (
        <p
          className="fit-text text-muted-foreground [--fit-leading:1.5] [--fit-lines:3] [--fit-min:var(--text-base)] [--fit-size:var(--text-lg)]"
          style={chars(text)}
        >
          {text}
        </p>
      ) : (
        <div aria-hidden="true" className="h-[calc(3*1.5*var(--text-lg))]" />
      )}
    </div>
  );
}
