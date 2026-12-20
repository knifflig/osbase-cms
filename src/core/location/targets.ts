/** Where "New note in…" can put a note, and which menu a page belongs to. */
import type { CmsSettings } from '../settings/types';
import { homeFolder } from './folders';
import type { Area } from './locate';

/** Each content base, the pages folder, each menu's folder and each collection except media, with its folder (null when the area has no folder). */
export interface NoteTarget {
	area: Area;
	name: string;
	label: string;
	folder: string | null;
}

export function noteTargets(s: CmsSettings): NoteTarget[] {
	const pages = homeFolder(s, 'page', 'pages');
	return [
		...s.content.bases.map((b) => ({ area: 'content' as const, name: b.name, label: `Content: ${b.name}`, folder: homeFolder(s, 'content', b.name) })),
		{ area: 'page' as const, name: 'pages', label: 'Pages (in no menu)', folder: pages },
		...s.menus.map((m) => ({ area: 'page' as const, name: 'pages', label: `Menu: ${m.key}`, folder: pages === null ? null : `${pages}/${m.key}` })),
		...s.collections.items.filter((c) => c.kind !== 'media').map((c) => ({ area: 'collection' as const, name: c.name, label: `Collection: ${c.name}`, folder: homeFolder(s, 'collection', c.name) })),
	];
}

/** The menu a page belongs to: the first folder of its path below the pages folder, if a menu has that key. */
export function pageMenu(rel: string, s: CmsSettings): string | null {
	const first = rel.includes('/') ? rel.split('/')[0]! : null;
	return first !== null && s.menus.some((m) => m.key === first) ? first : null;
}
