// A listing (cms_resolve kind `listing`), ported from the starter's components/cms/listing-view.tsx:
// the overview of a content base (its posts, newest first: single posts and start pages of multipage
// posts) or of a public collection (its entries, in the collection's order), with the title and
// description the CMS settings give it. Posts show 12 at a time ("Show more"), with the categories as
// tabs above (each a page under the base: src/views/scoped.ts); a collection 24 at a time. The header shows at once; the cards follow.
import { Suspense } from 'react';
import { useTranslations } from 'use-intl';
import { CategoryTabs } from '@/components/site/category-tabs';
import { ContentColumn } from '@/components/site/content-column';
import { PageHeader } from '@/components/site/page-header';
import { PostGrid } from '@/components/site/post-grid';
import { useCards } from './cards-hook';
import { useQuery } from './data';
import { listingTitle } from './queries';
import { categoryTabs, collectionItems, listingPosts } from './reads';
import { scopedAddress } from './scope-path';
import type { ViewProps } from './types';

export default function ListingView({ page, shell, location }: ViewProps<'listing'>) {
	const prefix = shell.sites.find((s) => s.lang === page.lang)?.prefix ?? '';
	return (
		<div data-view="listing">
			{/* a blog's overview has the cover slot of its categories' pages (empty), so "All" and a category line up */}
			<PageHeader title={listingTitle(page)} description={page.description} cover={page.area === 'content' ? null : undefined} />
			<Suspense fallback={<GridSkeleton />}>{page.area === 'content' ? <Posts base={page.base} lang={page.lang} path={location.path} prefix={prefix} /> : <Collection name={page.base} lang={page.lang} />}</Suspense>
		</div>
	);
}

function Posts({ base, lang, path, prefix }: { base: string; lang: string; path: string; prefix: string }) {
	const t = useTranslations('Listing');
	const posts = useQuery(() => listingPosts(base, lang));
	// each category under this base (/en/recipes/categories/bread: only its recipes)
	const tabs = useQuery(() => categoryTabs(base, lang)).map((c) => ({ ...c, path: scopedAddress(path, c.path, prefix) }));
	const cards = useCards(posts);
	return (
		<ContentColumn className="space-y-10">
			<CategoryTabs categories={tabs} overview={path} current={path} />
			{cards.length ? <PostGrid cards={cards} step={12} lead /> : <p className="text-muted-foreground">{t('empty')}</p>}
		</ContentColumn>
	);
}

function Collection({ name, lang }: { name: string; lang: string }) {
	const t = useTranslations('Listing');
	const items = useQuery(() => collectionItems(name, lang));
	const cards = useCards(items);
	return <ContentColumn>{cards.length ? <PostGrid cards={cards} step={24} /> : <p className="text-muted-foreground">{t('empty')}</p>}</ContentColumn>;
}

export function GridSkeleton() {
	return (
		<ContentColumn>
			<div aria-hidden="true" data-skeleton="grid" className="grid gap-x-(--grid-gap) gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
				{[0, 1, 2].map((i) => (
					<div key={i} className="space-y-4">
						<div className="aspect-[3/2] rounded-lg bg-muted" />
						<div className="h-4 w-1/3 rounded bg-muted" />
						<div className="h-5 w-3/4 rounded bg-muted" />
					</div>
				))}
			</div>
		</ContentColumn>
	);
}
