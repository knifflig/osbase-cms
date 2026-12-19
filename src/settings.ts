/**
 * The settings tab, built with Obsidian 1.13's declarative settings (`getSettingDefinitions`): every
 * value is a control, so the settings search finds it, and every list entry (content base,
 * collection, property, menu, menu item, language) is edited on its own sub-page, as Pretty
 * Properties does. Checked and not used: a hand-built `display()` (no search, no mobile pages) and
 * modals per entry (not found by search).
 *
 * Control keys are paths into the settings, e.g. `content.bases.0.route`; `getControlValue` and
 * `setControlValue` resolve them. Changes are saved at once. A changed folder is moved when typing
 * stops, so notes go along and Obsidian updates the links to them.
 */
import { AbstractInputSuggest, type App, debounce, Notice, PluginSettingTab, type SettingDefinitionItem, type SettingDefinitionList, type SettingDefinitionPage, type TFile } from 'obsidian';
import { createDashboard, setTypes } from './commands';
import { cleanFolder, codeProblem, type Collection, type ContentBase, homeFolder, isDefault, type LinkProperty, type ListName, listTitle, mainLanguage, type Menu, nameProblem, newLanguage, newMenu, type ValueType } from './config';
import { folderNotesMismatch, pluginState } from './internal';
import { PROPERTIES } from './schema/properties';
import { getJumpStatus } from './jump';
import type SupabaseCmsPlugin from './main';
import { addCollection, addContentBase, confirmAction, createMissingFolders, ensureFolder, ensureLanguageHome, moveFolder, NameModal } from './manage';
import { registerSiteSql } from './register';
import { REMOVAL_SQL, SETUP_SQL } from './sql';

export function copy(text: string, what: string): void {
	navigator.clipboard.writeText(text).then(
		() => new Notice(`${what} copied. Paste it into the SQL editor of your database.`),
		() => new Notice(`Could not copy the ${what}.`),
	);
}

/** Community plugins that work on the same properties: id, name, what they add. */
const OPTIONAL: ReadonlyArray<readonly [string, string, string]> = [
	['pretty-properties', 'Pretty Properties', 'Shows cover, banner and icon in the note.'],
	['obsidian-front-matter-title-plugin', 'Front Matter Title', 'Shows title instead of the file name.'],
	['breadcrumbs', 'Breadcrumbs', 'Shows up, next and prev as trail and chapter navigation.'],
	['bases-cms', 'Bases CMS', 'Shows the dashboard as cards with bulk publish.'],
	['folder-notes', 'Folder notes', 'Opens the start page of a multipage post when you click its folder.'],
];

const TYPE_NAMES: Record<ValueType, string> = {
	text: 'Text',
	multitext: 'List',
	number: 'Number',
	checkbox: 'Checkbox',
	date: 'Date',
	datetime: 'Date and time',
};

/** Names of the built-in properties: a registered property may not reuse them. */
const BUILTIN = PROPERTIES.map((p) => p.name);

function capital(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

function count(n: number, one: string, many: string): string {
	return `${n} ${n === 1 ? one : many}`;
}

/** A menu target: a note, or a content base or collection by name. */
type Target = { kind: 'note'; file: TFile } | { kind: 'base' | 'collection'; name: string };

/** Suggests menu targets: content bases, collections and notes. */
class TargetSuggest extends AbstractInputSuggest<Target> {
	constructor(app: App, private plugin: SupabaseCmsPlugin, private input: HTMLInputElement, private choose: (value: string) => void) {
		super(app, input);
	}

	protected getSuggestions(query: string): Target[] {
		const q = query.toLowerCase();
		const s = this.plugin.settings;
		const named: Target[] = [
			...s.content.bases.map((b) => ({ kind: 'base' as const, name: b.name })),
			...s.collections.items.filter((c) => c.public).map((c) => ({ kind: 'collection' as const, name: c.name })),
		].filter((t) => t.name.toLowerCase().includes(q));
		const notes: Target[] = this.app.vault
			.getMarkdownFiles()
			.filter((f) => f.path.toLowerCase().includes(q))
			.slice(0, 50)
			.map((file) => ({ kind: 'note', file }));
		return [...named, ...notes];
	}

	renderSuggestion(t: Target, el: HTMLElement): void {
		el.setText(t.kind === 'note' ? t.file.path : `${t.name} (${t.kind === 'base' ? 'content base' : 'collection'})`);
	}

	selectSuggestion(t: Target): void {
		const value = t.kind === 'note' ? `[[${this.app.metadataCache.fileToLinktext(t.file, '', true)}]]` : t.name;
		this.input.value = value;
		this.choose(value);
		this.close();
	}
}

type Path = Array<string | number>;

function parse(key: string): Path {
	return key.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

export class SupabaseCmsSettingTab extends PluginSettingTab {
	plugin: SupabaseCmsPlugin;
	/** Folder moves waiting for typing to stop: control key → the folder's path and the setting's value before the edit. */
	private moves = new Map<string, { from: string; value: unknown }>();
	private flushMoves = debounce(() => void this.applyMoves(), 1200, true);

	constructor(app: App, plugin: SupabaseCmsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
		this.icon = 'database';
	}

	// --- key paths --------------------------------------------------------------------------

	getControlValue(key: string): unknown {
		if (key === 'site.links') return this.plugin.settings.site.links.join('\n');
		let node: unknown = this.plugin.settings;
		for (const part of parse(key)) {
			if (typeof node !== 'object' || node === null) return undefined;
			node = (node as Record<string | number, unknown>)[part];
		}
		// dropdowns hold strings
		return /\.order$/.test(key) ? String(typeof node === 'number' ? node : 0) : node;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const named = /^(.*\.names)\.([^.]+)\.(title|description)$/.exec(key);
		if (named !== null) {
			const names = this.getControlValue(named[1]!) as Record<string, ListName> | undefined;
			if (names !== undefined && names[named[2]!] === undefined) names[named[2]!] = { title: '', description: '' };
		}
		const path = parse(key);
		const last = path[path.length - 1];
		let parent: unknown = this.plugin.settings;
		for (const part of path.slice(0, -1)) {
			if (typeof parent !== 'object' || parent === null) return;
			parent = (parent as Record<string | number, unknown>)[part];
		}
		if (typeof parent !== 'object' || parent === null || last === undefined) return;
		const target = parent as Record<string | number, unknown>;

		if (key === 'site.links') {
			this.plugin.settings.site.links = String(value).split('\n').map((l) => l.trim()).filter((l) => l !== '');
		} else if (this.isFolderKey(key)) {
			// remember where the folder was before this edit; move it once typing stops
			if (!this.moves.has(key)) this.moves.set(key, { from: this.folderOf(key), value: target[last] });
			target[last] = cleanFolder(String(value));
			this.flushMoves();
		} else if (/^collections\.items\.\d+\.name$/.test(key)) {
			const old = String(target[last]);
			target[last] = String(value).trim();
			this.renameCollection(old, String(value).trim());
		} else if (/^site\.languages\.\d+\.code$/.test(key)) {
			// stored in lower case, as normalizeSettings and the database compare codes; listing names follow
			const old = String(target[last]);
			target[last] = String(value).trim().toLowerCase();
			this.renameLanguage(old, String(target[last]));
		} else if (/\.order$/.test(key)) {
			if (Number.isFinite(Number(value)) && String(value).trim() !== '') target[last] = Number(value);
		} else {
			target[last] = typeof value === 'string' && !['label', 'title', 'description', 'coverAlt'].includes(String(last)) ? value.trim() : value;
		}
		await this.plugin.saveSettings();
		// list labels show these
		if (/^site\.languages\.\d+\.name$/.test(key)) this.update();
	}

	/** Keys whose value is (part of) a folder path: changing them moves the folder. A menu's key is its folder's name. */
	private isFolderKey(key: string): boolean {
		return /^(pages|content|collections)\.(folder|attachments)$/.test(key) || /^(content\.bases|collections\.items)\.\d+\.folder$/.test(key) || /^menus\.\d+\.key$/.test(key);
	}

	/** The vault path a folder key stands for, with the current settings. */
	private folderOf(key: string): string {
		const s = this.plugin.settings;
		const menu = /^menus\.(\d+)\.key$/.exec(key);
		if (menu !== null) {
			const k = s.menus[Number(menu[1])]?.key ?? '';
			return k === '' ? '' : [s.pages.folder, k].filter((p) => p !== '').join('/');
		}
		const m = /^(content\.bases|collections\.items)\.(\d+)\.folder$/.exec(key);
		if (m !== null) {
			const i = Number(m[2]);
			const name = m[1] === 'content.bases' ? s.content.bases[i]?.name : s.collections.items[i]?.name;
			return (name === undefined ? null : homeFolder(s, m[1] === 'content.bases' ? 'content' : 'collection', name)) ?? '';
		}
		const [area, field] = key.split('.') as ['pages' | 'content' | 'collections', 'folder' | 'attachments'];
		const a = s[area];
		// an empty attachments folder means none, not the area folder: nothing to move to
		if (field === 'attachments') return a.attachments === '' ? '' : [a.folder, a.attachments].filter((p) => p !== '').join('/');
		return a.folder;
	}

	private async applyMoves(): Promise<void> {
		const moves = [...this.moves];
		this.moves.clear();
		for (const [key, { from, value }] of moves) {
			const to = this.folderOf(key);
			if (from === '' || to === '' || from === to) continue;
			// the target exists: keep the folder and the setting where they were, so its notes stay processed
			if (!(await moveFolder(this.app, from, to))) await this.setRaw(key, value);
		}
		this.update();
	}

	/** Sets a value without the side effects of setControlValue (no folder move). */
	private async setRaw(key: string, value: unknown): Promise<void> {
		const path = parse(key);
		let node: unknown = this.plugin.settings;
		for (const part of path.slice(0, -1)) node = (node as Record<string | number, unknown>)[part];
		const last = path[path.length - 1];
		if (typeof node === 'object' && node !== null && last !== undefined) (node as Record<string | number, unknown>)[last] = value;
		await this.plugin.saveSettings();
	}

	/** Listing names follow a language whose code changed. */
	private renameLanguage(from: string, to: string): void {
		if (from === to) return;
		const s = this.plugin.settings;
		for (const item of [...s.content.bases, ...s.collections.items]) {
			const n = item.names[from];
			if (n === undefined) continue;
			delete item.names[from];
			item.names[to] = n;
		}
	}

	/** Properties of pages and content bases follow a renamed collection. */
	private renameCollection(from: string, to: string): void {
		const s = this.plugin.settings;
		for (const p of [...s.pages.properties, ...s.content.bases.flatMap((b) => b.properties)]) {
			if (p.collection === from) p.collection = to;
		}
	}

	private changed(): void {
		void this.plugin.saveSettings().then(() => this.update());
	}

	private move<T>(list: T[], from: number, to: number): void {
		const [item] = list.splice(from, 1);
		if (item === undefined) return;
		list.splice(to, 0, item);
		this.changed();
	}

	// --- definitions ------------------------------------------------------------------------

	getSettingDefinitions(): SettingDefinitionItem[] {
		const jump = getJumpStatus(this.app);
		const status = !jump.enabled
			? 'Not found. Install and set up SupaBase Jump first.'
			: jump.vaultId === null
				? 'Enabled, but it has no vault ID yet. Finish its setup first.'
				: jump.syncConfig === false
					? `Connected vault: ${jump.vaultId}. Turn on "Sync settings, themes and plugins" in SupaBase Jump: the database reads these settings from there.`
					: `Connected vault: ${jump.vaultId}`;
		return [
			{ name: 'Sync plugin', desc: status },
			this.sitePage(),
			this.pagesPage(),
			this.contentPage(),
			this.collectionsPage(),
			{
				type: 'group',
				heading: 'Vault',
				items: [
					{ name: 'Create dashboard', desc: 'CMS.base at the vault root, with a view per content base and collection, pages, drafts and scheduled notes.', action: () => void createDashboard(this.plugin) },
					{ name: 'Set property types', desc: 'Shows dates, checkboxes, lists and numbers with the right editor in the properties view, your own properties included.', action: () => setTypes(this.plugin) },
					{
						name: 'Create missing folders',
						desc: 'Creates every folder these settings name (with a folder per menu), each language\'s home page if its Home page setting still links the default note and it does not exist, and the draft footer pages when the footer folder is new.',
						action: () => void createMissingFolders(this.plugin).then((text) => new Notice(text)),
					},
				],
			},
			{
				type: 'group',
				heading: 'Optional plugins',
				items: OPTIONAL.map(([id, name, adds]) => {
					const state = pluginState(this.app, id);
					const wrong = id === 'folder-notes' && state.enabled ? (folderNotesMismatch(this.app) ?? []) : [];
					const status = `${state.enabled ? 'Enabled' : state.installed ? 'Installed, not enabled' : 'Not installed'}. ${adds}`;
					return {
						name,
						desc: wrong.length === 0 ? status : `${status} Change its settings: ${wrong.join('; ')}.`,
						status: wrong.length === 0 ? null : ('warning' as const),
					};
				}),
			},
			{
				type: 'group',
				heading: 'Database',
				items: [
					{ name: 'Copy setup SQL', desc: 'Step 1: creates the content model. Safe to run again after an update.', action: () => copy(SETUP_SQL, 'setup SQL') },
					{
						name: 'Copy registration SQL',
						desc: 'Step 2: makes this vault a site. The database then reads these settings.',
						disabled: () => getJumpStatus(this.app).vaultId === null,
						action: () => {
							const vaultId = getJumpStatus(this.app).vaultId;
							if (vaultId !== null) copy(registerSiteSql(vaultId), 'registration SQL');
						},
					},
					{ name: 'Copy removal SQL', desc: 'Deletes the content model from the database. Your synced notes stay untouched.', action: () => copy(REMOVAL_SQL, 'removal SQL') },
				],
			},
		];
	}

	/**
	 * The last row of an entry's sub-page: a Delete button, or for a default a note that it stays.
	 * Obsidian's list draws no visible delete control for page items, so every entry gets one here.
	 */
	private deleteRow(what: string, isDefault: boolean, message: string, remove: () => void): SettingDefinitionItem {
		if (isDefault) return { name: 'Default', desc: `${capital(what)} is a default: it can't be deleted or renamed.` };
		return {
			name: `Delete ${what}`,
			desc: message,
			render: (setting) => {
				setting.addButton((b) =>
					b
						.setButtonText('Delete')
						.setDestructive()
						.onClick(() =>
							confirmAction(this.app, `Delete ${what}`, message, 'Delete', () => {
								remove();
								this.leavePage();
							}),
						),
				);
			},
		};
	}

	/**
	 * Back to the list after deleting the entry whose sub-page is open. The settings API has no call for
	 * this (checked 1.13–1.15 typings), so it clicks the settings modal's own back button.
	 */
	private leavePage(): void {
		this.containerEl.ownerDocument.querySelector<HTMLElement>('.mod-settings .modal-setting-back-button')?.click();
	}

	/** onDelete of a list: refuses defaults, asks before anything else. */
	private listDelete(what: (i: number) => string, isDefault: (i: number) => boolean, message: (i: number) => string, remove: (i: number) => void): (i: number) => void {
		return (i) => {
			if (isDefault(i)) {
				new Notice(`${capital(what(i))} is a default and can't be deleted.`);
				return;
			}
			confirmAction(this.app, `Delete ${what(i)}`, message(i), 'Delete', () => remove(i));
		};
	}

	/** Shown name of an extra menu item: its label, else the target's title, else the target itself. */
	private itemTitle(target: string, label: string): string {
		if (label.trim() !== '') return label.trim();
		const t = target.trim();
		if (t === '') return 'New item';
		if (/^(https?:|mailto:)/i.test(t)) return t;
		const s = this.plugin.settings;
		if (s.content.bases.some((b) => b.name === t) || s.collections.items.some((c) => c.name === t)) return t;
		const link = t.replace(/^\[\[|\]\]$/g, '').split('|')[0]?.split('#')[0] ?? '';
		const file = this.app.metadataCache.getFirstLinkpathDest(link, '');
		if (file === null) return link;
		const title: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.['title'];
		return typeof title === 'string' && title.trim() !== '' ? title.trim() : file.basename;
	}

	private languageOptions(withAll: boolean): Record<string, string> {
		const s = this.plugin.settings.site;
		const options: Record<string, string> = withAll ? { '': 'Every language' } : {};
		for (const l of s.languages) options[l.code] = l.name.trim() === '' ? l.code : `${l.name.trim()} (${l.code})`;
		return options;
	}

	private sitePage(): SettingDefinitionItem {
		const s = this.plugin.settings.site;
		const isMain = (i: number) => i === 0;
		const deleted = 'Its notes keep their lang and addresses; the website no longer gets its title, description and menus.';
		return {
			type: 'page',
			name: 'Website',
			desc: 'Address, languages, icon and links of the website.',
			displayValue: () => this.plugin.settings.site.languages[0]?.title ?? '',
			items: [
				{ name: 'Address', desc: 'The URL of the website.', control: { type: 'text', key: 'site.url', placeholder: 'https://example.com' } },
				this.homeRow(0),
				{ name: 'Icon', desc: 'An emoji, a Lucide icon name or an image.', control: { type: 'text', key: 'site.icon' } },
				{ name: 'Cover', desc: 'Social image of the website: a link to an attachment.', control: { type: 'text', key: 'site.cover', placeholder: '[[cover.png]]' } },
				{ name: 'Cover alternative text', control: { type: 'text', key: 'site.coverAlt' } },
				{ name: 'Links', desc: 'Profiles and other sites, one URL per line.', control: { type: 'textarea', key: 'site.links' } },
				{
					name: 'Language prefix',
					desc: 'Which addresses start with their language. Changing it moves addresses; the old ones redirect to the new ones.',
					control: { type: 'dropdown', key: 'site.languagePrefix', options: { all: 'Every language (/en/…)', others: 'All but the main language' } },
				},
				{
					type: 'list',
					heading: 'Languages',
					desc: 'The first language is the main one: notes without lang are in it. Drag a language to the top, or open it and click Make main language, to change it.',
					emptyState: 'No languages.',
					items: s.languages.map((l, i) => ({
						type: 'page' as const,
						name: l.name.trim() || l.code,
						displayValue: () => (isMain(i) ? `${l.code}, main language` : l.code),
						items: [
							{ name: 'Name', desc: 'The language in its own words, as a language switcher shows it.', control: { type: 'text' as const, key: `site.languages.${i}.name`, placeholder: 'English' } },
							{
								name: 'Code',
								desc: 'As in lang, e.g. de.',
								control: {
									type: 'text' as const,
									key: `site.languages.${i}.code`,
									disabled: () => isMain(i),
									validate: (v: string) => codeProblem(v, this.plugin.settings.site.languages.filter((_, k) => k !== i).map((x) => x.code)) ?? undefined,
								},
							},
							{ name: 'Title', desc: 'The website title in this language.', control: { type: 'text' as const, key: `site.languages.${i}.title`, placeholder: 'My site' } },
							{ name: 'Description', desc: 'For search results and social cards.', control: { type: 'textarea' as const, key: `site.languages.${i}.description` } },
							this.homeRow(i),
							this.namesList(l.code),
							isMain(i)
								? { name: 'Main language', desc: "Notes without lang are in this language. It can't be deleted, and its code can't change: make another language the main one first." }
								: {
										name: 'Make main language',
										desc: 'Moves this language to the top. Notes without lang are then in it.',
										action: () => {
											this.move(this.plugin.settings.site.languages, i, 0);
											this.leavePage();
										},
									},
							...(isMain(i) ? [] : [this.deleteRow(`the language ${l.code}`, false, deleted, () => this.removeAt(this.plugin.settings.site.languages, i))]),
						],
					})),
					onDelete: this.listDelete(
						(i) => `the language ${this.plugin.settings.site.languages[i]?.code ?? ''}`,
						isMain,
						() => deleted,
						(i) => this.removeAt(this.plugin.settings.site.languages, i),
					),
					onReorder: (a, b) => this.move(this.plugin.settings.site.languages, a, b),
					addItem: {
						name: 'Add language',
						action: () =>
							new NameModal(this.app, 'New language', 'Its code, as in lang (e.g. de).', s.languages.map((l) => l.code), (code) => {
								const lang = newLanguage(code.trim().toLowerCase());
								this.plugin.settings.site.languages.push(lang);
								void this.plugin.saveSettings().then(() => ensureLanguageHome(this.plugin, lang.code)).then(() => this.update());
							}, [], (v) => codeProblem(v, this.plugin.settings.site.languages.map((l) => l.code)), 'Code').open(),
					},
				},
			],
		};
	}

	/** A language's home page: a link to a page; the main language must have one. */
	private homeRow(i: number): SettingDefinitionItem {
		return {
			name: 'Home page',
			desc: i === 0
				? 'The home page of the main language: a link to a page, e.g. [[home]].'
				: 'The home page in this language: a link to a page in this language. Empty: the main language\'s home page.',
			control: {
				type: 'text',
				key: `site.languages.${i}.home`,
				placeholder: i === 0 ? '[[home]]' : '',
				validate: (v) => (this.plugin.settings.site.languages[i] === this.plugin.settings.site.languages[0] && v.trim() === '' ? 'Choose the home page.' : undefined),
			},
		};
	}

	/** The titles and descriptions of the listings in one language: every content base and collection. */
	private namesList(code: string): SettingDefinitionList {
		const s = this.plugin.settings;
		const lists = [
			...s.content.bases.map((b, i) => ({ item: b, key: `content.bases.${i}.names.${code}` })),
			...s.collections.items.map((c, i) => ({ item: c, key: `collections.items.${i}.names.${code}` })).filter((x) => x.item.kind !== 'media'),
		];
		return {
			type: 'list',
			heading: 'Names',
			emptyState: 'No content bases or collections.',
			items: lists.map(({ item, key }) => ({
				type: 'page' as const,
				name: item.name,
				displayValue: () => listTitle(this.plugin.settings, item, code),
				items: [
					{ name: 'Title', control: { type: 'text' as const, key: `${key}.title`, placeholder: listTitle(this.plugin.settings, item, mainLanguage(this.plugin.settings)) } },
					{ name: 'Description', control: { type: 'textarea' as const, key: `${key}.description` } },
				],
			})),
		};
	}

	/** Title and description of a listing in the main language (the other languages: Website → Languages → Names). */
	private nameRows(key: string): SettingDefinitionItem[] {
		const main = mainLanguage(this.plugin.settings);
		return [
			{ name: 'Title', desc: 'The title of its listing in the main language. Other languages: Website → Languages → Names.', control: { type: 'text', key: `${key}.names.${main}.title` } },
			{ name: 'Description', desc: 'The description of its listing in the main language.', control: { type: 'textarea', key: `${key}.names.${main}.description` } },
		];
	}

	private removeAt<T>(list: T[], i: number): void {
		list.splice(i, 1);
		this.changed();
	}

	private pagesPage(): SettingDefinitionItem {
		const s = this.plugin.settings;
		return {
			type: 'page',
			name: 'Pages',
			desc: 'Standalone pages such as Home and About, and the menus made from them.',
			displayValue: () => this.plugin.settings.pages.folder,
			items: [
				{ name: 'Folder', desc: 'Notes in this folder are pages. A folder per menu holds its pages; pages nest with up or in a folder with a folder note. Changing it moves the folder.', control: { type: 'folder', key: 'pages.folder', placeholder: 'pages', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
				{ name: 'Attachments folder', desc: 'Inside the pages folder. Its files are not pages.', control: { type: 'text', key: 'pages.attachments', placeholder: '_attachments' } },
				this.linkPropertyList('pages.properties', s.pages.properties, null),
				{
					type: 'list',
					heading: 'Menus',
					emptyState: 'No menus.',
					items: s.menus.map((m, i) => this.menuPage(m, i)),
					onDelete: this.listDelete(
						(i) => `the menu ${this.plugin.settings.menus[i]?.key ?? ''}`,
						(i) => isDefault(this.plugin.settings, 'menu', this.plugin.settings.menus[i]?.key ?? ''),
						() => 'Websites that ask for this menu get none.',
						(i) => this.removeAt(this.plugin.settings.menus, i),
					),
					onReorder: (a, b) => this.move(this.plugin.settings.menus, a, b),
					addItem: {
						name: 'Add menu',
						action: () =>
							new NameModal(this.app, 'New menu', 'Websites ask for a menu by this key, e.g. sidebar. Its pages go in a folder of that name.', s.menus.map((m) => m.key), (key) => {
								this.plugin.settings.menus.push(newMenu(key));
								void this.plugin.saveSettings().then(() => ensureFolder(this.app, [this.plugin.settings.pages.folder, key].filter((p) => p !== '').join('/'))).then(() => this.update());
							}).open(),
					},
				},
			],
		};
	}

	private menuPage(m: Menu, i: number): SettingDefinitionPage {
		const live = () => this.plugin.settings.menus[i];
		const def = isDefault(this.plugin.settings, 'menu', m.key);
		const items = m.items;
		// sibling pages need distinct names: number repeated titles
		const seen = new Map<string, number>();
		const names = items.map((item) => {
			const t = this.itemTitle(item.target, item.label);
			const n = (seen.get(t) ?? 0) + 1;
			seen.set(t, n);
			return n === 1 ? t : `${t} (${n})`;
		});
		return {
			type: 'page',
			name: m.key,
			displayValue: () => {
				const x = live();
				return `Pages and ${count(x?.items.length ?? 0, 'extra item', 'extra items')}`;
			},
			items: [
				{
					name: 'Key',
					desc: 'Websites ask for a menu by key. Its pages are in the folder of this name in the pages folder, as a tree; a page with menu: false is left out with its sub-pages. Changing it moves the folder.',
					control: { type: 'text', key: `menus.${i}.key`, disabled: def, validate: (v) => nameProblem(v, this.plugin.settings.menus.filter((_, k) => k !== i).map((x) => x.key)) ?? undefined },
				},
				{
					type: 'list',
					heading: 'Extra items',
					emptyState: 'No extra items.',
					items: items.map((item, j) => ({
						type: 'page' as const,
						name: names[j] ?? String(j + 1),
						displayValue: () => {
							const x = live()?.items[j];
							return x === undefined ? '' : `Order ${x.order}${x.lang === '' ? '' : `, ${x.lang}`}`;
						},
						items: [
							{
								name: 'Target',
								desc: 'A note, a content base or collection (its name), or a URL. Start typing to choose.',
								render: (setting) => {
									setting.addText((text) => {
										text.setValue(live()?.items[j]?.target ?? '');
										text.setPlaceholder('A note, a base, a collection or a URL');
										const save = (v: string) => void this.setControlValue(`menus.${i}.items.${j}.target`, v);
										text.onChange(save);
										new TargetSuggest(this.app, this.plugin, text.inputEl, (v) => {
											save(v);
											this.update();
										});
									});
								},
							},
							{ name: 'Label', desc: 'Empty: the title of the target.', control: { type: 'text' as const, key: `menus.${i}.items.${j}.label` } },
							{ name: 'Order', desc: 'Its place among the top-level pages, compared with their order property.', control: { type: 'text' as const, key: `menus.${i}.items.${j}.order`, validate: (v: string) => (Number.isFinite(Number(v)) && v.trim() !== '' ? undefined : 'Enter a number.') } },
							{ name: 'Language', desc: 'Show the item in this language only.', control: { type: 'dropdown' as const, key: `menus.${i}.items.${j}.lang`, options: this.languageOptions(true) } },
							this.deleteRow('this item', false, `Remove ${names[j] ?? 'the item'} from the menu ${m.key}.`, () => this.removeAt(live()?.items ?? [], j)),
						],
					})),
					onDelete: this.listDelete(
						(j) => names[j] ?? 'the item',
						() => false,
						(j) => `Remove ${names[j] ?? 'the item'} from the menu ${m.key}.`,
						(j) => this.removeAt(live()?.items ?? [], j),
					),
					onReorder: (a, b) => this.move(live()?.items ?? [], a, b),
					addItem: {
						name: 'Add item',
						action: () => {
							const list = live()?.items ?? [];
							list.push({ label: '', target: '', order: (Math.max(0, ...list.map((x) => x.order)) || 0) + 10, lang: '' });
							this.changed();
						},
					},
				},
				this.deleteRow(`the menu ${m.key}`, def, 'Websites that ask for this menu get none.', () => this.removeAt(this.plugin.settings.menus, i)),
			],
		};
	}

	private contentPage(): SettingDefinitionItem {
		const s = this.plugin.settings;
		const message = (_i?: number) => 'Its folder and notes stay in the vault, but they are no longer published.';
		return {
			type: 'page',
			name: 'Content bases',
			desc: 'Kinds of content with their own folder and addresses, such as posts.',
			displayValue: () => count(this.plugin.settings.content.bases.length, 'base', 'bases'),
			items: [
				{ name: 'Folder', desc: 'Holds a folder per content base. Changing it moves the folder.', control: { type: 'folder', key: 'content.folder', placeholder: 'content', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
				{ name: 'Attachments folder', desc: 'Inside the content folder. Its files are not content.', control: { type: 'text', key: 'content.attachments', placeholder: '_attachments' } },
				{
					type: 'list',
					heading: 'Content bases',
					emptyState: 'No content bases.',
					items: s.content.bases.map((b, i) => this.basePage(b, i, message(i))),
					onDelete: this.listDelete(
						(i) => this.plugin.settings.content.bases[i]?.name ?? '',
						(i) => isDefault(this.plugin.settings, 'base', this.plugin.settings.content.bases[i]?.name ?? ''),
						message,
						(i) => this.removeAt(this.plugin.settings.content.bases, i),
					),
					onReorder: (a, b) => this.move(this.plugin.settings.content.bases, a, b),
					addItem: {
						name: 'Add content base',
						action: () =>
							new NameModal(this.app, 'New content base', 'Also the name of its folder and the first part of its addresses.', s.content.bases.map((b) => b.name), (name) => {
								void addContentBase(this.plugin, name).then(() => this.update());
							}).open(),
					},
				},
			],
		};
	}

	private basePage(b: ContentBase, i: number, message: string): SettingDefinitionPage {
		const taken = () => this.plugin.settings.content.bases.filter((_, j) => j !== i).map((x) => x.name);
		const def = isDefault(this.plugin.settings, 'base', b.name);
		return {
			type: 'page',
			name: b.name,
			displayValue: () => `/${this.plugin.settings.content.bases[i]?.route ?? ''}`,
			status: () => (this.app.vault.getFolderByPath(homeFolder(this.plugin.settings, 'content', b.name) ?? '') === null ? 'warning' : null),
			items: [
				{ name: 'Name', control: { type: 'text', key: `content.bases.${i}.name`, disabled: def, validate: (v) => nameProblem(v, taken()) ?? undefined } },
				{ name: 'Folder', desc: 'Inside the content folder. Changing it moves the folder. A folder in it with a note of the same name is one post of several pages.', control: { type: 'text', key: `content.bases.${i}.folder` } },
				{ name: 'Address prefix', desc: 'Notes get addresses like /prefix/slug.', control: { type: 'text', key: `content.bases.${i}.route` } },
				...this.nameRows(`content.bases.${i}`),
				this.linkPropertyList(`content.bases.${i}.properties`, b.properties, 'baseProperty'),
				this.deleteRow(`the content base ${b.name}`, def, message, () => this.removeAt(this.plugin.settings.content.bases, i)),
			],
		};
	}

	/** Properties of pages or a content base: each links to the entries of one collection. */
	private linkPropertyList(key: string, props: LinkProperty[], kind: 'baseProperty' | null): SettingDefinitionList {
		const options = Object.fromEntries(this.plugin.settings.collections.items.filter((c) => c.kind !== 'media').map((c) => [c.name, c.name]));
		const def = (name: string) => kind !== null && isDefault(this.plugin.settings, kind, name);
		const message = 'Notes keep the property, but it is no longer published.';
		return {
			type: 'list',
			heading: 'Properties',
			emptyState: 'Only the built-in properties. Add one to link notes to the entries of a collection.',
			items: props.map((p, j) => ({
				type: 'page' as const,
				name: p.name,
				displayValue: () => (props[j]?.multiple ? `Entries of ${props[j]?.collection ?? ''}` : `Entry of ${props[j]?.collection ?? ''}`),
				status: () => (this.plugin.settings.collections.items.some((c) => c.name === props[j]?.collection) ? null : 'warning'),
				items: [
					{ name: 'Name', desc: 'The property in the notes.', control: { type: 'text' as const, key: `${key}.${j}.name`, disabled: def(p.name), validate: (v: string) => nameProblem(v, props.filter((_, k) => k !== j).map((x) => x.name), BUILTIN) ?? undefined } },
					{ name: 'Collection', desc: 'Values must link to entries of this collection; other values are not published.', control: { type: 'dropdown' as const, key: `${key}.${j}.collection`, options, disabled: def(p.name) } },
					{ name: 'Several entries', desc: 'A list of links instead of one.', control: { type: 'toggle' as const, key: `${key}.${j}.multiple`, disabled: def(p.name) } },
					this.deleteRow(`the property ${p.name}`, def(p.name), message, () => this.removeAt(props, j)),
				],
			})),
			onDelete: this.listDelete(
				(j) => `the property ${props[j]?.name ?? ''}`,
				(j) => def(props[j]?.name ?? ''),
				() => message,
				(j) => this.removeAt(props, j),
			),
			onReorder: (a, b) => this.move(props, a, b),
			addItem: {
				name: 'Add property',
				action: () =>
					new NameModal(this.app, 'New property', 'The property name in the notes, e.g. audience.', props.map((p) => p.name), (name) => {
						const collection = options[name] ?? Object.keys(options)[0] ?? '';
						props.push({ name, collection, multiple: false });
						this.changed();
					}, BUILTIN).open(),
			},
		};
	}

	private collectionsPage(): SettingDefinitionItem {
		const s = this.plugin.settings;
		const message = (i: number) => `Its folder and notes stay in the vault. Properties that link to ${this.plugin.settings.collections.items[i]?.name ?? 'it'} stop working.`;
		return {
			type: 'page',
			name: 'Collections',
			desc: 'Lists of entries that content links to, such as authors and categories.',
			displayValue: () => count(this.plugin.settings.collections.items.length, 'collection', 'collections'),
			items: [
				{ name: 'Folder', desc: 'Holds a folder per collection. Changing it moves the folder.', control: { type: 'folder', key: 'collections.folder', placeholder: 'collections', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
				{ name: 'Attachments folder', desc: 'Inside the collections folder. Its files are not entries.', control: { type: 'text', key: 'collections.attachments', placeholder: '_attachments' } },
				{
					type: 'list',
					heading: 'Collections',
					emptyState: 'No collections.',
					items: s.collections.items.map((c, i) => this.collectionPage(c, i, message(i))),
					onDelete: this.listDelete(
						(i) => this.plugin.settings.collections.items[i]?.name ?? '',
						(i) => isDefault(this.plugin.settings, 'collection', this.plugin.settings.collections.items[i]?.name ?? ''),
						message,
						(i) => this.removeAt(this.plugin.settings.collections.items, i),
					),
					onReorder: (a, b) => this.move(this.plugin.settings.collections.items, a, b),
					addItem: {
						name: 'Add collection',
						action: () =>
							new NameModal(this.app, 'New collection', 'Also the name of its folder. Its entries are the notes in that folder.', s.collections.items.map((c) => c.name), (name) => {
								void addCollection(this.plugin, name).then(() => this.update());
							}).open(),
					},
				},
			],
		};
	}

	private collectionPage(c: Collection, i: number, message: string): SettingDefinitionPage {
		const taken = () => this.plugin.settings.collections.items.filter((_, j) => j !== i).map((x) => x.name);
		const isMedia = c.kind === 'media';
		const def = isDefault(this.plugin.settings, 'collection', c.name);
		const live = () => this.plugin.settings.collections.items[i];
		const propDef = (name: string) => isDefault(this.plugin.settings, 'collectionProperty', name);
		const propMessage = 'Entries keep the property, but it is no longer published.';
		return {
			type: 'page',
			name: c.name,
			// the same fact for every collection: where its entries are published
			displayValue: () => (live()?.public === true ? `/${live()?.route ?? ''}` : 'No pages'),
			status: () => (this.app.vault.getFolderByPath(homeFolder(this.plugin.settings, 'collection', c.name) ?? '') === null ? 'warning' : null),
			items: [
				{ name: 'Name', desc: isMedia ? 'Media notes give attachments alternative text, a caption and a credit.' : undefined, control: { type: 'text', key: `collections.items.${i}.name`, disabled: def, validate: (v) => nameProblem(v, taken()) ?? undefined } },
				{ name: 'Folder', desc: 'Inside the collections folder. Changing it moves the folder.', control: { type: 'text', key: `collections.items.${i}.folder` } },
				{ name: 'Entries get their own pages', desc: 'Like author pages that list the posts of an author.', visible: !isMedia, control: { type: 'toggle', key: `collections.items.${i}.public` } },
				{ name: 'Address prefix', desc: 'Entry pages get addresses like /prefix/slug.', visible: () => !isMedia && live()?.public === true, control: { type: 'text', key: `collections.items.${i}.route` } },
				{ name: 'Entries can nest', desc: 'An entry can sit below another with up, like subcategories.', visible: !isMedia, control: { type: 'toggle', key: `collections.items.${i}.nested` } },
				...(isMedia ? [] : this.nameRows(`collections.items.${i}`)),
				{
					type: 'list',
					heading: 'Properties',
					emptyState: 'Only the built-in properties.',
					items: c.properties.map((p, j) => ({
						type: 'page' as const,
						name: p.name,
						displayValue: () => TYPE_NAMES[live()?.properties[j]?.type ?? 'text'],
						items: [
							{ name: 'Name', control: { type: 'text' as const, key: `collections.items.${i}.properties.${j}.name`, disabled: propDef(p.name), validate: (v: string) => nameProblem(v, c.properties.filter((_, k) => k !== j).map((x) => x.name), BUILTIN) ?? undefined } },
							{ name: 'Type', desc: "As in Obsidian's properties. Values of another type are not published.", control: { type: 'dropdown' as const, key: `collections.items.${i}.properties.${j}.type`, options: TYPE_NAMES, disabled: propDef(p.name) } },
							this.deleteRow(`the property ${p.name}`, propDef(p.name), propMessage, () => this.removeAt(c.properties, j)),
						],
					})),
					onDelete: this.listDelete(
						(j) => `the property ${c.properties[j]?.name ?? ''}`,
						(j) => propDef(c.properties[j]?.name ?? ''),
						() => propMessage,
						(j) => this.removeAt(c.properties, j),
					),
					onReorder: (a, b) => this.move(c.properties, a, b),
					addItem: {
						name: 'Add property',
						action: () =>
							new NameModal(this.app, 'New property', 'The property name in the entries, e.g. website.', c.properties.map((p) => p.name), (name) => {
								c.properties.push({ name, type: 'text' });
								this.changed();
							}, BUILTIN).open(),
					},
				},
				this.deleteRow(`the collection ${c.name}`, def, message, () => this.removeAt(this.plugin.settings.collections.items, i)),
			],
		};
	}
}
