/**
 * Autodiscover for a menu item's sub-items: compares the sub-items the item has with those its
 * folder offers, and merges them as the user chose. Own code: Obsidian has no menu model.
 */
import type { MenuSubItem } from './settings/types';

export interface Discovery {
	/** Found, not in the list yet. */
	added: MenuSubItem[];
	/** In the list, not found any more (only sub-items that point into the folder; others are the user's). */
	missing: MenuSubItem[];
	/** In the list and found, with another label than the one found. */
	changed: Array<{ item: MenuSubItem; found: MenuSubItem }>;
}

/** The note a target names, for comparing: trimmed, lower case, without [[ ]] and .md. */
export function targetKey(target: string): string {
	return target
		.trim()
		.replace(/^\[\[|\]\]$/g, '')
		.split('|')[0]!
		.trim()
		.replace(/\.md$/i, '')
		.toLowerCase();
}

/**
 * What autodiscovery would change. `found` is the folder's notes in their order; `inFolder` says
 * whether a listed target points into the folder (a sub-item the user added by hand that points
 * elsewhere is never missing).
 */
export function discoverItems(existing: readonly MenuSubItem[], found: readonly MenuSubItem[], inFolder: (target: string) => boolean): Discovery {
	const have = new Map(existing.map((i) => [targetKey(i.target), i]));
	const seen = new Set(found.map((f) => targetKey(f.target)));
	const added = found.filter((f) => !have.has(targetKey(f.target)));
	const missing = existing.filter((i) => !seen.has(targetKey(i.target)) && inFolder(i.target));
	const changed = found.flatMap((f) => {
		const item = have.get(targetKey(f.target));
		return item !== undefined && item.label.trim() !== '' && item.label.trim() !== f.label.trim() ? [{ item, found: f }] : [];
	});
	return { added, missing, changed };
}

/** Whether applying a discovery could lose something the user made, so they must choose first. */
export function needsChoice(d: Discovery): boolean {
	return d.missing.length > 0 || d.changed.length > 0;
}

/**
 * The sub-items after autodiscovery: the existing list in its order (without the missing ones when
 * `remove`, with the found labels when `overwrite`), then the added ones in the folder's order.
 */
export function applyDiscovery(existing: readonly MenuSubItem[], d: Discovery, options: { remove: boolean; overwrite: boolean }): MenuSubItem[] {
	const missing = new Set(d.missing);
	const labels = new Map(d.changed.map((c) => [c.item, c.found.label]));
	return [
		...existing.filter((i) => !(options.remove && missing.has(i))).map((i) => (options.overwrite && labels.has(i) ? { ...i, label: labels.get(i)! } : { ...i })),
		...d.added.map((a) => ({ ...a })),
	];
}
