// The home of a language when the reader may read no home page at all (cms_site.home_path is null),
// and the newest posts below the home page; ported from the starter's
// docs/components/cms/language-home.tsx.
import ArrowRightIcon from 'lucide-react/icons/arrow-right';
import { use } from 'react';
import { useTranslations } from 'use-intl';
import { CmsLink } from '@/components/site/cms-link';
import { ContentColumn } from '@/components/site/content-column';
import { PageHeader } from '@/components/site/page-header';
import { PostGrid } from '@/components/site/post-grid';
import type { Shell } from '@/cms/contract';
import { siteFor } from '@/cms/site';
import { useCards } from './cards-hook';
import { Extra } from './extra';
import { derived, entries, NO_ENTRIES, paths } from './data';
import { listingTitle, newestFirst } from './queries';

export function LanguageHome({ shell, lang }: { shell: Shell; lang: string }) {
	const site = siteFor(shell, lang);
	return (
		<div data-view="language-home">
			<PageHeader title={site?.title ?? null} description={site?.description} size="display" />
			<Extra>
				<LatestPosts lang={lang} browse />
			</Extra>
		</div>
	);
}

/** The language's lists and its first content base's newest six posts. */
function latest(lang: string) {
	return derived(`latest?${lang}`, async () => {
		const listings = (await paths()).filter((p) => p.lang === lang && p.kind === 'listing');
		const blog = listings.find((l) => l.area === 'content');
		const posts = blog ? (await entries({ area: 'content', base: blog.base, lang, depth: 0 })).sort(newestFirst).slice(0, 6) : await NO_ENTRIES;
		return { listings, blog, posts };
	});
}

// The newest six posts of the language's first content base as equal cards, a link to the overview;
// with `browse`, links to every list of the language below. In the content column.
export function LatestPosts({ lang, browse = false }: { lang: string; browse?: boolean }) {
	const t = useTranslations('Listing');
	const { listings, blog, posts } = use(latest(lang));
	const cards = useCards(posts);
	return (
		<ContentColumn className="mt-(--space-section) space-y-12">
			{cards.length > 0 && blog && (
				<section aria-labelledby="latest" className="space-y-8 border-t pt-10">
					<div className="flex items-baseline justify-between gap-4">
						<h2 id="latest" className="text-2xl font-semibold tracking-tight">
							{t('latest')}
						</h2>
						<CmsLink to={blog.path} className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-signal">
							{t('all')}
							<ArrowRightIcon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
						</CmsLink>
					</div>
					<PostGrid cards={cards} headingLevel={3} />
				</section>
			)}
			{browse && listings.length > 0 && (
				<nav aria-labelledby="browse" className="space-y-4 border-t pt-10">
					<h2 id="browse" className="text-xl font-semibold tracking-tight">
						{t('browse')}
					</h2>
					<ul className="flex flex-wrap gap-x-6 gap-y-2">
						{listings.map((l) => (
							<li key={l.path}>
								<CmsLink to={l.path} className="font-medium underline hover:text-signal">
									{listingTitle(l)}
								</CmsLink>
							</li>
						))}
					</ul>
				</nav>
			)}
		</ContentColumn>
	);
}
