/** Settings page "Website": address, languages with their home pages and listing names, icon, links. */
import type { SettingDefinitionItem } from 'obsidian';
import { newLanguage } from '../../core/settings/defaults';
import { codeProblem } from '../../core/rules/names';
import { ensureLanguageHome } from '../../features/structure/manage';
import { runAction } from '../action';
import { NameModal } from '../modals/name';
import { namesList } from './shared';
import type { SupabaseCmsSettingTab } from './tab';

/** A language's home page: a link to a page; the main language must have one. */
export function homeRow(tab: SupabaseCmsSettingTab, i: number): SettingDefinitionItem {
	return {
		name: 'Home page',
		desc: i === 0
			? 'The home page of the main language: a link to a page, e.g. [[home]].'
			: "The home page in this language: a link to a page in this language. Empty: the main language's home page.",
		control: {
			type: 'text',
			key: `site.languages.${i}.home`,
			placeholder: i === 0 ? '[[home]]' : '',
			validate: (v) => (tab.plugin.settings.site.languages[i] === tab.plugin.settings.site.languages[0] && v.trim() === '' ? 'Choose the home page.' : undefined),
		},
	};
}

export function sitePage(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	const s = plugin.settings.site;
	const isMain = (i: number) => i === 0;
	const deleted = 'Its notes keep their lang and addresses; the website no longer gets its title, description and menus.';
	return {
		type: 'page',
		name: 'Website',
		desc: 'Address, languages, icon and links of the website.',
		displayValue: () => plugin.settings.site.languages[0]?.title ?? '',
		items: [
			{ name: 'Address', desc: 'The URL of the website.', control: { type: 'text', key: 'site.url', placeholder: 'https://example.com' } },
			homeRow(tab, 0),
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
								validate: (v: string) => codeProblem(v, plugin.settings.site.languages.filter((_, k) => k !== i).map((x) => x.code)) ?? undefined,
							},
						},
						{ name: 'Title', desc: 'The website title in this language.', control: { type: 'text' as const, key: `site.languages.${i}.title`, placeholder: 'My site' } },
						{ name: 'Description', desc: 'For search results and social cards.', control: { type: 'textarea' as const, key: `site.languages.${i}.description` } },
						homeRow(tab, i),
						namesList(tab, l.code),
						isMain(i)
							? { name: 'Main language', desc: "Notes without lang are in this language. It can't be deleted, and its code can't change: make another language the main one first." }
							: {
									name: 'Make main language',
									desc: 'Moves this language to the top. Notes without lang are then in it.',
									action: () => {
										tab.move(plugin.settings.site.languages, i, 0);
										tab.leavePage();
									},
								},
						...(isMain(i) ? [] : [tab.deleteRow(`the language ${l.code}`, false, deleted, () => tab.removeAt(plugin.settings.site.languages, i))]),
					],
				})),
				onDelete: tab.listDelete(
					(i) => `the language ${plugin.settings.site.languages[i]?.code ?? ''}`,
					isMain,
					() => deleted,
					(i) => tab.removeAt(plugin.settings.site.languages, i),
				),
				onReorder: (a, b) => tab.move(plugin.settings.site.languages, a, b),
				addItem: {
					name: 'Add language',
					action: () =>
						new NameModal(tab.app, 'New language', 'Its code, as in lang (e.g. de).', s.languages.map((l) => l.code), (code) => {
							const lang = newLanguage(code.trim().toLowerCase());
							plugin.settings.site.languages.push(lang);
							void runAction('settings', 'Add language', async () => {
								await plugin.saveSettings();
								await ensureLanguageHome(plugin, lang.code);
								tab.update();
							});
						}, [], (v) => codeProblem(v, plugin.settings.site.languages.map((l) => l.code)), 'Code').open(),
				},
			},
		],
	};
}
