// One CMS entry (cms_resolve kind `entry`), by what it is: a post, a page of a multipage post (book
// layout), a page, or a collection entry (an author, a category). Ported from the starter's
// components/cms/entry-view.tsx. The page's own answer (entry, links, media) renders at once; what
// needs more reads (authors, related posts, a book's contents, sub-pages) follows in its own Suspense.
// The markdown chunk starts loading with this view's chunk (in parallel with the page's data, see
// src/views/registry.ts) and is the only place a body is parsed.
import { Suspense, use, type ReactNode } from 'react';
import { ErrorBoundary } from '@/app/error-boundary';
import { BodySkeleton } from '@/app/skeletons';
import { useLocale, useTranslations } from 'use-intl';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { CategoryTabs } from '@/components/site/category-tabs';
import { CmsLink } from '@/components/site/cms-link';
import { ContentColumn } from '@/components/site/content-column';
import { Cover } from '@/components/site/cover';
import { Disclosure } from '@/components/site/disclosure';
import { DocsSidebar } from '@/components/site/docs-sidebar';
import { OnThisPage } from '@/components/site/on-this-page';
import { PageHeader, TitleBlock, type HeaderCover } from '@/components/site/page-header';
import { useStatusBadge } from '@/components/site/status-badge';
import { AuthorBox, People } from '@/components/site/people';
import { PostGrid } from '@/components/site/post-grid';
import { PrevNext } from '@/components/site/prev-next';
import { TagList } from '@/components/site/tag-list';
import type { Shell } from '@/cms/contract';
import type { EntryRow, LinkRow, MediaRow } from '@/cms/schemas';
import { homePath, showsTitles } from '@/cms/site';
import type { Heading } from '@/markdown/headings';
import { useSignAll } from '@/media/signer';
import type { Person } from './cards';
import { useCards, usePeople } from './cards-hook';
import { useQuery } from './data';
import { formatDate, shownUpdate } from './dates';
import { LatestPosts } from './language-home';
import { GridSkeleton } from './listing';
import { CATEGORY, sentenceCase, type TreeNode } from './queries';
import { bookTree, categoryTabs, linking, mayBeBook, pagerTitles, relatedOf, subPages } from './reads';
import { Extra } from './extra';
import { scopedAddress } from './scope-path';
import { scopedPosts } from './scoped';
import { scopeOf, type Scope } from '@/cms/scope';
import type { ViewProps } from './types';

// starts with this chunk: by the time the page's answer is in, the parser usually is too
const markdownChunk = import('@/markdown/markdown');

type Props = { entry: EntryRow; links: LinkRow[]; media: ReadonlyMap<string, MediaRow>; shell: Shell; scope?: Scope };

const nothing = () => null;

const sticky = 'lg:sticky lg:top-[calc(var(--header-height)+2rem)]';

export default function EntryView({ page, shell }: ViewProps<'entry'>) {
	const { entry, links } = page;
	// every file of the page signed in one request, before its images mount
	useSignAll(page.media);
	const media = new Map(page.media.map((m) => [m.key, m]));
	const props = { entry, links, media, shell, scope: scopeOf(page) };
	let view: ReactNode;
	if (entry.area === 'content') view = mayBeBook(entry) ? <BookOrPost {...props} /> : <Post {...props} />;
	else if (entry.area === 'collection') view = <CollectionEntry {...props} />;
	else view = <Page {...props} />;
	return <div data-view="entry">{view}</div>;
}

/** The body's tree and its h2 and h3, from the markdown chunk (suspends until it has loaded). */
function useBody(entry: EntryRow, links: LinkRow[], media: ReadonlyMap<string, MediaRow>) {
	const t = useTranslations('Markdown');
	const body = entry.body?.trim() ? entry.body : null;
	if (!body) return null;
	const markdown = use(markdownChunk);
	// HTML in the note: its plugins' chunk first (only for such a body)
	const html = markdown.hasHtml(body) ? use(markdown.loadHtml()).htmlPlugins([...media.values()]) : undefined;
	const tree = markdown.parse(body, links, { footnotes: t('footnotes'), backToContent: t('backToContent') }, html);
	return { tree, headings: markdown.headingsOf(tree), hasH1: markdown.hasH1(tree), Body: markdown.MarkdownBody };
}

type Parsed = ReturnType<typeof useBody>;

function Body({ parsed, media }: { parsed: Parsed; media: ReadonlyMap<string, MediaRow> }) {
	if (!parsed) return null;
	const { Body: MarkdownBody, tree } = parsed;
	return <MarkdownBody tree={tree} media={media} />;
}

/** The wide image at the top of a page: its banner, else its cover (`bannerOnly`: posts and their pages, whose cover sits beside the title). */
function LeadImage({ entry, media, className, bannerOnly = false }: { entry: EntryRow; media: ReadonlyMap<string, MediaRow>; className?: string; bannerOnly?: boolean }) {
	const key = entry.banner ?? (bannerOnly ? null : entry.cover);
	const row = key ? media.get(key) : undefined;
	if (!row) return null;
	return <Cover row={row} alt={(entry.banner ? entry.banner_alt : entry.cover_alt) ?? ''} lead className={className ?? 'aspect-[16/9] lg:aspect-[2/1]'} />;
}

/** An entry's cover for the slot beside its title (null: none, or not an image). */
function coverOf(entry: EntryRow, media: ReadonlyMap<string, MediaRow>): HeaderCover {
	const row = entry.cover ? media.get(entry.cover) : undefined;
	return row?.kind === 'image' ? { row, alt: entry.cover_alt ?? '' } : null;
}

function Dates({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const locale = useLocale();
	const updated = shownUpdate(entry);
	return (
		<>
			{entry.date && (
				<time dateTime={entry.date} className="block text-foreground">
					{formatDate(entry.date, locale)}
				</time>
			)}
			{entry.reading_time ? <span className="block">{t('readingTime', { minutes: entry.reading_time })}</span> : null}
			{updated && (
				<time dateTime={updated} className="block">
					{t('updated', { date: formatDate(updated, locale) })}
				</time>
			)}
		</>
	);
}

/** "On this page" as a disclosure, for screens without the side column. */
function OnThisPageDisclosure({ headings, className }: { headings: Heading[]; className?: string }) {
	const t = useTranslations('Entry');
	if (headings.length < 2) return null;
	return (
		<Disclosure summary={t('onThisPage')} className={className}>
			<OnThisPage headings={headings} label={t('onThisPage')} titled={false} />
		</Disclosure>
	);
}

const item = (label: string, value: ReactNode) => (
	<div className="space-y-1">
		<dt>{label}</dt>
		<dd className="text-foreground">{value}</dd>
	</div>
);

/** A post's facts as one labelled group: published, updated, reading time, authors, categories. */
function PostMeta({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const locale = useLocale();
	const categories = entry.relations?.[CATEGORY] ?? [];
	const updated = shownUpdate(entry);
	const date = (iso: string) => <time dateTime={iso}>{formatDate(iso, locale)}</time>;
	return (
		<dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:grid-cols-1">
			{entry.date && item(t('datePublished'), date(entry.date))}
			{updated && item(t('dateUpdated'), date(updated))}
			{entry.reading_time ? item(t('readingTimeLabel'), t('minutes', { minutes: entry.reading_time })) : null}
			{(entry.relations?.authors?.length ?? 0) > 0 && (
				<Extra fallback={item(t('authorsLabel'), <People people={namedPeople(entry, 'authors')} className="flex-col gap-2" />)}>
					<Authors entry={entry} />
				</Extra>
			)}
			{categories.length > 0 &&
				item(
					t('categoryLabel'),
					<ul>
						{categories.map((c) => (
							<li key={c.slug}>
								{c.path ? (
									<CmsLink to={c.path} className="hover:text-signal">
										{c.title}
									</CmsLink>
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

/** The people a link property names, before their entries are read: the names, no pictures yet. */
const namedPeople = (entry: EntryRow, property: string): Person[] => (entry.relations?.[property] ?? []).map((i) => ({ title: i.title, path: i.path, image: undefined, description: null }));

function Authors({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const authors = usePeople(entry, 'authors');
	return item(t('authorsLabel'), <People people={authors} className="flex-col gap-2" />);
}

function AuthorBoxes({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const authors = usePeople(entry, 'authors');
	return authors.map((a) => <AuthorBox key={a.path ?? a.title} person={a} label={t('writtenBy')} />);
}

/** The previous and next page, with their titles (one read for both). */
function Pager({ entry }: { entry: EntryRow }) {
	if (!entry.prev && !entry.next) return null;
	return (
		<Extra>
			<PagerTitles entry={entry} />
		</Extra>
	);
}

function PagerTitles({ entry }: { entry: EntryRow }) {
	const rows = useQuery(() => pagerTitles(entry));
	return <PrevNext prev={entry.prev} next={entry.next} titles={new Map(rows.map((r) => [r.path, r.title]))} />;
}

/** A content entry that may be a page of a multipage post: the book layout when its post has pages. */
function BookOrPost(props: Props) {
	const post = props.entry.post ?? props.entry.path;
	const tree = useQuery(() => bookTree(post));
	return tree ? <BookPage {...props} tree={tree} /> : <Post {...props} />;
}

/** A single post: the reading page of the blog. */
function Post({ entry, links, media }: Props) {
	const t = useTranslations('Entry');
	const badge = useStatusBadge(entry);
	const parsed = useBody(entry, links, media);
	const headings = parsed?.headings ?? [];
	return (
		<article>
			<div className="page-grid gap-y-2 pt-(--space-title) lg:grid-rows-[auto_auto_1fr]">
				<TitleBlock title={entry.title} description={entry.description} badge={badge} cover={coverOf(entry, media)} className="lg:col-start-3 lg:col-end-13" />
				<aside className="order-3 mt-2 text-sm text-muted-foreground lg:order-none lg:col-span-2 lg:row-span-3 lg:row-start-1 lg:mt-0 lg:pt-2">
					<div className={`space-y-8 ${sticky}`}>
						<PostMeta entry={entry} />
						{headings.length > 1 && (
							<div className="hidden lg:block">
								<OnThisPage headings={headings} label={t('onThisPage')} />
							</div>
						)}
					</div>
				</aside>
				<LeadImage entry={entry} media={media} bannerOnly className="order-4 mt-4 aspect-[16/9] lg:order-none lg:col-start-3 lg:col-end-13 lg:row-start-2 lg:aspect-[2/1]" />
				<div className="order-5 min-w-0 space-y-10 pt-4 lg:order-none lg:col-start-3 lg:col-end-10 lg:row-start-3">
					<OnThisPageDisclosure headings={headings} className="lg:hidden" />
					<Body parsed={parsed} media={media} />
					<TagList tags={entry.tags ?? []} label={t('tags')} />
					{(entry.relations?.authors?.length ?? 0) > 0 && (
						<Extra fallback={namedPeople(entry, 'authors').map((a) => <AuthorBox key={a.path ?? a.title} person={a} label={t('writtenBy')} />)}>
							<AuthorBoxes entry={entry} />
						</Extra>
					)}
					<Pager entry={entry} />
				</div>
			</div>
			<Extra>
				<KeepReading entry={entry} />
			</Extra>
		</article>
	);
}

/** "Keep reading": three related posts below a post. */
function KeepReading({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const related = useQuery(() => relatedOf(entry));
	const cards = useCards(related);
	if (!cards.length) return null;
	return (
		<ContentColumn className="mt-(--space-section)">
			<section aria-labelledby="keep-reading" className="space-y-8 border-t pt-12">
				<h2 id="keep-reading" className="text-2xl font-semibold tracking-tight">
					{t('keepReading')}
				</h2>
				<PostGrid cards={cards} headingLevel={3} />
			</section>
		</ContentColumn>
	);
}

/** A page of a multipage post (a book, a series): the docs layout with the post's contents beside it. */
function BookPage({ entry, links, media, tree }: Props & { tree: TreeNode[] }) {
	const t = useTranslations('Entry');
	const badge = useStatusBadge(entry);
	const parsed = useBody(entry, links, media);
	const headings = parsed?.headings ?? [];
	const post = entry.post ?? entry.path;
	const isStart = entry.path === post;
	const parent = entry.parent && entry.parent !== post ? entry.parent : null;
	const find = (nodes: TreeNode[]): string | undefined => {
		for (const n of nodes) {
			if (n.entry.path === parent) return n.entry.title;
			const below = find(n.children);
			if (below) return below;
		}
		return undefined;
	};
	const parentTitle = parent ? find(tree) : undefined;
	return (
		<div className="page-grid gap-y-8 pt-[calc(var(--space-title)-1.5rem)]">
			<aside className="hidden lg:col-span-3 lg:block xl:col-span-2">
				<div className={`max-h-[calc(100dvh-var(--header-height)-4rem)] overflow-y-auto pe-2 ${sticky}`}>
					<DocsSidebar tree={tree} current={entry.path} />
				</div>
			</aside>
			<article className="min-w-0 space-y-8 lg:col-start-4 lg:col-end-13 xl:col-start-3 xl:col-end-10">
				<header>
					<div className="mb-1 min-h-5">
						{!isStart && (
							<Breadcrumb aria-label={t('breadcrumbs')}>
								<BreadcrumbList>
									<BreadcrumbItem>
										<BreadcrumbLink render={<CmsLink to={post} />}>{entry.post_title}</BreadcrumbLink>
									</BreadcrumbItem>
									{parent && parentTitle && (
										<>
											<BreadcrumbSeparator />
											<BreadcrumbItem>
												<BreadcrumbLink render={<CmsLink to={parent} />}>{parentTitle}</BreadcrumbLink>
											</BreadcrumbItem>
										</>
									)}
								</BreadcrumbList>
							</Breadcrumb>
						)}
					</div>
					{/* the cover beside the title, as on a single post */}
					<TitleBlock title={entry.title} description={entry.description} badge={badge} cover={coverOf(entry, media)} />
					<div className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted-foreground [&>*]:inline">
						<Dates entry={entry} />
					</div>
				</header>
				<Disclosure summary={entry.post_title ?? t('contents')} className="lg:hidden">
					<DocsSidebar tree={tree} current={entry.path} />
				</Disclosure>
				<OnThisPageDisclosure headings={headings} className="xl:hidden" />
				<LeadImage entry={entry} media={media} bannerOnly />
				<Body parsed={parsed} media={media} />
				<TagList tags={entry.tags ?? []} label={t('tags')} />
				<Pager entry={entry} />
			</article>
			{headings.length > 1 && (
				<aside className="hidden xl:col-start-11 xl:col-end-13 xl:block">
					<div className={sticky}>
						<OnThisPage headings={headings} label={t('onThisPage')} />
					</div>
				</aside>
			)}
		</div>
	);
}

/** A page (pages/, the main and footer menus' pages, the home page). */
function Page({ entry, links, media, shell }: Props) {
	const t = useTranslations('Entry');
	const badge = useStatusBadge(entry);
	const parsed = useBody(entry, links, media);
	const headings = parsed?.headings ?? [];
	const isHome = entry.path === homePath(shell, entry.lang);
	// a long page gets its contents beside it (not the home page, which runs full width)
	const contents = !isHome && headings.filter((h) => h.depth === 2).length >= 3 ? headings : [];
	// the site's "Show page titles" (API 2.4; before it, titles show): off, the note's own `# …` is the title
	const titled = showsTitles(shell, entry.lang);
	return (
		<article data-titled={titled ? undefined : 'false'}>
			{titled ? (
				<PageHeader title={entry.title} description={entry.description} size={isHome ? 'display' : 'page'} badge={badge} />
			) : (
				// the room above the body that the title block's top had; an editor's status badge stays
				<div className="page-grid pt-(--space-title) pb-4">
					{/* a page always has an h1: the entry's title, for screen readers, when the note has no `# …` */}
					{!parsed?.hasH1 && <h1 className="sr-only">{entry.title}</h1>}
					{badge && <p className="-ms-3 lg:col-start-3 lg:col-end-13">{badge.node}</p>}
				</div>
			)}
			{/* the image (if any) and its gap to the body; without one the body follows the title block */}
			<div className="page-grid [&:has(*)]:pb-8">
				<LeadImage entry={entry} media={media} className={`aspect-[16/9] lg:col-start-3 lg:col-end-13 ${isHome ? 'lg:aspect-[3/1]' : 'lg:aspect-[5/2]'}`} />
			</div>
			<div className="page-grid gap-y-8">
				{contents.length > 0 && (
					<aside className="hidden lg:col-span-2 lg:block">
						<div className={sticky}>
							<OnThisPage headings={contents} label={t('onThisPage')} />
						</div>
					</aside>
				)}
				<div className="min-w-0 space-y-12 lg:col-start-3 lg:col-end-10">
					{contents.length > 0 && <OnThisPageDisclosure headings={contents} className="lg:hidden" />}
					<Body parsed={parsed} media={media} />
					<Extra>
						<SubPages entry={entry} />
					</Extra>
				</div>
			</div>
			{isHome && (
				<Extra>
					<LatestPosts lang={entry.lang} />
				</Extra>
			)}
		</article>
	);
}

function SubPages({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const items = useQuery(() => subPages(entry));
	if (!items.length) return null;
	return (
		<nav aria-labelledby="subpages" className="space-y-4">
			<h2 id="subpages" className="text-xl font-semibold tracking-tight">
				{t('subpages')}
			</h2>
			<ul className="divide-y border-y">
				{items.map((c) => (
					<li key={c.path}>
						<CmsLink to={c.path} className="group flex flex-col gap-1 py-4">
							<span className="font-medium transition-colors duration-(--duration-fast) group-hover:text-signal">{c.title}</span>
							{c.description && <span className="text-sm text-muted-foreground">{c.description}</span>}
						</CmsLink>
					</li>
				))}
			</ul>
		</nav>
	);
}

/** A collection entry: an author, a category, or an entry of a collection of the site's own. */
function CollectionEntry({ entry, links, media, shell, scope }: Props) {
	const badge = useStatusBadge(entry);
	const parsed = useBody(entry, links, media);
	const cover = coverOf(entry, media);
	return (
		<article>
			<PageHeader title={entry.title} description={entry.description} badge={badge} cover={cover && { ...cover, round: true }} />
			{/* the tabs (when it is a blog's category) and the body together, so the body never moves down */}
			<Suspense fallback={<ContentColumn><BodySkeleton /></ContentColumn>}>
				<ContentColumn className="space-y-10">
					{/* no Suspense of its own (the body waits for it); a failed read leaves only the tabs out */}
					<ErrorBoundary fallback={nothing}>
						{scope ? <ScopedTabs scope={scope} lang={entry.lang} shell={shell} /> : <CollectionTabs entry={entry} />}
					</ErrorBoundary>
					<Properties data={entry.data} />
					<Body parsed={parsed} media={media} />
					<Extra fallback={<GridSkeleton />}>
						{scope ? <ScopedPosts scope={scope} lang={entry.lang} /> : <LinkingPosts entry={entry} />}
					</Extra>
				</ContentColumn>
			</Suspense>
		</article>
	);
}

/** A category of a blog lays out like the blog's overview: tabs, then the cards. */
function CollectionTabs({ entry }: { entry: EntryRow }) {
	const { base, overview, isCategory } = useQuery(() => linking(entry));
	if (!isCategory || !base || !overview) return null;
	return <Tabs base={base} lang={entry.lang} overview={overview} current={entry.path} />;
}

function Tabs({ base, lang, overview, current }: { base: string; lang: string; overview: string; current: string }) {
	const tabs = useQuery(() => categoryTabs(base, lang));
	return <CategoryTabs categories={tabs} overview={overview} current={current} />;
}

/** The tabs of a category under a content base: the base's categories, each under the base too. */
function ScopedTabs({ scope, lang, shell }: { scope: Scope; lang: string; shell: Shell }) {
	const prefix = shell.sites.find((s) => s.lang === lang)?.prefix ?? '';
	const tabs = useQuery(() => categoryTabs(scope.base, lang)).map((c) => ({ ...c, path: scopedAddress(scope.overview, c.path, prefix) }));
	return <CategoryTabs categories={tabs} overview={scope.overview} current={scope.path} />;
}

/** A category under a content base lists only that base's posts. */
function ScopedPosts({ scope, lang }: { scope: Scope; lang: string }) {
	const t = useTranslations('Entry');
	const cards = useCards(useQuery(() => scopedPosts(scope, lang)));
	if (!cards.length) return null;
	return (
		<section aria-labelledby="posts">
			<h2 id="posts" className="sr-only">
				{t('posts')}
			</h2>
			<PostGrid cards={cards} step={12} headingLevel={3} />
		</section>
	);
}

function LinkingPosts({ entry }: { entry: EntryRow }) {
	const t = useTranslations('Entry');
	const { posts, isCategory } = useQuery(() => linking(entry));
	const cards = useCards(posts);
	if (!cards.length) return null;
	return (
		<section aria-labelledby="posts" className={isCategory ? undefined : 'space-y-8'}>
			<h2 id="posts" className={isCategory ? 'sr-only' : 'text-2xl font-semibold tracking-tight'}>
				{t('posts')}
			</h2>
			<PostGrid cards={cards} step={12} headingLevel={3} />
		</section>
	);
}

/** The properties of a collection entry, labelled through messages (Entry.property.<key>) or by name. */
function Properties({ data }: { data: EntryRow['data'] }) {
	const t = useTranslations('Entry');
	const rows = Object.entries(data ?? {}).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length));
	if (!rows.length) return null;
	// a CMS property name, so not a known message key: looked up, else shown by name
	const label = (key: string) => {
		const id = `property.${key}` as Parameters<typeof t>[0];
		return t.has(id) ? t(id) : sentenceCase(key);
	};
	return (
		<section aria-label={t('properties')} className="max-w-(--measure)">
			<dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 border-t pt-4 text-sm">
				{rows.map(([key, value]) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label(key)}</dt>
						<dd className="break-words">
							{(Array.isArray(value) ? value : [value]).map((v, i) => {
								const s = typeof v === 'string' ? v : JSON.stringify(v);
								return (
									<span key={i}>
										{i > 0 && ', '}
										{/^https?:\/\//.test(s) ? (
											<a href={s} rel="noopener" className="underline hover:text-signal">
												{s.replace(/^https?:\/\//, '')}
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
