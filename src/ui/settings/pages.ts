/** Settings page "Pages": the pages folder, its link properties and the menus with their extra items. */
import { AbstractInputSuggest, type App, type SettingDefinitionItem, type SettingDefinitionPage, type TFile } from 'obsidian';
import { linkedNote } from '../../adapters/vault';
import { ensureFolder } from '../../adapters/vault';
import { cleanFolder } from '../../core/location/paths';
import { isDefault, newMenu } from '../../core/settings/defaults';
import { nameProblem } from '../../core/rules/names';
import type { Menu } from '../../core/settings/types';
import type SupabaseCmsPlugin from '../../main';
import { runAction } from '../action';
import { NameModal } from '../modals/name';
import { count, linkPropertyList, missingFoldersRow } from './shared';
import type { SupabaseCmsSettingTab } from './tab';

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

/** Shown name of an extra menu item: its label, else the target's title, else the target itself. */
export function itemTitle(tab: SupabaseCmsSettingTab, target: string, label: string): string {
	if (label.trim() !== '') return label.trim();
	const t = target.trim();
	if (t === '') return 'New item';
	if (/^(https?:|mailto:)/i.test(t)) return t;
	const s = tab.plugin.settings;
	if (s.content.bases.some((b) => b.name === t) || s.collections.items.some((c) => c.name === t)) return t;
	const file = linkedNote(tab.app, t);
	if (file === null) return t.replace(/^\[\[|\]\]$/g, '').split('|')[0]?.split('#')[0] ?? '';
	const title: unknown = tab.app.metadataCache.getFileCache(file)?.frontmatter?.['title'];
	return typeof title === 'string' && title.trim() !== '' ? title.trim() : file.basename;
}

function languageOptions(tab: SupabaseCmsSettingTab): Record<string, string> {
	const options: Record<string, string> = { '': 'Every language' };
	for (const l of tab.plugin.settings.site.languages) options[l.code] = l.name.trim() === '' ? l.code : `${l.name.trim()} (${l.code})`;
	return options;
}

function menuPage(tab: SupabaseCmsSettingTab, m: Menu, i: number): SettingDefinitionPage {
	const plugin = tab.plugin;
	const live = () => plugin.settings.menus[i];
	const def = isDefault(plugin.settings, 'menu', m.key);
	const items = m.items;
	// sibling pages need distinct names: number repeated titles
	const seen = new Map<string, number>();
	const names = items.map((item) => {
		const t = itemTitle(tab, item.target, item.label);
		const n = (seen.get(t) ?? 0) + 1;
		seen.set(t, n);
		return n === 1 ? t : `${t} (${n})`;
	});
	return {
		type: 'page',
		name: m.key,
		displayValue: () => `Pages and ${count(live()?.items.length ?? 0, 'extra item', 'extra items')}`,
		items: [
			{
				name: 'Key',
				desc: 'The name your website uses to show this menu. The menu lists the pages in the folder of this name, except pages with menu: false and their sub-pages. Changing it moves the folder.',
				control: { type: 'text', key: `menus.${i}.key`, disabled: def, validate: (v) => nameProblem(v, plugin.settings.menus.filter((_, k) => k !== i).map((x) => x.key)) ?? undefined },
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
							desc: 'Where the item leads: a note, a content base, a collection or a web address. Start typing to choose.',
							render: (setting) => {
								setting.addText((text) => {
									text.setValue(live()?.items[j]?.target ?? '');
									text.setPlaceholder('A note, a base, a collection or a URL');
									const save = (v: string) => void tab.setControlValue(`menus.${i}.items.${j}.target`, v);
									text.onChange(save);
									new TargetSuggest(tab.app, plugin, text.inputEl, (v) => {
										save(v);
										tab.update();
									});
								});
							},
						},
						{ name: 'Label', desc: 'The text in the menu. Leave empty to use the title of what it leads to.', control: { type: 'text' as const, key: `menus.${i}.items.${j}.label` } },
						{ name: 'Order', desc: "Where the item sits among the menu's top pages, compared with their order property.", control: { type: 'text' as const, key: `menus.${i}.items.${j}.order`, validate: (v: string) => (Number.isFinite(Number(v)) && v.trim() !== '' ? undefined : 'Enter a number.') } },
						{ name: 'Language', desc: 'Show the item in this language only.', control: { type: 'dropdown' as const, key: `menus.${i}.items.${j}.lang`, options: languageOptions(tab) } },
						tab.deleteRow('this item', false, `Remove ${names[j] ?? 'the item'} from the menu ${m.key}.`, () => tab.removeAt(live()?.items ?? [], j)),
					],
				})),
				onDelete: tab.listDelete(
					(j) => names[j] ?? 'the item',
					() => false,
					(j) => `Remove ${names[j] ?? 'the item'} from the menu ${m.key}.`,
					(j) => tab.removeAt(live()?.items ?? [], j),
				),
				onReorder: (a, b) => tab.move(live()?.items ?? [], a, b),
				addItem: {
					name: 'Add item',
					action: () => {
						const list = live()?.items ?? [];
						list.push({ label: '', target: '', order: (Math.max(0, ...list.map((x) => x.order)) || 0) + 10, lang: '' });
						tab.changed();
					},
				},
			},
			tab.deleteRow(`the menu ${m.key}`, def, 'Your website can no longer show this menu.', () => tab.removeAt(plugin.settings.menus, i)),
		],
	};
}

export function pagesPage(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const s = plugin.settings;
	return {
		type: 'page',
		name: 'Pages',
		desc: 'Single pages such as Home and About, and the menus visitors use to find them.',
		displayValue: () => plugin.settings.pages.folder,
		items: [
			{ name: 'Folder', desc: 'Notes in this folder become pages; each menu has its own folder in it. Changing it moves the folder.', control: { type: 'folder', key: 'pages.folder', placeholder: 'pages', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
			{ name: 'Attachments folder', desc: "For images and other files of your pages, inside the pages folder. Notes here don't become pages.", control: { type: 'text', key: 'pages.attachments', placeholder: '_attachments' } },
			missingFoldersRow(tab),
			linkPropertyList(tab, 'pages.properties', s.pages.properties, null),
			{
				type: 'list',
				heading: 'Menus',
				emptyState: 'No menus.',
				items: s.menus.map((m, i) => menuPage(tab, m, i)),
				onDelete: tab.listDelete(
					(i) => `the menu ${plugin.settings.menus[i]?.key ?? ''}`,
					(i) => isDefault(plugin.settings, 'menu', plugin.settings.menus[i]?.key ?? ''),
					() => 'Your website can no longer show this menu.',
					(i) => tab.removeAt(plugin.settings.menus, i),
				),
				onReorder: (a, b) => tab.move(plugin.settings.menus, a, b),
				addItem: {
					name: 'Add menu',
					action: () =>
						new NameModal(tab.app, 'New menu', 'The name your website uses to show the menu, e.g. sidebar. Its pages go in a folder of that name.', s.menus.map((m) => m.key), (key) => {
							plugin.settings.menus.push(newMenu(key));
							void runAction('settings', 'Add menu', async () => {
								await plugin.saveSettings();
								await ensureFolder(tab.app, [plugin.settings.pages.folder, key].filter((p) => p !== '').join('/'));
								tab.update();
							});
						}).open(),
				},
			},
		],
	};
}
