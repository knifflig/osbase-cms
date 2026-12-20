/**
 * Autodiscover for menu items: fills an item's sub-items from the folder its target note is in (a
 * section's folder note: the folder of that name). The comparing and merging is pure
 * (src/core/menus.ts); this side reads the folder.
 */
import { type App, TFile, TFolder } from 'obsidian';
import { linkedNote } from '../../adapters/vault';
import { MenuDiscoverError } from '../../core/errors';
import { allAttachmentsFolders } from '../../core/location/folders';
import { applyDiscovery, type Discovery, discoverItems, needsChoice, targetKey } from '../../core/menus';
import type { CmsSettings, MenuItem, MenuSubItem } from '../../core/settings/types';
import { logger } from '../../log/logger';

const log = logger('structure');

/** The folder a target lists: the folder of a folder note, else the folder the note is in. */
export function discoverFolder(app: App, target: string): { folder: TFolder; note: TFile } {
	const note = linkedNote(app, target);
	const parent = note?.parent ?? null;
	if (note === null || parent === null || parent.isRoot()) throw new MenuDiscoverError(target.trim());
	return { folder: parent, note };
}

function sortKey(app: App, file: TFile): { order: number; title: string } {
	const fm = app.metadataCache.getFileCache(file)?.frontmatter;
	const order = Number(fm?.['order']);
	const title: unknown = fm?.['title'];
	return { order: Number.isFinite(order) && fm?.['order'] !== undefined && fm['order'] !== null ? order : Number.MAX_SAFE_INTEGER, title: typeof title === 'string' && title.trim() !== '' ? title.trim() : file.basename };
}

/**
 * The folder's notes and its subfolders' folder notes (the note named like its folder), without the
 * listing note itself and attachments folders, by `order`, then title, as vault-path targets.
 */
export function folderEntries(app: App, settings: CmsSettings, folder: TFolder, self: TFile): MenuSubItem[] {
	const attachments = new Set(allAttachmentsFolders(settings));
	const files = folder.children.flatMap((c): TFile[] => {
		if (c instanceof TFile) return c.extension === 'md' && c !== self ? [c] : [];
		if (c instanceof TFolder && !attachments.has(c.path)) {
			const note = app.vault.getFileByPath(`${c.path}/${c.name}.md`);
			return note === null ? [] : [note];
		}
		return [];
	});
	return files
		.map((f) => ({ f, k: sortKey(app, f) }))
		.sort((a, b) => a.k.order - b.k.order || a.k.title.localeCompare(b.k.title))
		.map(({ f }) => ({ label: '', target: f.path }));
}

/** What Autodiscover would change on a menu item. */
export function discoverFor(app: App, settings: CmsSettings, item: MenuItem): Discovery {
	const { folder, note } = discoverFolder(app, item.target);
	const found = folderEntries(app, settings, folder, note);
	const prefix = `${folder.path}/`.toLowerCase();
	// a listed target points into the folder if its note is there (wikilinks resolved, paths compared)
	const inFolder = (t: string) => (linkedNote(app, t)?.path ?? targetKey(t)).toLowerCase().startsWith(prefix);
	const d = discoverItems(item.items, found, inFolder);
	log.debug('Autodiscover in {folder}: {added} new, {missing} gone, {changed} changed.', { folder: folder.path, added: d.added.length, missing: d.missing.length, changed: d.changed.length });
	return d;
}

/**
 * Runs Autodiscover on a menu item: applies the result at once when nothing would be lost, otherwise
 * asks `choose` (remove missing? overwrite changed?); null from `choose` cancels. Says what happened.
 */
export async function autodiscover(app: App, settings: CmsSettings, item: MenuItem, choose: (d: Discovery) => Promise<{ remove: boolean; overwrite: boolean } | null>): Promise<'changed' | 'unchanged' | 'cancelled'> {
	const d = discoverFor(app, settings, item);
	const options = needsChoice(d) ? await choose(d) : { remove: false, overwrite: false };
	if (options === null) return 'cancelled';
	const next = applyDiscovery(item.items, d, options);
	if (JSON.stringify(next) === JSON.stringify(item.items)) return 'unchanged';
	item.items = next;
	log.info('Autodiscover set {count} sub-items for {target}.', { count: next.length, target: item.target });
	return 'changed';
}
