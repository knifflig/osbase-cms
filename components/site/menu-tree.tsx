"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { MenuLabel, newTab } from "@/components/site/menu-label";
import type { MenuItem } from "@/lib/cms/menu";
import { cn } from "@/lib/utils";

// The main menu as a tree, for the mobile sheet: every level, the current page marked (aria-current,
// weight and the signal colour), as in the bar.
export function MenuTree({ items, label, external }: { items: MenuItem[]; label: string; external: string }) {
  const pathname = usePathname();
  const list = (nodes: MenuItem[], nested = false) => (
    <ul className={cn("flex flex-col", nested ? "ms-3 border-s ps-3" : "gap-1")}>
      {nodes.map((n) => {
        const className = cn(
          "block py-2 aria-[current=page]:text-signal",
          nested ? "text-muted-foreground aria-[current=page]:font-medium" : "text-lg font-medium",
        );
        return (
          <li key={n.href + n.label}>
            {n.external ? (
              <a href={n.href} {...newTab} className={className}>
                <MenuLabel item={n} external={external} />
              </a>
            ) : (
              <NextLink
                href={n.href}
                hrefLang={n.hrefLang}
                aria-current={n.href === pathname ? "page" : undefined}
                className={className}
              >
                {n.label}
              </NextLink>
            )}
            {n.children.length > 0 && list(n.children, true)}
          </li>
        );
      })}
    </ul>
  );
  return <nav aria-label={label}>{list(items)}</nav>;
}
