"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";

// A code block (Shiki's <pre>) with a button that copies its text. The button appears on hover and on
// keyboard focus; it says what it did for screen readers.
export function CodeBlock({
  labels,
  ...props
}: ComponentProps<"pre"> & { labels: { copy: string; copied: string } }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  return (
    <div className="group/code relative">
      <pre ref={ref} {...props} />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(ref.current?.innerText ?? "");
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // clipboard blocked: nothing to do
          }
        }}
        className="js-only absolute end-2 top-2 inline-flex size-8 items-center justify-center rounded-md border bg-background text-muted-foreground transition-opacity duration-(--duration-fast) group-hover/code:opacity-100 hover:text-foreground focus-visible:opacity-100 [@media(hover:hover)]:opacity-0"
      >
        {copied ? (
          <CheckIcon aria-hidden="true" className="size-4" />
        ) : (
          <CopyIcon aria-hidden="true" className="size-4" />
        )}
        <span className="sr-only" aria-live="polite">
          {copied ? labels.copied : labels.copy}
        </span>
      </button>
    </div>
  );
}
