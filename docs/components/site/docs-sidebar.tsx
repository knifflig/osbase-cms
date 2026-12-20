import { getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { toUrl } from "@/lib/cms/paths";
import { entries } from "@/lib/cms/queries";
import type { EntryRow } from "@/lib/cms/types";
import { cn } from "@/lib/utils";

export type TreeNode = { entry: EntryRow; children: TreeNode[] };

/** The pages of a multipage post (a book, a series) as a tree in reading order, or null for a single post. */
export async function postTree(post: string): Promise<TreeNode[] | null> {
  const pages = await entries({ post });
  if (pages.length < 2) return null;
  const byParent = new Map<string | null, EntryRow[]>();
  for (const p of pages) {
    const parent = p.path === post ? null : (p.parent ?? post);
    byParent.set(parent, [...(byParent.get(parent) ?? []), p]);
  }
  const build = (parent: string | null): TreeNode[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((entry) => ({ entry, children: entry.path === parent ? [] : build(entry.path) }));
  return build(null);
}

// The contents of a multipage post: every page as a tree, the current one marked (aria-current, weight
// and the signal colour). The book's start page heads the list.
export async function DocsSidebar({ tree, current }: { tree: TreeNode[]; current: string }) {
  const t = await getTranslations("Entry");
  const list = (nodes: TreeNode[], nested: boolean) => (
    <ul className={cn("space-y-1", nested && "ms-3 mt-1 border-s ps-3")}>
      {nodes.map(({ entry, children }) => {
        const here = entry.path === current;
        return (
          <li key={entry.path}>
            <NextLink
              href={toUrl(entry.path)}
              aria-current={here ? "page" : undefined}
              className={cn(
                "block rounded-md py-1 text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground",
                here && "font-semibold text-signal hover:text-signal",
              )}
            >
              {entry.title}
            </NextLink>
            {children.length > 0 && list(children, true)}
          </li>
        );
      })}
    </ul>
  );
  // the start page first, its pages below it at the top level
  const [root] = tree;
  return (
    <nav aria-label={t("contents")} className="text-sm">
      {root && (
        <NextLink
          href={toUrl(root.entry.path)}
          aria-current={root.entry.path === current ? "page" : undefined}
          className={cn(
            "mb-4 block font-semibold text-balance hover:text-signal",
            root.entry.path === current && "text-signal",
          )}
        >
          {root.entry.title}
        </NextLink>
      )}
      {root && list(root.children, false)}
    </nav>
  );
}
