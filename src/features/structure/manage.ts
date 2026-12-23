/**
 * Changes to the registered areas that also touch the vault: adding a content base or collection
 * creates its folder, renaming moves it (src/adapters/vault.ts, moveFolder), removing only
 * unregisters. Used by the settings tab and the commands; every change is saved at once.
 */
import { normalizePath, TFolder } from 'obsidian';
import { filesIn } from '../../adapters/folders';
import { createFile, ensureFolder, linkedNote } from '../../adapters/vault';
import { attachmentsFolder, configuredFolders, homeFolder, postAttachmentsFolder } from '../../core/location/folders';
import { defaultHome, FOOTER_FOLDER, FOOTER_MENU, FOOTER_PAGES, HEADER_MENU, HEADER_PAGES, HOME_NOTE, isSignIn, newBase, newCollection, newMenuItem } from '../../core/settings/defaults';
import { locate } from '../../core/location/locate';
import { join } from '../../core/location/paths';
import { mainLanguage } from '../../core/settings/names';
import type { CmsSettings, Collection, ContentBase } from '../../core/settings/types';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';

const log = logger('structure');

/** What autosetup made, as a sentence. */
export function madeText(folders: number, pages: readonly string[]): string {
	if (folders === 0 && pages.length === 0) return 'Everything is set up.';
	const f = folders === 0 ? '' : `Created ${folders} ${folders === 1 ? 'folder' : 'folders'}`;
	const n = pages.length === 0 ? '' : `${pages.length === 1 ? 'the page' : 'the pages'} ${pages.join(', ')}`;
	return `${f === '' ? 'Created ' + n : f + (n === '' ? '' : ' and ' + n)}.`;
}

/** The folders of multipage posts (subfolders of each base) that should have their own attachments folder. */
function postAttachmentFolders(plugin: OsbaseCmsPlugin): string[] {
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
 * and each multipage post's own one while that option is on), the default home pages, and the starter
 * pages of the menus: while the footer menu is empty (but for its Sign in item), the draft footer pages
 * (Contact, Imprint, Privacy policy) in the pages folder's footer/ subfolder, listed in the footer menu;
 * while the header menu is empty, the draft page About us in the pages folder, listed in the header
 * menu. Both go before the Sign in item. A subfolder
 * without a folder note does not change a page's address (cms.rebuild), so they keep /contact etc.
 * A note of that name the pages folder holds already (an older vault's pages/Imprint.md, or About us
 * in another subfolder) is listed instead of a new one, so no two notes claim one address. Existing
 * files are never overwritten, and a menu the user changed gets nothing again. Says what it made.
 */
export async function autosetup(plugin: OsbaseCmsPlugin): Promise<string> {
	const made = await autosetupMade(plugin);
	return madeText(made.folders, made.pages);
}

/** Autosetup, returning what it made: the number of folders and the paths of the pages. */
export async function autosetupMade(plugin: OsbaseCmsPlugin): Promise<{ folders: number; pages: string[] }> {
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
	// the menus' pages only while a menu is empty: never again once the user listed or removed them
	for (const [key, folder, titles] of [[FOOTER_MENU, FOOTER_FOLDER, FOOTER_PAGES], [HEADER_MENU, '', HEADER_PAGES]] as const) {
		const menu = settings.menus.find((m) => m.key === key);
		// the Sign in item does not count, and the pages go before it (it stays last)
		if (menu === undefined || menu.items.some((i) => !isSignIn(i))) continue;
		const dir = join(settings.pages.folder, folder);
		for (const title of titles) {
			let path = existingPage(plugin, dir, title);
			if (path === null) {
				path = normalizePath(join(dir, `${title}.md`));
				await ensureFolder(app, dir);
				await createFile(app, path, `---\ntitle: ${title}\ndescription: \ndraft: true\n---\n`);
				pages.push(path);
			}
			const at = menu.items.findIndex(isSignIn);
			menu.items.splice(at === -1 ? menu.items.length : at, 0, newMenuItem(path));
		}
		await plugin.saveSettings();
	}
	log.info('Autosetup: created {folders} folders, {pages} pages.', { folders: made, pages: pages.length, paths: pages });
	return { folders: made, pages };
}

/**
 * The note `<title>.md` in the pages folder that a starter page would duplicate: the one in `dir`, else
 * the one directly in the pages folder (where versions before the footer folder put them), else any
 * other below it (first by path). Null when there is none.
 */
function existingPage(plugin: OsbaseCmsPlugin, dir: string, title: string): string | null {
	const { app, settings } = plugin;
	for (const p of [join(dir, `${title}.md`), join(settings.pages.folder, `${title}.md`)]) {
		const path = normalizePath(p);
		if (app.vault.getFileByPath(path) !== null) return path;
	}
	// a page only (locate): with the vault root as pages folder, a collection entry of that name is none
	const hits = filesIn(app, [settings.pages.folder], 'md').filter((f) => f.basename === title && locate(f.path, settings)?.area === 'page').map((f) => f.path).sort();
	return hits[0] ?? null;
}

/**
 * Whether a language's Home page setting is still the default (the path, or version 3's [[home]] link):
 * only then does Autosetup create the home page it names (ensureLanguageHome).
 */
export function hasDefaultHome(settings: CmsSettings, code: string): boolean {
	const lang = settings.site.languages.find((l) => l.code === code);
	const main = code === mainLanguage(settings);
	const name = main ? HOME_NOTE : `${HOME_NOTE}.${code}`;
	return lang !== undefined && (lang.home === defaultHome(code, main, settings.pages.folder) || lang.home === `[[${name}]]`);
}

/**
 * A language's default home page, pages/home.md (main language) or pages/home.<code>.md (a translation
 * of home, in that language), as a draft: only while the language's Home page setting is still the
 * default (the path, or version 3's [[home]] link) and nothing answers it. Returns its path if it was created.
 */
export async function ensureLanguageHome(plugin: OsbaseCmsPlugin, code: string): Promise<string | null> {
	const { app, settings } = plugin;
	const lang = settings.site.languages.find((l) => l.code === code);
	const main = code === mainLanguage(settings);
	const name = main ? HOME_NOTE : `${HOME_NOTE}.${code}`;
	if (lang === undefined || !hasDefaultHome(settings, code) || linkedNote(app, lang.home) !== null) {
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

export async function addContentBase(plugin: OsbaseCmsPlugin, name: string): Promise<ContentBase> {
	const base: ContentBase = newBase(name);
	plugin.settings.content.bases.push(base);
	await plugin.saveSettings();
	await ensureFolder(plugin.app, homeFolder(plugin.settings, 'content', name) ?? '');
	log.info('Added the content base {name}.', { name });
	return base;
}

export async function addCollection(plugin: OsbaseCmsPlugin, name: string): Promise<Collection> {
	const collection: Collection = newCollection(name);
	plugin.settings.collections.items.push(collection);
	await plugin.saveSettings();
	await ensureFolder(plugin.app, homeFolder(plugin.settings, 'collection', name) ?? '');
	log.info('Added the collection {name}.', { name });
	return collection;
}
