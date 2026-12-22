// The reads of the views besides the page's own answer, one function each, so the views and the
// background warm-up (src/views/warm.ts) ask with the same keys of data.ts and share one answer.
import type { EntryRow } from '@/cms/schemas';
import { cardImage } from './cards';
import { categoryTabs } from './categories';
import { derived, entries, entriesAt, mediaFor, NO_ENTRIES, paths, postsLinkingTo } from './data';
import { CATEGORY, linkedPaths, newestFirst, postTree, relatedPosts, storageKeys } from './queries';
import type { ListEntry } from './rows';

export { categoryTabs };

/** The cms_media rows of the cards' images. */
export const cardsMedia = (items: readonly ListEntry[]) => mediaFor(storageKeys(items.map(cardImage)));

/** The collections' entries of a language (the people a post names). */
export const peopleOf = (entry: Pick<ListEntry, 'relations' | 'lang'>, property: string) =>
	(entry.relations?.[property]?.length ?? 0) > 0 ? entries({ area: 'collection', lang: entry.lang }) : NO_ENTRIES;

/** The cms_media rows of the pictures of the people a link property of `entry` names. */
export function peopleMedia(entry: Pick<ListEntry, 'relations'>, property: string, all: readonly ListEntry[]) {
	const byPath = new Map(all.map((e) => [e.path, e]));
	return mediaFor(storageKeys((entry.relations?.[property] ?? []).map((i) => (i.path ? byPath.get(i.path)?.cover : null))));
}

/** The pages of the multipage post `post` as a tree (null: a single post). */
export const bookTree = (post: string) => derived(`tree?${post}`, async () => postTree(post, await entries({ post })));

/** The titles of the previous and next page. */
export const pagerTitles = (entry: Pick<EntryRow, 'prev' | 'next'>) => entriesAt([entry.prev, entry.next].filter((p): p is string => !!p));

/** "Keep reading": three related posts of the same base. */
export const relatedOf = (entry: EntryRow) =>
	derived(`related?${entry.path}`, async () => relatedPosts(entry, await entries({ area: 'content', base: entry.base, lang: entry.lang }), 3));

/** The sub-pages of a page. */
export const subPages = (entry: Pick<EntryRow, 'path' | 'lang'>) => entries({ area: 'page', parent: entry.path, lang: entry.lang });

/** The posts of a content base's overview, newest first. */
export const listingPosts = (base: string, lang: string) =>
	derived(`posts?${lang}\n${base}`, async () => (await entries({ area: 'content', base, lang, depth: 0 })).sort(newestFirst));

/** The entries of a public collection, in its order. */
export const collectionItems = (name: string, lang: string) =>
	derived(`collection?${lang}\n${name}`, async () =>
		(await entries({ area: 'collection', base: name, lang })).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.title.localeCompare(b.title)),
	);

/** What a collection entry's page shows of the posts linking to it: are they a blog's category? */
export function linking(entry: Pick<EntryRow, 'path' | 'lang'>) {
	// never rejects (an empty answer instead): the entry's body waits for it (src/views/entry.tsx)
	return derived(`linking?${entry.lang}\n${entry.path}`, async () => {
		const posts = await postsLinkingTo(entry.path, entry.lang).catch(() => []);
		const base = posts[0]?.base;
		const overview = base ? (await paths().catch(() => [])).find((p) => p.kind === 'listing' && p.area === 'content' && p.base === base && p.lang === entry.lang) : undefined;
		const isCategory = !!overview && posts.some((p) => linkedPaths(p, CATEGORY).includes(entry.path));
		return { posts, base, overview: overview?.path ?? null, isCategory };
	});
}

/** The language's lists and its first content base's newest six posts. */
export function latest(lang: string) {
	return derived(`latest?${lang}`, async () => {
		const listings = (await paths()).filter((p) => p.lang === lang && p.kind === 'listing');
		const blog = listings.find((l) => l.area === 'content');
		const posts = blog ? (await entries({ area: 'content', base: blog.base, lang, depth: 0 })).sort(newestFirst).slice(0, 6) : await NO_ENTRIES;
		return { listings, blog, posts };
	});
}

/** Whether a content entry may belong to a multipage post: a chapter, or a start page with chapters. */
export const mayBeBook = (entry: Pick<EntryRow, 'post' | 'path' | 'next' | 'prev'>) => (!!entry.post && entry.post !== entry.path) || !!entry.next || !!entry.prev;
