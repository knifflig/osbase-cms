/** The folders the settings name. */
import type { CmsSettings } from '../settings/types';
import type { Area, Location } from './locate';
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

/**
 * The attachments folder of the pages, of a content base or of a collection: inside its own folder.
 * '' = it has none (not: the whole folder is one).
 */
export function attachmentsFolder(s: CmsSettings, area: Area, itemName: string): string {
	const home = homeFolder(s, area, itemName);
	const own = area === 'page' ? s.pages.attachments : area === 'content' ? s.content.bases.find((b) => b.name === itemName)?.attachments : s.collections.items.find((c) => c.name === itemName)?.attachments;
	return home === null || own === undefined || own === '' ? '' : join(home, own);
}

/** Every attachments folder the settings name (not those of multipage posts: see postAttachmentsFolder). */
export function allAttachmentsFolders(s: CmsSettings): string[] {
	const folders = [
		attachmentsFolder(s, 'page', 'pages'),
		...s.content.bases.map((b) => attachmentsFolder(s, 'content', b.name)),
		...s.collections.items.map((c) => attachmentsFolder(s, 'collection', c.name)),
	];
	return [...new Set(folders.filter((f) => f !== ''))];
}

/** Whether a vault path lies in an attachments folder: an area's, or a multipage post's own. */
export function inAttachmentsFolder(s: CmsSettings, path: string): boolean {
	if (allAttachmentsFolders(s).some((a) => path.startsWith(`${a}/`))) return true;
	return s.content.bases.some((b) => {
		const base = homeFolder(s, 'content', b.name);
		if (base === null || !path.startsWith(`${base}/`)) return false;
		const post = path.slice(base.length + 1).split('/')[0] ?? '';
		const own = postAttachmentsFolder(s, b.name, post);
		return own !== '' && path.startsWith(`${own}/`);
	});
}

/** The attachments folder of a multipage post, while Multipage content and its option are on; else ''. */
export function postAttachmentsFolder(s: CmsSettings, baseName: string, post: string): string {
	const pa = s.content.postAttachments;
	const base = homeFolder(s, 'content', baseName);
	if (!s.features.multipage || !pa.on || pa.folder === '' || base === null) return '';
	return join(join(base, post), pa.folder);
}

/**
 * Where new attachments of the note at `loc` go: its post's folder (Multipage content with
 * "Store attachments in folder"), else its base's, collection's or the pages' attachments folder.
 * null: the area has none, so Obsidian's own setting applies.
 */
export function attachmentFolderFor(s: CmsSettings, loc: Location): string | null {
	if (loc.area === 'content' && loc.post !== null) {
		const own = postAttachmentsFolder(s, loc.name, loc.post);
		if (own !== '') return own;
	}
	const f = attachmentsFolder(s, loc.area, loc.name);
	return f === '' ? null : f;
}

/** Every folder the settings name: the three areas, each base and collection, and their attachments folders. */
export function configuredFolders(s: CmsSettings): string[] {
	const folders = [
		s.pages.folder,
		s.content.folder,
		s.collections.folder,
		...s.content.bases.map((b) => homeFolder(s, 'content', b.name) ?? ''),
		...s.collections.items.map((c) => homeFolder(s, 'collection', c.name) ?? ''),
		...allAttachmentsFolders(s),
	];
	return [...new Set(folders.filter((f) => f !== ''))];
}

/**
 * The folders the CMS reads: the pages, the content and the collections folder. The plugin never
 * walks the whole vault, only these. '' (a folder at the vault root) means the root itself.
 */
export function cmsRoots(s: CmsSettings): string[] {
	return [...new Set([s.pages.folder, s.content.folder, s.collections.folder])];
}
