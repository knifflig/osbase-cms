import { getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { toUrl } from "@/lib/cms/paths";
import { categoriesWithPosts } from "@/lib/cms/queries";
import { cn } from "@/lib/utils";

// The categories of a content base as tabs: each one is a page of its own (the category's entry, which
// lists its posts), "All" is the overview. Plain links, so they work in a static export without
// JavaScript; the current one is marked. Hidden when no post has a category.
export async function CategoryTabs({
  base,
  lang,
  overview,
  current,
}: {
  base: string;
  lang: string;
  /** the overview's address */
  overview: string;
  /** the address of the page showing the tabs */
  current: string;
}) {
  const categories = await categoriesWithPosts(base, lang);
  if (!categories.length) return null;
  const t = await getTranslations("Listing");
  const tabs = [
    { path: overview, title: t("all") },
    ...categories.map((c) => ({ path: c.path, title: c.title })),
  ];
  return (
    <nav aria-label={t("categories")} className="-mx-(--gutter) overflow-x-auto px-(--gutter)">
      <ul className="flex gap-6 border-b text-sm whitespace-nowrap">
        {tabs.map((tab) => {
          const here = tab.path === current;
          return (
            <li key={tab.path}>
              <NextLink
                href={toUrl(tab.path)}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "-mb-px block border-b-2 border-transparent py-3 text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground",
                  here && "border-signal font-medium text-foreground",
                )}
              >
                {tab.title}
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
