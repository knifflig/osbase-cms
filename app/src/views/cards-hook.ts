// Cards and people with their images: the cms_media rows of their covers in one request (data.ts), the
// images signed in one batch when they mount (src/media/signer.ts).
import { linkedPeople, toCards, type Card, type Person } from './cards';
import { useQuery } from './data';
import { cardsMedia, peopleMedia, peopleOf } from './reads';
import type { ListEntry } from './rows';

/** Cards for entries (suspends until their media rows are read). */
export function useCards(items: readonly ListEntry[]): Card[] {
	const media = useQuery(() => cardsMedia(items));
	return toCards(items, media);
}

/** The people a link property of `entry` names (its authors), with their pictures. */
export function usePeople(entry: Pick<ListEntry, 'relations' | 'lang'>, property: string): Person[] {
	const all = useQuery(() => peopleOf(entry, property));
	const media = useQuery(() => peopleMedia(entry, property, all));
	return linkedPeople(entry, property, all, media);
}
