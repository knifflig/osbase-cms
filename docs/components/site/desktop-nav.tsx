"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import { MenuLabel, newTab } from "@/components/site/menu-label";
import { currentSection, type MenuItem } from "@/lib/cms/menu";
import { cn } from "@/lib/utils";

// ReUI's navigation menu (@reui/c-navigation-menu-1): items in the trigger style, in ink at body size (the
// brand kit's sketch); the item of the section the page is in (data-here) gets a 2px rust bar on the
// bar's bottom edge, just above the header's hairline (the item is centred in the bar, 2.25rem high)
const item = cn(
  navigationMenuTriggerStyle(),
  "relative text-base font-normal whitespace-nowrap text-foreground hover:bg-transparent hover:text-signal focus:bg-transparent data-popup-open:bg-transparent data-popup-open:text-signal data-here:after:absolute data-here:after:inset-x-2.5 data-here:after:bottom-[calc((2.25rem-var(--header-height))/2)] data-here:after:h-0.5 data-here:after:bg-signal",
);

// The main menu in the header bar (lg and up). An item with children opens a panel with the item itself
// (a trigger is a button, so its page is the panel's first link) and its children (keyboard: Enter/Space
// opens, arrows move, Escape closes; Base UI's navigation menu). The top-level item whose section the page
// is in stays marked on every page below it (aria-current "page" on its own page, "true" below it).
export function DesktopNav({
  items,
  label,
  external,
}: {
  items: MenuItem[];
  label: string;
  external: string;
}) {
  const pathname = usePathname();
  type Current = "page" | "true" | undefined;
  const here = (href: string): Current => (href === pathname ? "page" : undefined);
  const section = currentSection(items, pathname);
  // the top-level item of the page's section: underlined (data-here), aria-current "page" or "true"
  const current = (n: number, i: MenuItem): Current => (n === section ? (here(i.href) ?? "true") : undefined);
  const marked = (n: number) => (n === section ? "" : undefined);
  // Base UI renders the link through `render`: a Next.js link for site pages, a plain one for others. The
  // rendered element's aria-current wins over Base UI's, so the section's mark goes there.
  const target = (i: MenuItem, mark: Current = here(i.href)) =>
    i.external ? (
      <a href={i.href} {...newTab} />
    ) : (
      <NextLink href={i.href} hrefLang={i.hrefLang} aria-current={mark} />
    );
  return (
    <NavigationMenu aria-label={label} align="end">
      <NavigationMenuList className="gap-1">
        {items.map((i, n) =>
          i.children.length ? (
            <NavigationMenuItem key={i.href + i.label}>
              <NavigationMenuTrigger className={item} data-here={marked(n)} aria-current={current(n, i)}>
                {i.label}
              </NavigationMenuTrigger>
              <NavigationMenuContent className="w-80 p-2">
                <ul className="grid gap-0.5">
                  {[{ ...i, children: [] }, ...i.children].map((c, n) => (
                    <li key={c.href + c.label}>
                      <NavigationMenuLink
                        render={target(c)}
                        className={cn("block rounded-md px-3 py-2", n === 0 && "font-medium")}
                      >
                        <MenuLabel item={c} external={external} />
                      </NavigationMenuLink>
                      {c.children.length > 0 && (
                        <ul className="ms-3 border-s ps-2">
                          {c.children.map((g) => (
                            <li key={g.href + g.label}>
                              <NavigationMenuLink
                                render={target(g)}
                                className="block rounded-md px-3 py-1.5 text-muted-foreground"
                              >
                                <MenuLabel item={g} external={external} />
                              </NavigationMenuLink>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
          ) : (
            <NavigationMenuItem key={i.href + i.label}>
              <NavigationMenuLink render={target(i, current(n, i))} className={item} data-here={marked(n)}>
                <MenuLabel item={i} external={external} />
              </NavigationMenuLink>
            </NavigationMenuItem>
          ),
        )}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
