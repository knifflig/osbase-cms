// Cards and people with their images: the cms_media rows of their covers in one request (data.ts), the
// images signed in one batch when they mount (src/media/signer.ts).
import { cardImage, linkedPeople, toCards, type Card, type Person } from './cards';
import { entries, mediaFor, NO_ENTRIES, useQuery } from './data';
import { storageKeys } from './queries';
import type { ListEntry } from './rows';

/** Cards for entries (suspends until their media rows are read). */
export function useCards(items: readonly ListEntry[]): Card[] {
	const media = useQuery(() => mediaFor(storageKeys(items.map(cardImage))));
	return toCards(items, media);
}

/** The people a link property of `entry` names (its authors), with their pictures. */
export function usePeople(entry: Pick<ListEntry, 'relations' | 'lang'>, property: string): Person[] {
	const items = entry.relations?.[property] ?? [];
	const all = useQuery(() => items.length ? entries({ area: 'collection', lang: entry.lang }) : NO_ENTRIES);
	const byPath = new Map(all.map((e) => [e.path, e]));
	const media = useQuery(() => mediaFor(storageKeys(items.map((i) => (i.path ? byPath.get(i.path)?.cover : null)))));
	return linkedPeople(entry, property, all, media);
}
