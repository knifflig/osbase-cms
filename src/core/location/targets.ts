/** Where "New note in…" can put a note. */
import type { CmsSettings } from '../settings/types';
import { homeFolder } from './folders';
import type { Area } from './locate';

/** Each content base, the pages folder and each collection except media, with its folder (null when the area has no folder). */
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
		{ area: 'page' as const, name: 'pages', label: 'Pages', folder: pages },
		...s.collections.items.filter((c) => c.kind !== 'media').map((c) => ({ area: 'collection' as const, name: c.name, label: `Collection: ${c.name}`, folder: homeFolder(s, 'collection', c.name) })),
	];
}
