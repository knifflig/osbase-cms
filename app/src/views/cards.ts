// What a card shows of a post, a page or a collection entry, and a post's people; ported from the
// starter's docs/lib/cms/cards.ts. Pure: the views pass the cms_media rows data.ts fetched.
import { CATEGORY } from './queries';
import type { ListEntry, MediaRow } from './rows';

export type Card = {
	path: string;
	title: string;
	description: string | null;
	date: string | null;
	/** the first category the entry links to, for the card's meta line */
	category: { title: string; path: string | null } | null;
	/** the multipage post a page belongs to (shown above a chapter's title) */
	postTitle: string | null;
	image: MediaRow | undefined;
	imageAlt: string;
};

/** The image key of a card: the cover, else the banner. */
export const cardImage = (e: Pick<ListEntry, 'cover' | 'banner'>): string | null => e.cover ?? e.banner;

/** Cards for entries, with their images from `media` (cms_media rows by key). */
export function toCards(items: readonly ListEntry[], media: ReadonlyMap<string, MediaRow>): Card[] {
	return items.map((e) => {
		const key = cardImage(e);
		const category = e.relations?.[CATEGORY]?.[0];
		return {
			path: e.path,
			title: e.title,
			description: e.description || e.excerpt || null,
			date: e.date,
			category: category ? { title: category.title, path: category.path } : null,
			postTitle: e.post && e.post !== e.path ? e.post_title : null,
			image: key ? media.get(key) : undefined,
			imageAlt: (e.cover ? e.cover_alt : e.banner_alt) ?? '',
		};
	});
}

/** A person a post names in a link property (its authors), with the person's picture when it has one. */
export type Person = { title: string; path: string | null; image: MediaRow | undefined; description: string | null };

/** The entries a link property of `entry` points at, from `all` (the collections' entries). */
export function linkedPeople(entry: Pick<ListEntry, 'relations'>, property: string, all: readonly ListEntry[], media: ReadonlyMap<string, MediaRow>): Person[] {
	const byPath = new Map(all.map((e) => [e.path, e]));
	return (entry.relations?.[property] ?? []).map((item) => {
		const e = item.path ? byPath.get(item.path) : undefined;
		return { title: item.title, path: item.path, description: e?.description ?? null, image: e?.cover ? media.get(e.cover) : undefined };
	});
}
