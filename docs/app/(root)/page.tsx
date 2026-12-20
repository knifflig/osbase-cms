import { getTranslations } from "next-intl/server";
import { permanentRedirect } from "next/navigation";
import { localePath } from "@/lib/i18n/paths";
import { routing } from "@/i18n/routing";
import { languageName } from "@/lib/i18n/names";
import { withBase } from "@/lib/site/base-path";

// `/` belongs to no language. Server mode answers 308 to the default language; a static export writes
// a page with an instant meta refresh (which search engines treat as permanent) and the links below
// for readers without JavaScript or meta refresh.
export default async function RootPage() {
  const t = await getTranslations("Root");
  const target = localePath(routing.defaultLocale);
  if (process.env.SITE_MODE === "server") permanentRedirect(target);
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <meta httpEquiv="refresh" content={`0;url=${withBase(target)}`} />
      <link rel="canonical" href={withBase(target)} />
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="mt-2">{t("redirecting")}</p>
      <ul className="mt-6 space-y-2">
        {routing.locales.map((locale) => (
          <li key={locale}>
            <a href={withBase(localePath(locale))} hrefLang={locale} lang={locale} className="underline">
              {languageName(locale)}
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
