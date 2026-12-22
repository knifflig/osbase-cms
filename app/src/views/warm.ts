// What a page's view reads besides its own answer, asked ahead (the background warm-up,
// src/app/warm-up.ts): the same reads as the views (src/views/reads.ts), so opening the page later finds
// them in data.ts's cache and renders at once, without parts arriving one after the other. Images are
// not loaded or signed here. Never rejects.
import type { Resolved } from '@/cms/schemas';
import { categoryTabs } from './categories';
import { bookTree, cardsMedia, collectionItems, latest, linking, listingPosts, mayBeBook, pagerTitles, peopleMedia, peopleOf, relatedOf, subPages } from './reads';

const people = async (entry: Parameters<typeof peopleOf>[0], property: string) => peopleMedia(entry, property, await peopleOf(entry, property));

export async function warmPage(page: Resolved, isHome = false): Promise<void> {
	const jobs: Promise<unknown>[] = [];
	if (page.kind === 'listing') {
		if (page.area === 'content') jobs.push(categoryTabs(page.base, page.lang), listingPosts(page.base, page.lang).then(cardsMedia));
		else jobs.push(collectionItems(page.base, page.lang).then(cardsMedia));
	} else if (page.kind === 'entry') {
		const { entry } = page;
		if (entry.area === 'content') {
			const book = mayBeBook(entry) ? await bookTree(entry.post ?? entry.path).catch(() => null) : null;
			if (!book) jobs.push(people(entry, 'authors'), relatedOf(entry).then(cardsMedia));
			if (entry.prev || entry.next) jobs.push(pagerTitles(entry));
		} else if (entry.area === 'collection') {
			jobs.push(
				linking(entry).then(async ({ posts, base, isCategory }) => {
					await cardsMedia(posts);
					if (isCategory && base) await categoryTabs(base, entry.lang);
				}),
			);
		} else {
			jobs.push(subPages(entry));
			if (isHome) jobs.push(latest(entry.lang).then(({ posts }) => cardsMedia(posts)));
		}
	}
	await Promise.allSettled(jobs);
}
