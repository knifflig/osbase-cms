"use client";

import { Children, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

// A list that shows `step` items and a button for the next `step`. Every item is in the HTML: without
// JavaScript all of them show (the CSS hides [data-more] only under :root.js, which JsScript sets), so a
// static export needs no extra pages. The button moves focus to the first item it reveals.
export function ShowMore({
  children,
  step,
  label,
  className,
}: {
  children: ReactNode;
  step: number;
  label: string;
  className?: string;
}) {
  const items = Children.toArray(children);
  const [visible, setVisible] = useState(step);
  return (
    <>
      <ul className={className}>
        {items.map((item, i) => (
          <li
            key={i}
            data-more={i >= visible ? "" : undefined}
            tabIndex={i === visible - step && i > 0 ? -1 : undefined}
          >
            {item}
          </li>
        ))}
      </ul>
      {visible < items.length && (
        <div className="js-only mt-10 flex justify-center">
          <Button
            variant="outline"
            size="lg"
            onClick={(e) => {
              const next = visible;
              setVisible(visible + step);
              const list = e.currentTarget.closest("div")?.previousElementSibling;
              requestAnimationFrame(() => (list?.children[next] as HTMLElement | undefined)?.focus());
            }}
          >
            {label}
          </Button>
        </div>
      )}
    </>
  );
}
