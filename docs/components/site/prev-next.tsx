import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { toUrl } from "@/lib/cms/paths";
import { entries } from "@/lib/cms/queries";
import type { EntryRow } from "@/lib/cms/types";

// The previous and next page in reading order (a book's pages, a series' posts), below a hairline:
// previous at the start, next at the end.
export async function PrevNext({ entry }: { entry: EntryRow }) {
  if (!entry.prev && !entry.next) return null;
  const t = await getTranslations("Entry");
  const siblings = await entries({ lang: entry.lang, ...(entry.post ? { post: entry.post } : {}) });
  const title = (path: string) => siblings.find((s) => s.path === path)?.title ?? path;
  const link = "group flex flex-col gap-1";
  const label = "inline-flex items-center gap-1.5 text-sm text-muted-foreground";
  const arrow = "size-4 rtl:-scale-x-100";
  return (
    <nav aria-label={t("pager")} className="grid gap-6 border-t pt-6 sm:grid-cols-2">
      {entry.prev ? (
        <NextLink href={toUrl(entry.prev)} rel="prev" className={link}>
          <span className={label}>
            <ArrowLeftIcon aria-hidden="true" className={arrow} />
            {t("previous")}
          </span>
          <span className="font-medium transition-colors duration-(--duration-fast) group-hover:text-signal">
            {title(entry.prev)}
          </span>
        </NextLink>
      ) : (
        <span className="hidden sm:block" />
      )}
      {entry.next && (
        <NextLink href={toUrl(entry.next)} rel="next" className={`${link} sm:items-end sm:text-end`}>
          <span className={label}>
            {t("next")}
            <ArrowRightIcon aria-hidden="true" className={arrow} />
          </span>
          <span className="font-medium transition-colors duration-(--duration-fast) group-hover:text-signal">
            {title(entry.next)}
          </span>
        </NextLink>
      )}
    </nav>
  );
}
