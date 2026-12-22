// What a page's view reads besides its own answer, asked ahead (the background warm-up,
// src/app/warm-up.ts): the same reads as the views (src/views/reads.ts), so opening the page later finds
// them in data.ts's cache and renders at once, without parts arriving one after the other. It answers
// with the page's images (cms_media rows), which the warm-up loads in its own queue
// (src/app/warm-images.ts). Never rejects.
import type { MediaRow, Resolved } from '@/cms/schemas';
import type { ListEntry } from './rows';
import { cardImage } from './cards';
import { categoryTabs } from './categories';
import { bookTree, cardsMedia, collectionItems, latest, linking, listingPosts, mayBeBook, pagerTitles, peopleMedia, peopleOf, relatedOf, subPages } from './reads';

const people = async (entry: Parameters<typeof peopleOf>[0], property: string) => peopleMedia(entry, property, await peopleOf(entry, property));

/** The images of a page: covers (its lead image, its cards' images) and the rest (body, people). */
export type PageImages = { covers: MediaRow[]; other: MediaRow[] };

export async function warmPage(page: Resolved, isHome = false): Promise<PageImages> {
	const covers: MediaRow[] = [];
	const other: MediaRow[] = [];
	// the cards' images in the cards' order (the first ones show first)
	const cards = async (items: readonly ListEntry[]) => {
		const media = await cardsMedia(items);
		for (const key of items.map(cardImage)) {
			const row = key ? media.get(key) : undefined;
			if (row) covers.push(row);
		}
	};
	const jobs: Promise<unknown>[] = [];
	if (page.kind === 'listing') {
		if (page.area === 'content') jobs.push(categoryTabs(page.base, page.lang), listingPosts(page.base, page.lang).then(cards));
		else jobs.push(collectionItems(page.base, page.lang).then(cards));
	} else if (page.kind === 'entry') {
		const { entry } = page;
		// the lead image (a banner, else the cover) first, then the files of the body
		const lead = entry.banner ?? entry.cover;
		for (const row of page.media) (row.key === lead ? covers : other).push(row);
		if (entry.area === 'content') {
			const book = mayBeBook(entry) ? await bookTree(entry.post ?? entry.path).catch(() => null) : null;
			if (!book)
				jobs.push(
					people(entry, 'authors').then((m) => void other.push(...m.values())),
					relatedOf(entry).then(cards),
				);
			if (entry.prev || entry.next) jobs.push(pagerTitles(entry));
		} else if (entry.area === 'collection') {
			jobs.push(
				linking(entry).then(async ({ posts, base, isCategory }) => {
					await cards(posts);
					if (isCategory && base) await categoryTabs(base, entry.lang);
				}),
			);
		} else {
			jobs.push(subPages(entry));
			if (isHome) jobs.push(latest(entry.lang).then(({ posts }) => cards(posts)));
		}
	}
	await Promise.allSettled(jobs);
	const image = (row: MediaRow) => row.kind === 'image';
	return { covers: covers.filter(image), other: other.filter(image) };
}
