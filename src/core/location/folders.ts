/** The folders the settings name. */
import type { CmsSettings } from '../settings/types';
import type { Area } from './locate';
import { join } from './paths';

/** The folder a new note of a page area, base or collection goes to. */
export function homeFolder(s: CmsSettings, area: Area, itemName: string): string | null {
	if (area === 'page') return s.pages.folder;
	if (area === 'content') {
		const b = s.content.bases.find((x) => x.name === itemName);
		return b ? join(s.content.folder, b.folder) : null;
	}
	const c = s.collections.items.find((x) => x.name === itemName);
	return c ? join(s.collections.folder, c.folder) : null;
}

/** The attachments folder of the area a note belongs to. */
export function attachmentsFolder(s: CmsSettings, area: Area): string {
	const a = area === 'page' ? s.pages : area === 'content' ? s.content : s.collections;
	// empty = the area has no attachments folder (not: the whole area is one)
	return a.attachments === '' ? '' : join(a.folder, a.attachments);
}

/** Every folder the settings name: the three areas, their attachments folders, each base and collection, each menu's. */
export function configuredFolders(s: CmsSettings): string[] {
	const folders = [
		s.pages.folder,
		s.content.folder,
		s.collections.folder,
		attachmentsFolder(s, 'page'),
		attachmentsFolder(s, 'content'),
		attachmentsFolder(s, 'collection'),
		...s.content.bases.map((b) => homeFolder(s, 'content', b.name) ?? ''),
		...s.collections.items.map((c) => homeFolder(s, 'collection', c.name) ?? ''),
		...s.menus.map((m) => join(s.pages.folder, m.key)),
	];
	return [...new Set(folders.filter((f) => f !== ''))];
}
