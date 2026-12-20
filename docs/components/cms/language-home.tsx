import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { ContentColumn } from "@/components/site/content-column";
import { PageHeader } from "@/components/site/page-header";
import { PostGrid } from "@/components/site/post-grid";
import { cardsFor } from "@/lib/cms/cards";
import { listingTitle, toUrl } from "@/lib/cms/paths";
import { entries, newestFirst, paths, siteFor } from "@/lib/cms/queries";

// The home of a language when the reader may read no home page at all (cms_site.home_path is null; a
// language without its own home is otherwise sent to the main language's): the site's title and
// description in that language, its newest posts and its lists.
export async function LanguageHome({ lang }: { lang: string }) {
  const site = await siteFor(lang);
  return (
    <div>
      <PageHeader title={site.title} description={site.description} size="display" />
      <LatestPosts lang={lang} browse />
    </div>
  );
}

// The newest six posts of the language's first content base as equal cards, a link to the overview;
// with `browse`, links to every list of the language below. In the content column.
export async function LatestPosts({ lang, browse = false }: { lang: string; browse?: boolean }) {
  const t = await getTranslations("Listing");
  const listings = (await paths()).filter((p) => p.lang === lang && p.kind === "listing");
  const blog = listings.find((l) => l.area === "content");
  const posts = blog
    ? (await entries({ area: "content", base: blog.base, lang, depth: 0 })).sort(newestFirst).slice(0, 6)
    : [];
  const cards = await cardsFor(posts);
  return (
    <ContentColumn className="mt-(--space-section) space-y-12">
      {cards.length > 0 && blog && (
        <section aria-labelledby="latest" className="space-y-8 border-t pt-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="latest" className="text-2xl font-semibold tracking-tight">
              {t("latest")}
            </h2>
            <NextLink
              href={toUrl(blog.path)}
              className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-signal"
            >
              {t("all")}
              <ArrowRightIcon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
            </NextLink>
          </div>
          <PostGrid cards={cards} headingLevel={3} />
        </section>
      )}
      {browse && listings.length > 0 && (
        <nav aria-labelledby="browse" className="space-y-4 border-t pt-10">
          <h2 id="browse" className="text-xl font-semibold tracking-tight">
            {t("browse")}
          </h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {listings.map((l) => (
              <li key={l.path}>
                <NextLink href={toUrl(l.path)} className="font-medium underline hover:text-signal">
                  {listingTitle(l)}
                </NextLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </ContentColumn>
  );
}
