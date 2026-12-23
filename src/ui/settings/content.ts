/** Settings page "Content bases": the content folder and each base with its link properties. */
import type { SettingDefinitionItem, SettingDefinitionPage } from 'obsidian';
import { homeFolder } from '../../core/location/folders';
import { cleanFolder } from '../../core/location/paths';
import { isDefault } from '../../core/settings/defaults';
import { nameProblem } from '../../core/rules/names';
import type { ContentBase } from '../../core/settings/types';
import { BASE_HINT } from '../../features/structure/commands';
import { addContentBase } from '../../features/structure/manage';
import { runAction } from '../action';
import { NameModal } from '../modals/name';
import { count, linkPropertyList, autosetupRow, nameRows } from './shared';
import type { OsbaseCmsSettingTab } from './tab';

const MESSAGE = 'Its folder and notes stay in the vault, but they are no longer published.';

function basePage(tab: OsbaseCmsSettingTab, b: ContentBase, i: number): SettingDefinitionPage {
	const s = () => tab.plugin.settings;
	const taken = () => s().content.bases.filter((_, j) => j !== i).map((x) => x.name);
	const def = isDefault(s(), 'base', b.name);
	return {
		type: 'page',
		name: b.name,
		displayValue: () => `/${s().content.bases[i]?.route ?? ''}`,
		status: () => (tab.app.vault.getFolderByPath(homeFolder(s(), 'content', b.name) ?? '') === null ? 'warning' : null),
		items: [
			{ name: 'Name', control: { type: 'text', key: `content.bases.${i}.name`, disabled: def, validate: (v) => nameProblem(v, taken()) ?? undefined } },
			{ name: 'Folder', desc: "Where this base's notes live, inside the content folder. Changing it moves the folder.", control: { type: 'text', key: `content.bases.${i}.folder` } },
			{ name: 'Address prefix', desc: 'The start of every address in this base, for example posts in /posts/hello.', control: { type: 'text', key: `content.bases.${i}.route` } },
			{ name: 'Attachments folder', desc: "Where new images and other files of this base's notes go, inside its folder. Notes here are not published. Changing it moves the folder.", control: { type: 'text', key: `content.bases.${i}.attachments`, placeholder: '_attachments' } },
			...nameRows(tab, `content.bases.${i}`),
			linkPropertyList(tab, `content.bases.${i}.properties`, b.properties, 'baseProperty'),
			tab.deleteRow(`the content base ${b.name}`, def, MESSAGE, () => tab.removeAt(s().content.bases, i)),
		],
	};
}

export function contentPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const s = plugin.settings;
	return {
		type: 'page',
		name: 'Content bases',
		desc: 'Groups of similar content, such as blog posts or news, each with its own place on your website.',
		displayValue: () => count(plugin.settings.content.bases.length, 'base', 'bases'),
		items: [
			{ name: 'Folder', desc: 'Where your content bases keep their notes, one folder each. Changing it moves the folder.', control: { type: 'folder', key: 'content.folder', placeholder: 'content', validate: (v) => (cleanFolder(v) === '' ? 'Choose a folder.' : undefined) } },
			autosetupRow(tab),
			{
				type: 'list',
				heading: 'Content bases',
				emptyState: 'No content bases.',
				items: s.content.bases.map((b, i) => basePage(tab, b, i)),
				onDelete: tab.listDelete(
					(i) => plugin.settings.content.bases[i]?.name ?? '',
					(i) => isDefault(plugin.settings, 'base', plugin.settings.content.bases[i]?.name ?? ''),
					() => MESSAGE,
					(i) => tab.removeAt(plugin.settings.content.bases, i),
				),
				onReorder: (a, b) => tab.move(plugin.settings.content.bases, a, b),
				addItem: {
					name: 'Add content base',
					action: () =>
						new NameModal(tab.app, 'New content base', BASE_HINT, s.content.bases.map((b) => b.name), (name) => {
							void runAction('structure', 'Add content base', async () => {
								await addContentBase(plugin, name);
								tab.update();
							});
						}).open(),
				},
			},
		],
	};
}
