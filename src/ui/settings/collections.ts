/** Settings page "Collections": the collections folder and each collection with its typed properties. */
import type { SettingDefinitionItem, SettingDefinitionPage } from 'obsidian';
import { homeFolder } from '../../core/location/folders';
import { cleanFolder } from '../../core/location/paths';
import { isDefault } from '../../core/settings/defaults';
import { nameProblem } from '../../core/rules/names';
import type { Collection, ValueType } from '../../core/settings/types';
import { COLLECTION_HINT } from '../../features/structure/commands';
import { addCollection } from '../../features/structure/manage';
import { runAction } from '../action';
import { NameModal } from '../modals/name';
import { BUILTIN, count, autosetupRow, nameRows } from './shared';
import type { OsbaseCmsSettingTab } from './tab';

const TYPE_NAMES: Record<ValueType, string> = {
	text: 'Text',
	multitext: 'List',
	number: 'Number',
	checkbox: 'Checkbox',
	date: 'Date',
	datetime: 'Date and time',
};

function collectionPage(tab: OsbaseCmsSettingTab, c: Collection, i: number, message: string): SettingDefinitionPage {
	const s = () => tab.plugin.settings;
	const taken = () => s().collections.items.filter((_, j) => j !== i).map((x) => x.name);
	const isMedia = c.kind === 'media';
	const def = isDefault(s(), 'collection', c.name);
	const live = () => s().collections.items[i];
	const propDef = (name: string) => isDefault(s(), 'collectionProperty', name);
	const propMessage = 'Entries keep the property, but it is no longer published.';
	return {
		type: 'page',
		name: c.name,
		// the same fact for every collection: where its entries are published
		displayValue: () => (live()?.public === true ? `/${live()?.route ?? ''}` : 'No pages'),
		status: () => (tab.app.vault.getFolderByPath(homeFolder(s(), 'collection', c.name) ?? '') === null ? 'warning' : null),
		items: [
			{ name: 'Name', desc: isMedia ? 'Media notes describe your images and other files with alternative text, a caption and a credit.' : undefined, control: { type: 'text', key: `collections.items.${i}.name`, disabled: def, validate: (v) => nameProblem(v, taken()) ?? undefined } },
			{ name: 'Folder', desc: "Where this collection's entries live, inside the collections folder. Changing it moves the folder.", control: { type: 'text', key: `collections.items.${i}.folder` } },
			{ name: 'Entries get their own pages', desc: 'For example, a page per author that lists their posts.', visible: !isMedia, control: { type: 'toggle', key: `collections.items.${i}.public` } },
			{ name: 'Address prefix', desc: "The start of each entry page's address, for example authors in /authors/jane.", visible: () => !isMedia && live()?.public === true, control: { type: 'text', key: `collections.items.${i}.route` } },
			{ name: 'Attachments folder', desc: "Where new images and other files of this collection's entries go, inside its folder. Notes here are not published. Changing it moves the folder.", control: { type: 'text', key: `collections.items.${i}.attachments`, placeholder: '_attachments' } },
			{ name: 'Entries can nest', desc: 'Entries can sit below other entries with the up property, like subcategories.', visible: !isMedia, control: { type: 'toggle', key: `collections.items.${i}.nested` } },
			...(isMedia ? [] : nameRows(tab, `collections.items.${i}`)),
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
						{ name: 'Type', desc: "The kind of value, as in Obsidian's properties. Values of another kind are not published.", control: { type: 'dropdown' as const, key: `collections.items.${i}.properties.${j}.type`, options: TYPE_NAMES, disabled: propDef(p.name) } },
						tab.deleteRow(`the property ${p.name}`, propDef(p.name), propMessage, () => tab.removeAt(c.properties, j)),
					],
				})),
				onDelete: tab.listDelete(
					(j) => `the property ${c.properties[j]?.name ?? ''}`,
					(j) => propDef(c.properties[j]?.name ?? ''),
					() => propMessage,
					(j) => tab.removeAt(c.properties, j),
				),
				onReorder: (a, b) => tab.move(c.properties, a, b),
				addItem: {
					name: 'Add property',
					action: () =>
						new NameModal(tab.app, 'New property', 'The property name in the entries, for example website.', c.properties.map((p) => p.name), (name) => {
							c.properties.push({ name, type: 'text' });
							tab.changed();
						}, BUILTIN).open(),
				},
			},
			tab.deleteRow(`the collection ${c.name}`, def, message, () => tab.removeAt(s().collections.items, i)),
		],
	};
}

export function collectionsPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const s = plugin.settings;
	const message = (i: number) => `Its folder and notes stay in the vault. Properties that link to ${plugin.settings.collections.items[i]?.name ?? 'it'} stop working.`;
	return {
		type: 'page',
		name: 'Collections',
		desc: 'Lists such as authors and categories that your pages and posts can refer to.',
		displayValue: () => count(plugin.settings.collections.items.length, 'collection', 'collections'),
		items: [
			{ name: 'Folder', desc: 'Where your collections keep their entries, one folder each. Changing it moves the folder.', control: { type: 'folder', key: 'collections.folder', placeholder: 'collections', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
			autosetupRow(tab),
			{
				type: 'list',
				heading: 'Collections',
				emptyState: 'No collections.',
				items: s.collections.items.map((c, i) => collectionPage(tab, c, i, message(i))),
				onDelete: tab.listDelete(
					(i) => plugin.settings.collections.items[i]?.name ?? '',
					(i) => isDefault(plugin.settings, 'collection', plugin.settings.collections.items[i]?.name ?? ''),
					message,
					(i) => tab.removeAt(plugin.settings.collections.items, i),
				),
				onReorder: (a, b) => tab.move(plugin.settings.collections.items, a, b),
				addItem: {
					name: 'Add collection',
					action: () =>
						new NameModal(tab.app, 'New collection', COLLECTION_HINT, s.collections.items.map((c) => c.name), (name) => {
							void runAction('structure', 'Add collection', async () => {
								await addCollection(plugin, name);
								tab.update();
							});
						}).open(),
				},
			},
		],
	};
}
