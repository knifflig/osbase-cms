import type { MenuRow } from "./types";

/** The two menus every CMS site has (cms_menus.menu), in the header and the footer. */
export const HEADER_MENU = "header";
export const FOOTER_MENU = "footer";

export type MenuItem = {
  label: string;
  href: string;
  external: boolean;
  /** the target's language when it differs from the menu's (an item that leads to another language) */
  hrefLang?: string;
  children: MenuItem[];
};

/** cms_menus rows (in display order, `parent` = position of the item above) as a tree. */
export function menuTree(rows: MenuRow[], toHref: (path: string) => string): MenuItem[] {
  const byPosition = new Map<number, MenuItem>();
  const roots: MenuItem[] = [];
  for (const row of [...rows].sort((a, b) => a.position - b.position)) {
    const href = row.path ? toHref(row.path) : row.url;
    if (!href) continue;
    const other = row.target_lang && row.target_lang !== row.lang ? row.target_lang : undefined;
    const item: MenuItem = { label: row.label, href, external: !row.path, hrefLang: other, children: [] };
    byPosition.set(row.position, item);
    const parent = row.parent === null ? undefined : byPosition.get(row.parent);
    (parent ? parent.children : roots).push(item);
  }
  return roots;
}

/** Whether `pathname` is the address `href` or one below it; a language's home (/<lang>/) only itself. */
function within(href: string, pathname: string) {
  const dir = href.endsWith("/") ? href : `${href}/`;
  const here = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (dir === here) return true;
  return dir.split("/").filter(Boolean).length > 1 && here.startsWith(dir);
}

/**
 * The top-level item whose section the page is in: the one with the longest address (its own or a
 * sub-item's) that is the page or above it. -1 when the page is in no item's section.
 */
export function currentSection(items: MenuItem[], pathname: string): number {
  let best = -1;
  let length = 0;
  items.forEach((item, n) => {
    for (const i of [item, ...item.children]) {
      if (!i.external && i.href.length > length && within(i.href, pathname)) {
        best = n;
        length = i.href.length;
      }
    }
  });
  return best;
}
