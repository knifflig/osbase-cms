// A listing (cms_resolve kind `listing`), ported from the starter's docs/components/cms/listing-view.tsx:
// the overview of a content base (its posts, newest first: single posts and start pages of multipage
// posts) or of a public collection (its entries, in the collection's order), with the title and
// description the CMS settings give it. Posts show 12 at a time ("Show more"), with the categories as
// tabs above; a collection 24 at a time. The header shows at once; the cards follow.
import { Suspense } from 'react';
import { useTranslations } from 'use-intl';
import { CategoryTabs } from '@/components/site/category-tabs';
import { ContentColumn } from '@/components/site/content-column';
import { PageHeader } from '@/components/site/page-header';
import { PostGrid } from '@/components/site/post-grid';
import { useCards } from './cards-hook';
import { categoryTabs } from './categories';
import { derived, entries, useQuery } from './data';
import { listingTitle, newestFirst } from './queries';
import type { ViewProps } from './types';

export default function ListingView({ page, location }: ViewProps<'listing'>) {
	return (
		<div data-view="listing">
			<PageHeader title={listingTitle(page)} description={page.description} />
			<Suspense fallback={<GridSkeleton />}>{page.area === 'content' ? <Posts base={page.base} lang={page.lang} path={location.path} /> : <Collection name={page.base} lang={page.lang} />}</Suspense>
		</div>
	);
}

function Posts({ base, lang, path }: { base: string; lang: string; path: string }) {
	const t = useTranslations('Listing');
	const posts = useQuery(() => derived(`posts?${lang}\n${base}`, async () => (await entries({ area: 'content', base, lang, depth: 0 })).sort(newestFirst)));
	const tabs = useQuery(() => categoryTabs(base, lang));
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
	const items = useQuery(() => derived(`collection?${lang}\n${name}`, async () => (await entries({ area: 'collection', base: name, lang })).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.title.localeCompare(b.title))));
	const cards = useCards(items);
	return <ContentColumn>{cards.length ? <PostGrid cards={cards} step={24} /> : <p className="text-muted-foreground">{t('empty')}</p>}</ContentColumn>;
}

export function GridSkeleton() {
	return (
		<ContentColumn>
			<div aria-hidden="true" className="grid gap-x-(--grid-gap) gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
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
