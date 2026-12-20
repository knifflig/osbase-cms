import { ArrowUpRightIcon } from "lucide-react";
import type { MenuItem } from "@/lib/cms/menu";

/** The attributes of a link to another site: a new tab, which learns neither this page nor its address. */
export const newTab = { target: "_blank", rel: "noopener noreferrer" } as const;

// A menu item's label; an item that leads to another site (a URL in the CMS menu) opens in a new tab
// (`newTab` on its link), gets a small arrow, and screen readers hear `external` after the label.
export function MenuLabel({ item, external }: { item: MenuItem; external: string }) {
  if (!item.external) return item.label;
  // one span: a flex link's gap would otherwise sit between the label and the arrow
  return (
    <span>
      {item.label}
      <ArrowUpRightIcon
        aria-hidden="true"
        className="ms-1 inline size-[0.9em] shrink-0 align-[-0.1em] rtl:-scale-x-100"
      />
      <span className="sr-only"> {external}</span>
    </span>
  );
}
