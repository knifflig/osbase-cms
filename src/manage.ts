/**
 * Changes to the registered areas that also touch the vault: adding a content base or collection
 * creates its folder, renaming moves it (Obsidian updates the links), removing only unregisters.
 * Used by the settings tab and the commands; every change is saved at once.
 */
import { type App, ConfirmationModal, Modal, Notice, normalizePath, Setting, TFolder } from 'obsidian';
import { type Collection, configuredFolders, type ContentBase, homeFolder, nameProblem, newBase, newCollection } from './config';
import type SupabaseCmsPlugin from './main';

export async function ensureFolder(app: App, folder: string): Promise<void> {
	const path = normalizePath(folder);
	if (path === '' || path === '/' || app.vault.getAbstractFileByPath(path) !== null) return;
	await app.vault.createFolder(path);
}

/** Creates the folders of the settings and the default home page; says what it made. */
export async function createMissingFolders(plugin: SupabaseCmsPlugin): Promise<string> {
	let made = 0;
	for (const folder of configuredFolders(plugin.settings)) {
		if (plugin.app.vault.getAbstractFileByPath(normalizePath(folder)) === null) {
			await ensureFolder(plugin.app, folder);
			made++;
		}
	}
	const home = await ensureHomePage(plugin);
	if (made === 0 && home === null) return 'All folders exist.';
	const folders = made === 0 ? '' : `Created ${made} ${made === 1 ? 'folder' : 'folders'}`;
	const page = home === null ? '' : `the home page ${home}`;
	return `${folders === '' ? 'Created ' + page : folders + (page === '' ? '' : ' and ' + page)}.`;
}

/**
 * The default page: Home.md in the pages folder as the home page (slug index), unless a page already
 * has that slug or Home.md exists. Returns its path if it was created.
 */
export async function ensureHomePage(plugin: SupabaseCmsPlugin): Promise<string | null> {
	const { app, settings } = plugin;
	const folder = settings.pages.folder;
	const has = app.vault
		.getMarkdownFiles()
		.some((f) => f.path.startsWith(folder + '/') && app.metadataCache.getFileCache(f)?.frontmatter?.['slug'] === 'index');
	const path = normalizePath(`${folder}/Home.md`);
	if (has || app.vault.getAbstractFileByPath(path) !== null) return null;
	await ensureFolder(app, folder);
	await app.vault.create(path, '---\ntitle: Home\ndescription: \nslug: index\ndraft: true\n---\n');
	return path;
}

export async function addContentBase(plugin: SupabaseCmsPlugin, name: string): Promise<ContentBase> {
	const base: ContentBase = newBase(name);
	plugin.settings.content.bases.push(base);
	await plugin.saveSettings();
	await ensureFolder(plugin.app, homeFolder(plugin.settings, 'content', name) ?? '');
	return base;
}

export async function addCollection(plugin: SupabaseCmsPlugin, name: string): Promise<Collection> {
	const collection: Collection = newCollection(name);
	plugin.settings.collections.items.push(collection);
	await plugin.saveSettings();
	await ensureFolder(plugin.app, homeFolder(plugin.settings, 'collection', name) ?? '');
	return collection;
}

/**
 * Moves a folder of the settings to a new path, so that its notes go along (Obsidian rewrites the
 * links to them). Returns false and tells the user if the new path is taken.
 */
export async function moveFolder(app: App, from: string, to: string): Promise<boolean> {
	const source = app.vault.getAbstractFileByPath(normalizePath(from));
	if (!(source instanceof TFolder) || normalizePath(from) === normalizePath(to)) return true;
	if (app.vault.getAbstractFileByPath(normalizePath(to)) !== null) {
		new Notice(`${to} already exists; the folder ${from} and its setting stay as they were.`);
		return false;
	}
	const parent = to.includes('/') ? to.slice(0, to.lastIndexOf('/')) : '';
	await ensureFolder(app, parent);
	await app.fileManager.renameFile(source, normalizePath(to));
	return true;
}

/** Asks for a name; `taken` are the names already in use. */
export class NameModal extends Modal {
	private value = '';
	private error: HTMLElement | null = null;

	constructor(
		app: App,
		private heading: string,
		private description: string,
		private taken: readonly string[],
		private done: (name: string) => void,
		private reserved: readonly string[] = [],
		private check: (value: string) => string | null = (v) => nameProblem(v, taken, reserved),
		private field = 'Name',
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		new Setting(this.contentEl)
			.setName(this.field)
			.setDesc(this.description)
			.addText((text) => {
				text.inputEl.addEventListener('keydown', (e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
						this.submit();
					}
				});
				text.onChange((v) => {
					this.value = v;
					this.error?.setText('');
				});
				window.setTimeout(() => text.inputEl.focus(), 0);
			});
		this.error = this.contentEl.createDiv({ cls: 'mod-warning' });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((b) => b.setButtonText('Create').setCta().onClick(() => this.submit()));
	}

	private submit(): void {
		const problem = this.check(this.value);
		if (problem !== null) {
			this.error?.setText(problem);
			return;
		}
		this.close();
		this.done(this.value.trim());
	}
}

/** Asks before a change the user may not want (Obsidian's ConfirmationModal, 1.13); `confirm` runs on the action. */
export function confirmAction(app: App, heading: string, message: string, action: string, confirm: () => void): void {
	const modal = new ConfirmationModal(app);
	modal.setTitle(heading);
	modal.setContent(message);
	modal.addButton((b) => b.setButtonText(action).setDestructive().setCta().onClick(() => confirm()));
	modal.addCancelButton();
	modal.open();
}
