/** Settings page "Pages": the pages folder, its link properties and the menus with their items and sub-items. */
import { Notice, setIcon, type SettingDefinitionItem, type SettingDefinitionPage } from 'obsidian';
import { linkedNote } from '../../adapters/vault';
import { cmsRoots } from '../../core/location/folders';
import { cleanFolder } from '../../core/location/paths';
import { FOOTER_MENU, isDefault, isSignIn, newMenu, newMenuItem } from '../../core/settings/defaults';
import { nameProblem } from '../../core/rules/names';
import { type Menu, type MenuItem, MENU_ORIENTATIONS, type MenuOrientation } from '../../core/settings/types';
import { autodiscover } from '../../features/structure/menus';
import { runAction } from '../action';
import { chooseDiscovery } from '../modals/discover';
import { NameModal } from '../modals/name';
import { autosetupRow, count, linkPropertyList } from './shared';
import { isNote, withPathSuggest } from './suggest';
import type { OsbaseCmsSettingTab } from './tab';

/** The Sign in item's name in the settings (the website labels it in the reader's language). */
export const SIGN_IN_NAME = 'Sign in';

/** Shown name of a menu item: its label, else the target's title, else the target itself. */
export function itemTitle(tab: OsbaseCmsSettingTab, target: string, label: string): string {
	if (isSignIn({ target })) return SIGN_IN_NAME;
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

function languageOptions(tab: OsbaseCmsSettingTab): Record<string, string> {
	const options: Record<string, string> = { '': 'Every language' };
	for (const l of tab.plugin.settings.site.languages) options[l.code] = l.name.trim() === '' ? l.code : `${l.name.trim()} (${l.code})`;
	return options;
}

/** Content bases and public collections a menu item can lead to (their listing page). */
function namedTargets(tab: OsbaseCmsSettingTab): Array<{ name: string; what: string }> {
	const s = tab.plugin.settings;
	return [...s.content.bases.map((b) => ({ name: b.name, what: 'content base' })), ...s.collections.items.filter((c) => c.public).map((c) => ({ name: c.name, what: 'collection' }))];
}

/** A Target row: a text field that suggests notes (writing their vault path), bases and collections. */
function targetRow(tab: OsbaseCmsSettingTab, key: string, current: () => string, desc: string): SettingDefinitionItem {
	return {
		name: 'Target',
		desc,
		render: (setting) => {
			setting.addText((text) => {
				text.setValue(current());
				text.setPlaceholder('A note, a base, a collection or a URL');
				withPathSuggest(tab.app, text, () => cmsRoots(tab.plugin.settings), (v) => void tab.setControlValue(key, v), () => tab.update(), isNote, () => namedTargets(tab));
			});
		},
	};
}

/** Sibling pages need distinct names: number repeated titles. */
function distinct(titles: string[]): string[] {
	const seen = new Map<string, number>();
	return titles.map((t) => {
		const n = (seen.get(t) ?? 0) + 1;
		seen.set(t, n);
		return n === 1 ? t : `${t} (${n})`;
	});
}

/** The Autodiscover button: fills the sub-items from the target's folder; its icon turns while it works. */
function autodiscoverRow(tab: OsbaseCmsSettingTab, item: () => MenuItem | undefined): SettingDefinitionItem {
	return {
		name: 'Autodiscover',
		desc: "Fills the sub-items from the folder of the target note: its notes and its subfolders' folder notes, by their order property. Asks first before it would remove or change entries you have.",
		render: (setting) => {
			setting.addButton((b) => {
				b.buttonEl.empty();
				b.buttonEl.addClass('osbase-cms-discover');
				b.buttonEl.setAttr('aria-label', 'Autodiscover sub-items');
				setIcon(b.buttonEl.createSpan({ cls: 'osbase-cms-discover-icon' }), 'folder-search');
				b.buttonEl.createSpan({ text: 'Autodiscover' });
				b.onClick(() => {
					const it = item();
					if (it === undefined || b.buttonEl.hasClass('is-busy')) return;
					b.buttonEl.addClass('is-busy');
					// the icon turns at least one round, so a quick run is still seen
					const shown = new Promise<void>((r) => window.setTimeout(r, 700));
					void runAction('structure', 'Autodiscover', async () => {
						const result = await autodiscover(tab.app, tab.plugin.settings, it, (d) => chooseDiscovery(tab.app, d));
						await shown;
						if (result === 'changed') tab.changed();
						else if (result === 'unchanged') new Notice('The sub-items are up to date.');
					}).finally(() => b.buttonEl.removeClass('is-busy'));
				});
			});
		},
	};
}

/**
 * The Sign in item: where the website's sign-in (or account) button sits in the menu. It has no target,
 * label, language or sub-items, only Hide; it can be dragged like any item but not deleted.
 */
function signInPage(tab: OsbaseCmsSettingTab, m: Menu, i: number, j: number): SettingDefinitionPage {
	const live = () => tab.plugin.settings.menus[i]?.items[j];
	return {
		type: 'page',
		name: SIGN_IN_NAME,
		displayValue: () => (live()?.hidden === true ? 'Hidden' : 'Shown'),
		items: [
			{
				name: 'Hide',
				desc: `Leaves the Sign in button out of the menu ${m.key}. Visitors can still sign in wherever another menu shows it. Drag the item in the list to choose where it appears.`,
				aliases: ['sign in', 'login', 'account'],
				control: { type: 'toggle', key: `menus.${i}.items.${j}.hidden` },
			},
			{ name: 'Default', desc: "Sign in is part of every default menu: it can't be deleted. Hide it instead." },
		],
	};
}

function itemPage(tab: OsbaseCmsSettingTab, m: Menu, i: number, item: MenuItem, j: number, name: string): SettingDefinitionPage {
	const live = () => tab.plugin.settings.menus[i]?.items[j];
	const subs = item.items;
	const subNames = distinct(subs.map((x) => itemTitle(tab, x.target, x.label)));
	return {
		type: 'page',
		name,
		displayValue: () => {
			const x = live();
			if (x === undefined) return '';
			const n = x.items.length === 0 ? '' : count(x.items.length, 'sub-item', 'sub-items');
			return [n, x.lang].filter((p) => p !== '').join(', ');
		},
		items: [
			targetRow(tab, `menus.${i}.items.${j}.target`, () => live()?.target ?? '', 'Where the item leads: a note (its vault path), a content base, a collection or a web address. Start typing to choose.'),
			{ name: 'Label', desc: 'The text in the menu. Leave empty to use the title of what it leads to.', control: { type: 'text', key: `menus.${i}.items.${j}.label` } },
			{ name: 'Language', desc: 'Show the item in this language only.', control: { type: 'dropdown', key: `menus.${i}.items.${j}.lang`, options: languageOptions(tab) } },
			autodiscoverRow(tab, live),
			{
				type: 'list',
				heading: 'Sub-items',
				emptyState: 'No sub-items. Add them one by one, or let Autodiscover fill them from the folder.',
				items: subs.map((sub, k) => ({
					type: 'page' as const,
					name: subNames[k] ?? String(k + 1),
					items: [
						targetRow(tab, `menus.${i}.items.${j}.items.${k}.target`, () => live()?.items[k]?.target ?? '', 'Where the sub-item leads: a note (its vault path), a content base, a collection or a web address.'),
						{ name: 'Label', desc: 'The text in the menu. Leave empty to use the title of what it leads to.', control: { type: 'text' as const, key: `menus.${i}.items.${j}.items.${k}.label` } },
						tab.deleteRow('this sub-item', false, `Remove ${subNames[k] ?? 'the sub-item'} from ${name}.`, () => tab.removeAt(live()?.items ?? [], k)),
					],
				})),
				onDelete: tab.listDelete(
					(k) => subNames[k] ?? 'the sub-item',
					() => false,
					(k) => `Remove ${subNames[k] ?? 'the sub-item'} from ${name}.`,
					(k) => tab.removeAt(live()?.items ?? [], k),
				),
				onReorder: (a, b) => tab.move(live()?.items ?? [], a, b),
				addItem: {
					name: 'Add sub-item',
					action: () => {
						live()?.items.push({ label: '', target: '' });
						tab.changed();
					},
				},
			},
			tab.deleteRow('this item', false, `Remove ${name} and its sub-items from the menu ${m.key}.`, () => tab.removeAt(tab.plugin.settings.menus[i]?.items ?? [], j)),
		],
	};
}

export const ORIENTATION_NAMES: Record<MenuOrientation, string> = { left: 'Left', middle: 'Middle', right: 'Right' };

function menuPage(tab: OsbaseCmsSettingTab, m: Menu, i: number): SettingDefinitionPage {
	const plugin = tab.plugin;
	const live = () => plugin.settings.menus[i];
	const def = isDefault(plugin.settings, 'menu', m.key);
	const names = distinct(m.items.map((item) => itemTitle(tab, item.target, item.label)));
	return {
		type: 'page',
		name: m.key,
		displayValue: () => `${count(live()?.items.length ?? 0, 'item', 'items')}, ${ORIENTATION_NAMES[live()?.orientation ?? 'middle'].toLowerCase()}`,
		items: [
			{
				name: 'Key',
				desc: 'The name your website uses to show this menu.',
				control: { type: 'text', key: `menus.${i}.key`, disabled: def, validate: (v) => nameProblem(v, plugin.settings.menus.filter((_, k) => k !== i).map((x) => x.key)) ?? undefined },
			},
			{
				name: 'Orientation',
				desc: 'Where the items line up on a wide screen: at the start, in the middle or at the end of the bar. On a phone they open in a menu sheet.',
				aliases: ['align', 'alignment'],
				control: { type: 'dropdown', key: `menus.${i}.orientation`, options: Object.fromEntries(MENU_ORIENTATIONS.map((o) => [o, ORIENTATION_NAMES[o]])) },
			},
			...(m.key === FOOTER_MENU
				? [
						{
							name: 'Hide plugin reference',
							desc: 'Hides "Built with osBase CMS in Obsidian", the version and the GitHub link on the right of the footer.',
							aliases: ['osBase CMS reference', 'built with'],
							control: { type: 'toggle' as const, key: `menus.${i}.hideReference` },
						},
					]
				: []),
			{
				type: 'list',
				heading: 'Items',
				desc: 'The menu shows exactly these items, in this order. Drag to reorder.',
				emptyState: 'No items.',
				items: m.items.map((item, j) => (isSignIn(item) ? signInPage(tab, m, i, j) : itemPage(tab, m, i, item, j, names[j] ?? String(j + 1)))),
				onDelete: tab.listDelete(
					(j) => names[j] ?? 'the item',
					(j) => isSignIn(live()?.items[j] ?? { target: '' }),
					(j) => `Remove ${names[j] ?? 'the item'} and its sub-items from the menu ${m.key}.`,
					(j) => tab.removeAt(live()?.items ?? [], j),
				),
				onReorder: (a, b) => tab.move(live()?.items ?? [], a, b),
				addItem: {
					name: 'Add item',
					action: () => {
						// a new item goes before a Sign in item that is last, so Sign in stays at the end
						const items = live()?.items;
						if (items === undefined) return;
						const last = items[items.length - 1];
						items.splice(last !== undefined && isSignIn(last) ? items.length - 1 : items.length, 0, newMenuItem());
						tab.changed();
					},
				},
			},
			tab.deleteRow(`the menu ${m.key}`, def, 'Your website can no longer show this menu.', () => tab.removeAt(plugin.settings.menus, i)),
		],
	};
}

export function pagesPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const s = plugin.settings;
	return {
		type: 'page',
		name: 'Pages',
		desc: 'Single pages such as Home and About, and the menus visitors use to find them.',
		displayValue: () => plugin.settings.pages.folder,
		items: [
			{ name: 'Folder', desc: 'Notes in this folder become pages. Changing it moves the folder.', control: { type: 'folder', key: 'pages.folder', placeholder: 'pages', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
			{ name: 'Attachments folder', desc: "Where new images and other files of your pages go, inside the pages folder. Notes here don't become pages. Changing it moves the folder.", control: { type: 'text', key: 'pages.attachments', placeholder: '_attachments' } },
			{
				name: 'Show page titles',
				desc: 'Off: each page writes its own heading, for example # About us. On: the website shows the title above the text.',
				aliases: ['title', 'heading'],
				control: { type: 'toggle', key: 'pages.showTitles' },
			},
			autosetupRow(tab),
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
				addItem: {
					name: 'Add menu',
					action: () =>
						new NameModal(tab.app, 'New menu', 'The name your website uses to show the menu, for example sidebar.', s.menus.map((m) => m.key), (key) => {
							plugin.settings.menus.push(newMenu(key));
							tab.changed();
						}).open(),
				},
			},
		],
	};
}
