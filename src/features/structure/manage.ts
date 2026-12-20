/**
 * Changes to the registered areas that also touch the vault: adding a content base or collection
 * creates its folder, renaming moves it (src/adapters/vault.ts, moveFolder), removing only
 * unregisters. Used by the settings tab and the commands; every change is saved at once.
 */
import { normalizePath } from 'obsidian';
import { createFile, ensureFolder, linkedNote } from '../../adapters/vault';
import { configuredFolders, homeFolder } from '../../core/location/folders';
import { defaultHome, FOOTER_MENU, FOOTER_PAGES, HOME_NOTE, newBase, newCollection } from '../../core/settings/defaults';
import { mainLanguage } from '../../core/settings/names';
import type { Collection, ContentBase } from '../../core/settings/types';
import { logger } from '../../log/logger';
import type SupabaseCmsPlugin from '../../main';

const log = logger('structure');

/** What createMissingFolders made, as a sentence. */
export function madeText(folders: number, pages: readonly string[]): string {
	if (folders === 0 && pages.length === 0) return 'All folders exist.';
	const f = folders === 0 ? '' : `Created ${folders} ${folders === 1 ? 'folder' : 'folders'}`;
	const n = pages.length === 0 ? '' : `${pages.length === 1 ? 'the page' : 'the pages'} ${pages.join(', ')}`;
	return `${f === '' ? 'Created ' + n : f + (n === '' ? '' : ' and ' + n)}.`;
}

/** Creates the folders of the settings and the default pages (home pages, footer pages); says what it made. */
export async function createMissingFolders(plugin: SupabaseCmsPlugin): Promise<string> {
	const { app, settings } = plugin;
	const footer = normalizePath(`${settings.pages.folder}/${FOOTER_MENU}`);
	const newFooter = app.vault.getAbstractFileByPath(footer) === null;
	let made = 0;
	for (const folder of configuredFolders(settings)) {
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
	// the footer's pages only in a footer folder made just now: never again after the user removed them
	if (newFooter) {
		for (const title of FOOTER_PAGES) {
			const path = normalizePath(`${footer}/${title}.md`);
			if (app.vault.getAbstractFileByPath(path) !== null) continue;
			await createFile(app, path, `---\ntitle: ${title}\ndescription: \ndraft: true\n---\n`);
			pages.push(path);
		}
	}
	log.info('Created missing folders: {folders} folders, {pages} pages.', { folders: made, pages: pages.length, paths: pages });
	return madeText(made, pages);
}

/**
 * A language's default home page, pages/home.md (main language) or pages/home.<code>.md (a translation
 * of home, in that language), as a draft: only while the language's Home page setting is still the
 * default link and nothing answers it. Returns its path if it was created.
 */
export async function ensureLanguageHome(plugin: SupabaseCmsPlugin, code: string): Promise<string | null> {
	const { app, settings } = plugin;
	const lang = settings.site.languages.find((l) => l.code === code);
	const main = code === mainLanguage(settings);
	if (lang === undefined || lang.home !== defaultHome(code, main) || linkedNote(app, lang.home) !== null) {
		log.debug('No home page needed for {code}.', { code });
		return null;
	}
	const path = normalizePath(`${settings.pages.folder}/${main ? HOME_NOTE : `${HOME_NOTE}.${code}`}.md`);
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
