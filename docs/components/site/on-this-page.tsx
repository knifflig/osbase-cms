"use client";

import { useEffect, useState } from "react";
import type { Heading } from "@/lib/markdown/headings";
import { cn } from "@/lib/utils";

// The page's own contents (its h2 and h3) as links. While the reader scrolls, the section in view is
// marked (aria-current and the signal colour); without JavaScript it is a plain list of links.
export function OnThisPage({
  headings,
  label,
  titled = true,
}: {
  headings: Heading[];
  label: string;
  /** show the label above the list (off inside a disclosure that already says it) */
  titled?: boolean;
}) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const targets = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => !!el);
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      () => {
        // the last heading above the top fifth of the viewport
        const line = window.innerHeight * 0.2;
        const above = targets.filter((el) => el.getBoundingClientRect().top <= line);
        setCurrent((above.at(-1) ?? targets[0]).id);
      },
      { rootMargin: "0px 0px -80% 0px", threshold: [0, 1] },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);
  return (
    <nav aria-label={label} className="text-sm">
      {titled && <p className="mb-3 font-medium">{label}</p>}
      <ol className="space-y-2 border-s">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              aria-current={current === h.id ? "true" : undefined}
              className={cn(
                "-ms-px block border-s border-transparent text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground",
                h.depth === 3 ? "ps-6" : "ps-3",
                current === h.id && "border-signal text-foreground",
              )}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
