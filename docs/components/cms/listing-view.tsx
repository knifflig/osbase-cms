import { getTranslations } from "next-intl/server";
import { CategoryTabs } from "@/components/site/category-tabs";
import { ContentColumn } from "@/components/site/content-column";
import { PageHeader } from "@/components/site/page-header";
import { PostGrid } from "@/components/site/post-grid";
import { cardsFor } from "@/lib/cms/cards";
import { entries, newestFirst } from "@/lib/cms/queries";

// The overview of a content base (its posts, newest first: single posts and start pages of multipage
// posts) or of a public collection (its entries, in the collection's order), with the title and
// description the CMS settings give it in this language. A content base shows its posts as equal cards in
// a grid that shows 12 at a time (a few posts stay card-sized); its categories are tabs above.
export async function ListingView({
  area,
  base,
  lang,
  path,
  title,
  description,
}: {
  area: string;
  base: string;
  lang: string;
  /** the listing's own address */
  path: string;
  title: string;
  description: string | null;
}) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      {area === "content" ? (
        <Posts base={base} lang={lang} path={path} />
      ) : (
        <Collection name={base} lang={lang} />
      )}
    </div>
  );
}

async function Posts({ base, lang, path }: { base: string; lang: string; path: string }) {
  const t = await getTranslations("Listing");
  const posts = (await entries({ area: "content", base, lang, depth: 0 })).sort(newestFirst);
  return (
    <ContentColumn className="space-y-10">
      <CategoryTabs base={base} lang={lang} overview={path} current={path} />
      {posts.length ? (
        <PostGrid cards={await cardsFor(posts)} step={12} lead />
      ) : (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
    </ContentColumn>
  );
}

async function Collection({ name, lang }: { name: string; lang: string }) {
  const t = await getTranslations("Listing");
  const items = (await entries({ area: "collection", base: name, lang })).sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0) || a.title.localeCompare(b.title),
  );
  return (
    <ContentColumn>
      {items.length ? (
        <PostGrid cards={await cardsFor(items)} step={24} />
      ) : (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
    </ContentColumn>
  );
}
