/**
 * Commands that write notes: new notes in pages, content bases and collections, child pages and
 * chapters, media notes, new bases and collections, the dashboard and the property types. Notes are
 * written with Obsidian's API (vault.create, fileManager.processFrontMatter), so the YAML is Obsidian's own.
 */
import { type App, FuzzySuggestModal, Modal, Notice, normalizePath, Setting, TFile } from 'obsidian';
import { checkAll, checkNote, type Finding, isAttachment } from './check';
import { type Area, collectionOf, homeFolder, isFolderNote, linkPropertiesOf, locate, type Location } from './config';
import { dashboardBase } from './dashboard';
import { pluginState, setPropertyTypes } from './internal';
import { addCollection, addContentBase, createMissingFolders, ensureFolder, NameModal } from './manage';
import type SupabaseCmsPlugin from './main';
import { type NoteKind, PROPERTIES } from './schema/properties';
import { isImage, kindOf, parseLink } from './schema/validate';
import { insertChapter, newFrontmatter, safeFileName } from './templates';

/** Where a new note can go: the pages, a content base or a collection. */
interface Target {
	area: Area;
	name: string;
	label: string;
}

class TitleModal extends Modal {
	private value = '';

	constructor(app: App, private heading: string, private done: (title: string) => void) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		new Setting(this.contentEl).setName('Title').addText((text) => {
			text.inputEl.addEventListener('keydown', (e) => {
				if (e.key === 'Enter') {
					e.preventDefault();
					this.submit();
				}
			});
			text.onChange((v) => (this.value = v));
			window.setTimeout(() => text.inputEl.focus(), 0);
		});
		new Setting(this.contentEl).addButton((b) => b.setButtonText('Create').setCta().onClick(() => this.submit()));
	}

	private submit(): void {
		if (this.value.trim() === '') return;
		this.close();
		this.done(this.value.trim());
	}
}

class FindingsModal extends Modal {
	constructor(app: App, private heading: string, private findings: Finding[]) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		if (this.findings.length === 0) {
			this.contentEl.createEl('p', { text: 'No problems found.' });
		}
		const list = this.contentEl.createEl('ul');
		for (const f of this.findings) {
			const item = list.createEl('li');
			const link = item.createEl('a', { text: f.file.path, href: '#' });
			link.addEventListener('click', (e) => {
				e.preventDefault();
				this.close();
				void this.app.workspace.getLeaf(false).openFile(f.file);
			});
			item.appendText(` — ${f.message} (${f.code})`);
		}
		this.contentEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'Some problems are only found by the database (taken addresses, loops in "up"): see the cms_issues view.',
		});
	}
}

/** folder/name.md, or folder/name 1.md, folder/name 2.md, ... if taken. */
function availablePath(app: App, folder: string, name: string): string {
	const base = normalizePath(folder === '' ? name : `${folder}/${name}`);
	let path = `${base}.md`;
	for (let i = 1; app.vault.getAbstractFileByPath(path) !== null; i++) path = `${base} ${i}.md`;
	return path;
}

function wikilink(app: App, target: TFile, source: string): string {
	return `[[${app.metadataCache.fileToLinktext(target, source, true)}]]`;
}

/** Creates a note with the starting properties of where it goes. */
async function createNote(plugin: SupabaseCmsPlugin, folder: string, title: string, values: (path: string) => Record<string, unknown>, body = ''): Promise<TFile> {
	const { app, settings } = plugin;
	await ensureFolder(app, folder);
	const path = availablePath(app, folder, safeFileName(title));
	const loc = locate(path, settings);
	const kind: NoteKind = loc === null ? 'page' : kindOf(loc, settings);
	const links = loc === null ? [] : linkPropertiesOf(settings, loc);
	const typed = loc === null ? [] : (collectionOf(settings, loc)?.properties ?? []);
	const file = await app.vault.create(path, body);
	await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
		Object.assign(fm, newFrontmatter(kind, kind === 'media' ? '' : title, values(path), new Date(), links, typed));
		if (kind === 'media') delete fm['title'];
	});
	return file;
}

/**
 * A multipage post: a folder in the base with a start page of the same name inside it, the layout
 * the Folder notes plugin (folder-notes 1.8.29, "{{folder_name}}" inside the folder) shows as the
 * folder's note. Created here rather than through Folder notes' command, which needs the folder to
 * exist and the plugin to run; the result is the same note either way.
 */
async function createMultipagePost(plugin: SupabaseCmsPlugin, base: string, title: string): Promise<TFile> {
	const { app } = plugin;
	const name = safeFileName(title);
	let folder = normalizePath(`${base}/${name}`);
	for (let i = 1; app.vault.getAbstractFileByPath(folder) !== null; i++) folder = normalizePath(`${base}/${name} ${i}`);
	await ensureFolder(app, folder);
	const start = folder.split('/').pop() ?? name;
	return createNote(plugin, folder, start, () => ({ title }));
}

async function open(app: App, file: TFile): Promise<void> {
	await app.workspace.getLeaf(false).openFile(file);
}

/** The open note, if the CMS processes it. */
function cmsNote(plugin: SupabaseCmsPlugin, file: TFile | null): { file: TFile; loc: Location; kind: NoteKind } | null {
	if (file === null || file.extension !== 'md') return null;
	const loc = locate(file.path, plugin.settings);
	return loc === null ? null : { file, loc, kind: kindOf(loc, plugin.settings) };
}

class TargetModal extends FuzzySuggestModal<Target> {
	constructor(app: App, private targets: Target[], private done: (t: Target) => void) {
		super(app);
		this.setPlaceholder('Where should the new note go?');
	}

	getItems(): Target[] {
		return this.targets;
	}

	getItemText(t: Target): string {
		return t.label;
	}

	onChooseItem(t: Target): void {
		this.done(t);
	}
}

function targets(plugin: SupabaseCmsPlugin): Target[] {
	const s = plugin.settings;
	return [
		...s.content.bases.map((b) => ({ area: 'content' as const, name: b.name, label: `Content: ${b.name}` })),
		{ area: 'page' as const, name: 'pages', label: 'Pages' },
		...s.collections.items.filter((c) => c.kind !== 'media').map((c) => ({ area: 'collection' as const, name: c.name, label: `Collection: ${c.name}` })),
	];
}

async function createMediaNote(plugin: SupabaseCmsPlugin, attachment: TFile): Promise<void> {
	const { app } = plugin;
	let width: number | null = null;
	let height: number | null = null;
	if (isImage(attachment.path)) {
		try {
			const img = new Image();
			img.src = app.vault.getResourcePath(attachment);
			await img.decode();
			width = img.naturalWidth || null;
			height = img.naturalHeight || null;
		} catch {
			// not decodable here (e.g. HEIC): size stays empty
		}
	}
	const media = plugin.settings.collections.items.find((c) => c.kind === 'media');
	const folder = media === undefined ? null : homeFolder(plugin.settings, 'collection', media.name);
	if (folder === null) {
		new Notice('There is no media collection in the settings.');
		return;
	}
	const file = await createNote(plugin, folder, attachment.basename, (path) => ({ file: wikilink(app, attachment, path), width, height }));
	await open(app, file);
}

export function registerCommands(plugin: SupabaseCmsPlugin): void {
	const { app } = plugin;

	plugin.addCommand({
		id: 'new-note',
		name: 'New note in…',
		callback: () =>
			new TargetModal(app, targets(plugin), (t) => {
				const folder = homeFolder(plugin.settings, t.area, t.name);
				if (folder === null) return;
				new TitleModal(app, `New note in ${t.label.toLowerCase()}`, (title) => {
					void createNote(plugin, folder, title, () => ({})).then((f) => open(app, f));
				}).open();
			}).open(),
	});
	plugin.addCommand({
		id: 'new-multipage-post',
		name: 'New multipage post in…',
		callback: () =>
			new TargetModal(app, targets(plugin).filter((t) => t.area === 'content'), (t) => {
				const base = homeFolder(plugin.settings, 'content', t.name);
				if (base === null) return;
				new TitleModal(app, `New multipage post in ${t.label.toLowerCase()}`, (title) => {
					void createMultipagePost(plugin, base, title).then((f) => open(app, f));
				}).open();
			}).open(),
	});
	plugin.addCommand({
		id: 'create-content-base',
		name: 'Create content base',
		callback: () =>
			new NameModal(app, 'New content base', 'Also the name of its folder and the first part of its addresses.', plugin.settings.content.bases.map((b) => b.name), (name) => {
				void addContentBase(plugin, name).then(() => new Notice(`Content base ${name} created.`));
			}).open(),
	});
	plugin.addCommand({
		id: 'create-collection',
		name: 'Create collection',
		callback: () =>
			new NameModal(app, 'New collection', 'Also the name of its folder. Its entries are the notes in that folder.', plugin.settings.collections.items.map((c) => c.name), (name) => {
				void addCollection(plugin, name).then(() => new Notice(`Collection ${name} created.`));
			}).open(),
	});
	plugin.addCommand({
		id: 'create-missing-folders',
		name: 'Create missing folders',
		callback: () => void createMissingFolders(plugin).then((text) => new Notice(text)),
	});

	plugin.addCommand({
		id: 'new-child-page',
		name: 'New page below this one',
		checkCallback: (checking) => {
			const parent = cmsNote(plugin, app.workspace.getActiveFile());
			// content nests by folder: a page goes below a start page or a section note, into its folder;
			// below a page that is a folder note, the new page goes into that folder too
			const byFolder = parent !== null && (parent.kind === 'content' || (parent.kind === 'page' && isFolderNote(parent.file.path)));
			const nests = parent !== null && (parent.kind === 'page' || (byFolder && isFolderNote(parent.file.path)) || collectionOf(plugin.settings, parent.loc)?.nested === true);
			if (parent === null || !nests) return false;
			if (!checking) {
				new TitleModal(app, 'New page below this one', (title) => {
					const here = parent.file.parent?.path === '/' ? '' : (parent.file.parent?.path ?? '');
					const folder = byFolder ? here : `${here}/${parent.file.basename}`.replace(/^\//, '');
					void createNote(plugin, folder, title, (path) => (byFolder ? {} : { up: wikilink(app, parent.file, path) })).then((f) => open(app, f));
				}).open();
			}
			return true;
		},
	});

	plugin.addCommand({
		id: 'new-next-chapter',
		name: 'New chapter after this one',
		checkCallback: (checking) => {
			const current = cmsNote(plugin, app.workspace.getActiveFile());
			if (current === null || (current.kind !== 'page' && current.kind !== 'content')) return false;
			if (!checking) {
				new TitleModal(app, 'New chapter after this one', (title) => {
					void (async () => {
						const fm = app.metadataCache.getFileCache(current.file)?.frontmatter ?? {};
						const target = parseLink(String(fm['next'] ?? ''));
						const following = target !== null && 'target' in target && target.target !== ''
							? app.metadataCache.getFirstLinkpathDest(target.target, current.file.path)
							: null;
						// the new chapter goes into the open note's folder; content notes nest by folder, not up
						const file = await createNote(plugin, current.file.parent?.path ?? '', title, (path) => {
							const created = insertChapter(fm['up'], wikilink(app, current.file, path), '', fm['next']).created;
							if (current.kind === 'content') delete created['up'];
							return created;
						});
						const links = insertChapter(fm['up'], '', wikilink(app, file, current.file.path), fm['next']);
						await app.fileManager.processFrontMatter(current.file, (cfm: Record<string, unknown>) => {
							Object.assign(cfm, links.current);
						});
						// the chapter that followed now comes after the new one
						if (following !== null && following.extension === 'md' && links.following !== null) {
							const prev = wikilink(app, file, following.path);
							await app.fileManager.processFrontMatter(following, (ffm: Record<string, unknown>) => {
								ffm['prev'] = prev;
							});
						}
						await open(app, file);
					})();
				}).open();
			}
			return true;
		},
	});

	plugin.addCommand({
		id: 'new-media-note',
		name: 'Describe this attachment (media note)',
		checkCallback: (checking) => {
			const file = app.workspace.getActiveFile();
			if (!isAttachment(file)) return false;
			if (!checking) void createMediaNote(plugin, file);
			return true;
		},
	});
	plugin.registerEvent(
		app.workspace.on('file-menu', (menu, file) => {
			if (!isAttachment(file)) return;
			menu.addItem((item) =>
				item
					.setTitle('Describe in a media note')
					.setIcon('image')
					.onClick(() => void createMediaNote(plugin, file)),
			);
		}),
	);

	plugin.addCommand({
		id: 'check-note',
		name: 'Check this note',
		checkCallback: (checking) => {
			const file = app.workspace.getActiveFile();
			if (file === null || file.extension !== 'md') return false;
			if (!checking) new FindingsModal(app, `Check: ${file.basename}`, checkNote(app, file, plugin.settings)).open();
			return true;
		},
	});
	plugin.addCommand({
		id: 'check-all',
		name: 'Check all content',
		callback: () => new FindingsModal(app, 'Check: all content', checkAll(app, plugin.settings)).open(),
	});

	plugin.addCommand({
		id: 'create-dashboard',
		name: 'Create dashboard',
		callback: () => void createDashboard(plugin),
	});
	plugin.addCommand({
		id: 'set-property-types',
		name: 'Set property types',
		callback: () => setTypes(plugin),
	});
}

export async function createDashboard(plugin: SupabaseCmsPlugin): Promise<void> {
	const { app } = plugin;
	const path = 'CMS.base';
	let file = app.vault.getAbstractFileByPath(path);
	if (!(file instanceof TFile)) {
		file = await app.vault.create(path, dashboardBase(plugin.settings, pluginState(app, 'bases-cms').enabled));
		new Notice(`Created ${path}.`);
	}
	if (file instanceof TFile) await app.workspace.getLeaf(false).openFile(file);
}

/** The built-in properties and every property the settings register, with their Obsidian types. */
export function propertyTypes(plugin: SupabaseCmsPlugin): Array<readonly [string, string]> {
	const s = plugin.settings;
	const types = new Map<string, string>(PROPERTIES.filter((p) => p.name !== 'tags' && p.name !== 'aliases').map((p) => [p.name, p.type]));
	for (const p of [...s.pages.properties, ...s.content.bases.flatMap((b) => b.properties)]) types.set(p.name, p.multiple ? 'multitext' : 'text');
	for (const p of s.collections.items.flatMap((c) => c.properties)) types.set(p.name, p.type);
	return [...types];
}

export function setTypes(plugin: SupabaseCmsPlugin): void {
	const n = setPropertyTypes(plugin.app, propertyTypes(plugin));
	new Notice(n === null ? 'This Obsidian version does not let plugins set property types.' : `Set the types of ${n} properties.`);
}
