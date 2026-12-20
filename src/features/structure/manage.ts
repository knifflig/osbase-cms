/**
 * Changes to the registered areas that also touch the vault: adding a content base or collection
 * creates its folder, renaming moves it (src/adapters/vault.ts, moveFolder), removing only
 * unregisters. Used by the settings tab and the commands; every change is saved at once.
 */
import { normalizePath, TFolder } from 'obsidian';
import { createFile, ensureFolder, linkedNote } from '../../adapters/vault';
import { attachmentsFolder, configuredFolders, homeFolder, postAttachmentsFolder } from '../../core/location/folders';
import { defaultHome, FOOTER_MENU, FOOTER_PAGES, HOME_NOTE, newBase, newCollection, newMenuItem } from '../../core/settings/defaults';
import { mainLanguage } from '../../core/settings/names';
import type { Collection, ContentBase } from '../../core/settings/types';
import { logger } from '../../log/logger';
import type SupabaseCmsPlugin from '../../main';

const log = logger('structure');

/** What autosetup made, as a sentence. */
export function madeText(folders: number, pages: readonly string[]): string {
	if (folders === 0 && pages.length === 0) return 'Everything is set up.';
	const f = folders === 0 ? '' : `Created ${folders} ${folders === 1 ? 'folder' : 'folders'}`;
	const n = pages.length === 0 ? '' : `${pages.length === 1 ? 'the page' : 'the pages'} ${pages.join(', ')}`;
	return `${f === '' ? 'Created ' + n : f + (n === '' ? '' : ' and ' + n)}.`;
}

/** The folders of multipage posts (subfolders of each base) that should have their own attachments folder. */
function postAttachmentFolders(plugin: SupabaseCmsPlugin): string[] {
	const { app, settings } = plugin;
	return settings.content.bases.flatMap((b) => {
		const base = homeFolder(settings, 'content', b.name);
		const folder = base === null ? null : app.vault.getFolderByPath(normalizePath(base));
		if (folder === null) return [];
		return folder.children.filter((c): c is TFolder => c instanceof TFolder && c.path !== attachmentsFolder(settings, 'content', b.name)).map((c) => postAttachmentsFolder(settings, b.name, c.name)).filter((f) => f !== '');
	});
}

/**
 * Autosetup: creates every folder the settings name that is missing (attachments folders included,
 * and each multipage post's own one while that option is on), the default home pages, and, while the
 * footer menu is empty, the draft footer pages in the pages folder, listed in the footer menu. Says
 * what it made.
 */
export async function autosetup(plugin: SupabaseCmsPlugin): Promise<string> {
	const { app, settings } = plugin;
	let made = 0;
	for (const folder of [...configuredFolders(settings), ...postAttachmentFolders(plugin)]) {
		if (app.vault.getAbstractFileByPath(normalizePath(folder)) === null) {
			await ensureFolder(app, folder);
			made++;
		}
	}
	const pages: string[] = [];
	for (const l of settings.site.languages) {
		const home = await ensureLanguageHome(plugin, l.code);
		if (home !== null) pages.push(home);
	}
	// the footer's pages only while the footer menu is empty: never again once the user listed or removed them
	const footer = settings.menus.find((m) => m.key === FOOTER_MENU);
	if (footer !== undefined && footer.items.length === 0) {
		for (const title of FOOTER_PAGES) {
			const path = normalizePath(`${settings.pages.folder}/${title}.md`);
			if (app.vault.getAbstractFileByPath(path) === null) {
				await createFile(app, path, `---\ntitle: ${title}\ndescription: \ndraft: true\n---\n`);
				pages.push(path);
			}
			footer.items.push(newMenuItem(path));
		}
		await plugin.saveSettings();
	}
	log.info('Autosetup: created {folders} folders, {pages} pages.', { folders: made, pages: pages.length, paths: pages });
	return madeText(made, pages);
}

/**
 * A language's default home page, pages/home.md (main language) or pages/home.<code>.md (a translation
 * of home, in that language), as a draft: only while the language's Home page setting is still the
 * default (the path, or version 3's [[home]] link) and nothing answers it. Returns its path if it was created.
 */
export async function ensureLanguageHome(plugin: SupabaseCmsPlugin, code: string): Promise<string | null> {
	const { app, settings } = plugin;
	const lang = settings.site.languages.find((l) => l.code === code);
	const main = code === mainLanguage(settings);
	const name = main ? HOME_NOTE : `${HOME_NOTE}.${code}`;
	const isDefault = lang !== undefined && (lang.home === defaultHome(code, main, settings.pages.folder) || lang.home === `[[${name}]]`);
	if (!isDefault || linkedNote(app, lang.home) !== null) {
		log.debug('No home page needed for {code}.', { code });
		return null;
	}
	const path = normalizePath(`${settings.pages.folder}/${name}.md`);
	if (app.vault.getAbstractFileByPath(path) !== null) return null;
	await ensureFolder(app, settings.pages.folder);
	await createFile(app, path, main
		? '---\ntitle: Home\ndescription: \ndraft: true\n---\n'
		: `---\ntitle: Home\ndescription: \nlang: ${code}\ntranslationOf: "[[${HOME_NOTE}]]"\ndraft: true\n---\n`);
	log.info('Created the home page {path} for {code}.', { path, code });
	return path;
}

export async function addContentBase(plugin: SupabaseCmsPlugin, name: string): Promise<ContentBase> {
	const base: ContentBase = newBase(name);
	plugin.settings.content.bases.push(base);
	await plugin.saveSettings();
	await ensureFolder(plugin.app, homeFolder(plugin.settings, 'content', name) ?? '');
	log.info('Added the content base {name}.', { name });
	return base;
}

export async function addCollection(plugin: SupabaseCmsPlugin, name: string): Promise<Collection> {
	const collection: Collection = newCollection(name);
	plugin.settings.collections.items.push(collection);
	await plugin.saveSettings();
	await ensureFolder(plugin.app, homeFolder(plugin.settings, 'collection', name) ?? '');
	log.info('Added the collection {name}.', { name });
	return collection;
}
