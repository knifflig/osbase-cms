import { getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { routing } from "@/i18n/routing";
import { toUrl } from "@/lib/cms/paths";
import { siteRows } from "@/lib/cms/queries";
import { languageName } from "@/lib/i18n/names";
import { cn } from "@/lib/utils";

// The site's languages (cms_site, with their own names). The current language links to this page;
// another links to this page's translation when the CMS knows one, else to that language's home page.
// A language is offered only when that target is in it: one whose home is borrowed from another
// language (home_path) and with no translation here is left out. Hidden with fewer than two links.
// Plain links: no client JS.
export async function LanguageSwitcher({
  current,
  currentPath,
  translations = {},
}: {
  current: string;
  /** This page's CMS address; without it (the 404) the current language links to its home. */
  currentPath?: string;
  translations?: Record<string, string>;
}) {
  if (routing.locales.length < 2) return null;
  const [t, rows] = await Promise.all([getTranslations("Language"), siteRows()]);
  const names = new Map(rows.map((r) => [r.lang, r.name]));
  const homes = new Map(rows.map((r) => [r.lang, r.home_path ?? `/${r.lang}`]));
  const langOf = (path: string) => path.split("/")[1] ?? "";
  const items = routing.locales.flatMap((locale) => {
    const home = homes.get(locale) ?? `/${locale}`;
    const target = locale === current ? (currentPath ?? home) : (translations[locale] ?? home);
    return langOf(target) === locale ? [{ locale, target }] : [];
  });
  if (items.length < 2) return null;
  return (
    <nav aria-label={t("label")}>
      <ul className="flex flex-wrap gap-1 text-sm">
        {items.map(({ locale, target }) => {
          const isCurrent = locale === current;
          return (
            <li key={locale}>
              <NextLink
                href={toUrl(target)}
                hrefLang={locale}
                lang={locale}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "rounded-md px-2 py-1 text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground",
                  isCurrent && "font-medium text-foreground",
                )}
              >
                {names.get(locale) || languageName(locale)}
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
