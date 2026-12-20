import { getLocale, getTranslations } from "next-intl/server";
import NextLink from "next/link";
import type { ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Cover } from "@/components/site/cover";
import { CategoryTabs } from "@/components/site/category-tabs";
import { ContentColumn } from "@/components/site/content-column";
import { Disclosure } from "@/components/site/disclosure";
import { FitDescription, FitTitle } from "@/components/site/fit-text";
import { HomeHero } from "@/components/site/home-hero";
import { DocsSidebar, postTree, type TreeNode } from "@/components/site/docs-sidebar";
import { OnThisPage } from "@/components/site/on-this-page";
import { PageHeader } from "@/components/site/page-header";
import { AuthorBox, People } from "@/components/site/people";
import { PostGrid } from "@/components/site/post-grid";
import { PrevNext } from "@/components/site/prev-next";
import { TagList } from "@/components/site/tag-list";
import { cardsFor, linkedEntries, type Person } from "@/lib/cms/cards";
import { markdown } from "@/lib/cms/cache";
import { HEADER_MENU, menuTree } from "@/lib/cms/menu";
import { toUrl } from "@/lib/cms/paths";
import {
  CATEGORY,
  entries,
  homePath,
  linkedPaths,
  menu,
  paths,
  postsLinkingTo,
  relatedPosts,
} from "@/lib/cms/queries";
import type { EntryRow, LinkRow, MediaRow } from "@/lib/cms/types";
import { formatDate } from "@/lib/i18n/dates";
import { headingsOf, type Heading } from "@/lib/markdown/headings";
import { LatestPosts } from "./language-home";
import { MarkdownBody } from "./markdown-body";

type Props = { entry: EntryRow; links: LinkRow[]; media: MediaRow[] };

const sticky = "lg:sticky lg:top-[calc(var(--header-height)+2rem)]";

// One CMS entry, by what it is: a post, a page of a multipage post (book layout), a page, or a
// collection entry (an author, a category).
export async function EntryView(props: Props) {
  const { entry } = props;
  if (entry.area === "content") {
    const tree = entry.post ? await postTree(entry.post) : null;
    return tree ? <BookPage {...props} tree={tree} /> : <Post {...props} />;
  }
  if (entry.area === "collection") return <CollectionEntry {...props} />;
  return <Page {...props} />;
}

/** The body's h2 and h3 (for "On this page"), from the same parsed tree the body renders. */
async function headingsFor(entry: EntryRow, links: LinkRow[]): Promise<Heading[]> {
  if (!entry.body?.trim()) return [];
  const t = await getTranslations("Markdown");
  const tree = await markdown(entry.body, links, {
    footnotes: t("footnotes"),
    backToContent: t("backToContent"),
  });
  return headingsOf(tree);
}

function Body({ entry, links, media }: Props) {
  if (!entry.body?.trim()) return null;
  return <MarkdownBody body={entry.body} links={links} media={new Map(media.map((m) => [m.key, m]))} />;
}

function LeadImage({ entry, media, className }: { entry: EntryRow; media: MediaRow[]; className?: string }) {
  const key = entry.banner ?? entry.cover;
  const row = key ? media.find((m) => m.key === key) : undefined;
  if (!row) return null;
  return (
    <Cover
      row={row}
      alt={(entry.banner ? entry.banner_alt : entry.cover_alt) ?? ""}
      lead
      sizes="(min-width: 64rem) 80vw, 100vw"
      className={className ?? "aspect-[16/9] lg:aspect-[2/1]"}
    />
  );
}

async function Dates({ entry }: { entry: EntryRow }) {
  const [t, locale] = await Promise.all([getTranslations("Entry"), getLocale()]);
  return (
    <>
      {entry.date && (
        <time dateTime={entry.date} className="block text-foreground">
          {formatDate(entry.date, locale)}
        </time>
      )}
      {entry.reading_time ? (
        <span className="block">{t("readingTime", { minutes: entry.reading_time })}</span>
      ) : null}
      {entry.updated && entry.updated !== entry.date && (
        <time dateTime={entry.updated} className="block">
          {t("updated", { date: formatDate(entry.updated, locale) })}
        </time>
      )}
    </>
  );
}

/** "On this page" as a disclosure, for screens without the side column. */
async function OnThisPageDisclosure({ headings, className }: { headings: Heading[]; className?: string }) {
  if (headings.length < 2) return null;
  const t = await getTranslations("Entry");
  return (
    <Disclosure summary={t("onThisPage")} className={className}>
      <OnThisPage headings={headings} label={t("onThisPage")} titled={false} />
    </Disclosure>
  );
}

/**
 * A post's facts as one labelled group: published, updated, reading time, authors, categories. In the
 * side column from lg up (one item a row); below lg a compact grid under the description.
 */
async function PostMeta({ entry, authors }: { entry: EntryRow; authors: Person[] }) {
  const [t, locale] = await Promise.all([getTranslations("Entry"), getLocale()]);
  const categories = entry.relations?.[CATEGORY] ?? [];
  const item = (label: string, value: ReactNode) => (
    <div className="space-y-1">
      <dt>{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
  const date = (iso: string) => <time dateTime={iso}>{formatDate(iso, locale)}</time>;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:grid-cols-1">
      {entry.date && item(t("datePublished"), date(entry.date))}
      {entry.updated && entry.updated !== entry.date && item(t("dateUpdated"), date(entry.updated))}
      {entry.reading_time ? item(t("readingTimeLabel"), t("minutes", { minutes: entry.reading_time })) : null}
      {authors.length > 0 && item(t("authorsLabel"), <People people={authors} className="flex-col gap-2" />)}
      {categories.length > 0 &&
        item(
          t("categoryLabel"),
          <ul>
            {categories.map((c) => (
              <li key={c.slug}>
                {c.path ? (
                  <NextLink href={toUrl(c.path)} className="hover:text-signal">
                    {c.title}
                  </NextLink>
                ) : (
                  c.title
                )}
              </li>
            ))}
          </ul>,
        )}
    </dl>
  );
}

/** A single post: the reading page of the blog. */
async function Post(props: Props) {
  const { entry, links, media } = props;
  const [t, headings, authors] = await Promise.all([
    getTranslations("Entry"),
    headingsFor(entry, links),
    linkedEntries(entry, "authors"),
  ]);
  return (
    <article>
      {/* one grid for the header and the body, so the side column (the post's facts, then its contents)
          runs beside both without pushing the body down; title and description keep a box of their own
          (components/site/fit-text.tsx), so the body starts at the same height on every post. Below lg:
          title, description, facts, image, body. */}
      <div className="page-grid gap-y-2 pt-(--space-title) lg:grid-rows-[auto_auto_auto_1fr]">
        <FitTitle text={entry.title} className="lg:col-start-3 lg:col-end-12" />
        <aside className="order-3 mt-2 text-sm text-muted-foreground lg:order-none lg:col-span-2 lg:row-span-4 lg:row-start-1 lg:mt-0 lg:pt-2">
          <div className={`space-y-8 ${sticky}`}>
            <PostMeta entry={entry} authors={authors} />
            {headings.length > 1 && (
              <div className="hidden lg:block">
                <OnThisPage headings={headings} label={t("onThisPage")} />
              </div>
            )}
          </div>
        </aside>
        <FitDescription text={entry.description} className="lg:col-start-3 lg:col-end-10" />
        <LeadImage
          entry={entry}
          media={media}
          className="order-4 mt-4 aspect-[16/9] lg:order-none lg:col-start-3 lg:col-end-13 lg:row-start-3 lg:aspect-[2/1]"
        />
        <div className="order-5 min-w-0 space-y-10 pt-4 lg:order-none lg:col-start-3 lg:col-end-10 lg:row-start-4">
          <OnThisPageDisclosure headings={headings} className="lg:hidden" />
          <Body {...props} />
          <TagList tags={entry.tags ?? []} label={t("tags")} />
          {authors.map((a) => (
            <AuthorBox key={a.path ?? a.title} person={a} label={t("writtenBy")} />
          ))}
          <PrevNext entry={entry} />
        </div>
      </div>
      <KeepReading entry={entry} />
    </article>
  );
}

/** "Keep reading": three related posts below a post. */
async function KeepReading({ entry }: { entry: EntryRow }) {
  const related = await relatedPosts(entry, 3);
  if (!related.length) return null;
  const t = await getTranslations("Entry");
  return (
    <ContentColumn className="mt-(--space-section)">
      <section aria-labelledby="keep-reading" className="space-y-8 border-t pt-12">
        <h2 id="keep-reading" className="text-2xl font-semibold tracking-tight">
          {t("keepReading")}
        </h2>
        <PostGrid cards={await cardsFor(related)} headingLevel={3} />
      </section>
    </ContentColumn>
  );
}

/** A page of a multipage post (a book, a series): the docs layout with the post's contents beside it. */
async function BookPage(props: Props & { tree: TreeNode[] }) {
  const { entry, links, media, tree } = props;
  const [t, headings] = await Promise.all([getTranslations("Entry"), headingsFor(entry, links)]);
  const post = entry.post ?? entry.path;
  const isStart = entry.path === post;
  const parent = entry.parent && entry.parent !== post ? entry.parent : null;
  const parentTitle = parent ? (await entries({ post })).find((e) => e.path === parent)?.title : null;
  return (
    // the breadcrumbs' row (1.25rem and a 0.25rem gap) sits in the top space, so the title starts where
    // every other page's does, at every width (--space-title is 2.5rem: 1rem stays above the crumbs)
    <div className="page-grid gap-y-8 pt-[calc(var(--space-title)-1.5rem)]">
      <aside className="hidden lg:col-span-3 lg:block xl:col-span-2">
        <div className={`max-h-[calc(100dvh-var(--header-height)-4rem)] overflow-y-auto pe-2 ${sticky}`}>
          <DocsSidebar tree={tree} current={entry.path} />
        </div>
      </aside>
      <article className="min-w-0 space-y-8 lg:col-start-4 lg:col-end-13 xl:col-start-3 xl:col-end-10">
        <header>
          {/* the breadcrumbs' row stays on a post's start page too, so every page's body starts level */}
          <div className="mb-1 min-h-5">
            {!isStart && (
              <Breadcrumb aria-label={t("breadcrumbs")}>
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink render={<NextLink href={toUrl(post)} />}>
                      {entry.post_title}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  {parent && parentTitle && (
                    <>
                      <BreadcrumbSeparator />
                      <BreadcrumbItem>
                        <BreadcrumbLink render={<NextLink href={toUrl(parent)} />}>
                          {parentTitle}
                        </BreadcrumbLink>
                      </BreadcrumbItem>
                    </>
                  )}
                </BreadcrumbList>
              </Breadcrumb>
            )}
          </div>
          <div className="space-y-2">
            <FitTitle text={entry.title} />
            <FitDescription text={entry.description} />
            <div className="flex flex-wrap gap-x-4 text-sm text-muted-foreground [&>*]:inline">
              <Dates entry={entry} />
            </div>
          </div>
        </header>
        <Disclosure summary={entry.post_title ?? t("contents")} className="lg:hidden">
          <DocsSidebar tree={tree} current={entry.path} />
        </Disclosure>
        <OnThisPageDisclosure headings={headings} className="xl:hidden" />
        <LeadImage entry={entry} media={media} />
        <Body {...props} />
        <TagList tags={entry.tags ?? []} label={t("tags")} />
        <PrevNext entry={entry} />
      </article>
      {headings.length > 1 && (
        <aside className="hidden xl:col-start-11 xl:col-end-13 xl:block">
          <div className={sticky}>
            <OnThisPage headings={headings} label={t("onThisPage")} />
          </div>
        </aside>
      )}
    </div>
  );
}

/** A page (pages/, the main and footer menus' pages, the home page). */
async function Page(props: Props) {
  const { entry, links, media } = props;
  const [t, headings, home] = await Promise.all([
    getTranslations("Entry"),
    headingsFor(entry, links),
    homePath(entry.lang),
  ]);
  const children = await entries({ area: "page", parent: entry.path, lang: entry.lang });
  const isHome = entry.path === home;
  // the home page opens with the brand's hero: its first steps are the header menu's first item's children
  const steps = isHome
    ? (
        menuTree(await menu(entry.lang, HEADER_MENU), toUrl).find((i) => i.children.length)?.children ?? []
      ).filter((i) => !i.external)
    : [];
  // a long page gets its contents beside it (not the home page, which runs full width)
  const contents = !isHome && headings.filter((h) => h.depth === 2).length >= 3 ? headings : [];
  return (
    <article>
      {isHome ? (
        <HomeHero title={entry.title} description={entry.description} steps={steps} />
      ) : (
        <>
          <PageHeader title={entry.title} description={entry.description} />
          {/* the image (if any) and its gap to the body; without one the body follows the title block */}
          <div className="page-grid [&:has(*)]:pb-8">
            <LeadImage
              entry={entry}
              media={media}
              className="aspect-[16/9] lg:col-start-3 lg:col-end-13 lg:aspect-[5/2]"
            />
          </div>
        </>
      )}
      <div className="page-grid gap-y-8">
        {contents.length > 0 && (
          <aside className="hidden lg:col-span-2 lg:block">
            <div className={sticky}>
              <OnThisPage headings={contents} label={t("onThisPage")} />
            </div>
          </aside>
        )}
        <div className="min-w-0 space-y-12 lg:col-start-3 lg:col-end-10">
          {contents.length > 0 && <OnThisPageDisclosure headings={contents} className="lg:hidden" />}
          <Body {...props} />
          {children.length > 0 && <SubPages items={children} />}
        </div>
      </div>
      {isHome && <LatestPosts lang={entry.lang} />}
    </article>
  );
}

async function SubPages({ items }: { items: EntryRow[] }) {
  const t = await getTranslations("Entry");
  return (
    <nav aria-labelledby="subpages" className="space-y-4">
      <h2 id="subpages" className="text-xl font-semibold tracking-tight">
        {t("subpages")}
      </h2>
      <ul className="divide-y border-y">
        {items.map((c) => (
          <li key={c.path}>
            <NextLink href={toUrl(c.path)} className="group flex flex-col gap-1 py-4">
              <span className="font-medium transition-colors duration-(--duration-fast) group-hover:text-signal">
                {c.title}
              </span>
              {c.description && <span className="text-sm text-muted-foreground">{c.description}</span>}
            </NextLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A collection entry: an author, a category, or an entry of a collection of the site's own. */
async function CollectionEntry(props: Props) {
  const { entry, media } = props;
  const t = await getTranslations("Entry");
  const posts = await postsLinkingTo(entry.path, entry.lang);
  // a category of a blog: the blog's category tabs, this one current
  const base = posts[0]?.base;
  const overview = base
    ? (await paths()).find(
        (p) => p.kind === "listing" && p.area === "content" && p.base === base && p.lang === entry.lang,
      )
    : undefined;
  const isCategory = !!overview && posts.some((p) => linkedPaths(p, CATEGORY).includes(entry.path));
  const picture = entry.cover ? media.find((m) => m.key === entry.cover) : undefined;
  return (
    <article>
      <PageHeader title={entry.title} description={entry.description}>
        {picture && (
          <div>
            <Cover
              row={picture}
              alt={entry.cover_alt ?? ""}
              sizes="8rem"
              lead
              className="aspect-square size-24 rounded-full"
            />
          </div>
        )}
      </PageHeader>
      {/* a category of a blog lays out like the blog's overview: tabs, then the cards, at the same height */}
      <ContentColumn className="space-y-10">
        {isCategory && base && overview && (
          <CategoryTabs base={base} lang={entry.lang} overview={overview.path} current={entry.path} />
        )}
        <Properties data={entry.data} />
        {entry.body?.trim() && <Body {...props} />}
        {posts.length > 0 && (
          <section aria-labelledby="posts" className={isCategory ? undefined : "space-y-8"}>
            <h2 id="posts" className={isCategory ? "sr-only" : "text-2xl font-semibold tracking-tight"}>
              {t("posts")}
            </h2>
            <PostGrid cards={await cardsFor(posts)} step={12} headingLevel={3} />
          </section>
        )}
      </ContentColumn>
    </article>
  );
}

/** A property name as a label: `reading-list` → "Reading list". */
function sentenceCase(key: string) {
  const words = key.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The properties of a collection entry, labelled through messages (Entry.property.<key>) or by name. */
async function Properties({ data }: { data: EntryRow["data"] }): Promise<ReactNode> {
  const rows = Object.entries(data ?? {}).filter(
    ([, v]) => v !== null && v !== "" && !(Array.isArray(v) && !v.length),
  );
  if (!rows.length) return null;
  const t = await getTranslations("Entry");
  // a CMS property name, so not a known message key: looked up, else shown by name
  const label = (key: string) => {
    const id = `property.${key}` as Parameters<typeof t>[0];
    return t.has(id) ? t(id) : sentenceCase(key);
  };
  return (
    <section aria-label={t("properties")} className="max-w-(--measure)">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 border-t pt-4 text-sm">
        {rows.map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{label(key)}</dt>
            <dd className="break-words">
              {(Array.isArray(value) ? value : [value]).map((v, i) => {
                const s = String(v);
                return (
                  <span key={i}>
                    {i > 0 && ", "}
                    {/^https?:\/\//.test(s) ? (
                      <a href={s} className="underline hover:text-signal">
                        {s.replace(/^https?:\/\//, "")}
                      </a>
                    ) : (
                      s
                    )}
                  </span>
                );
              })}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
