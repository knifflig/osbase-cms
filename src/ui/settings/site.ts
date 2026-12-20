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
			? 'The page visitors see first: a link to a page, e.g. [[home]].'
			: "The page visitors of this language see first: a link to a page in this language. Leave empty to use the main language's home page.",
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
	const deleted = 'Its notes and their addresses stay, but the website no longer gets a title, description or menus in this language.';
	return {
		type: 'page',
		name: 'Website',
		desc: 'The basics of your website that apply to every page.',
		displayValue: () => plugin.settings.site.languages[0]?.title ?? '',
		items: [
			{ name: 'Address', desc: 'The web address of your website.', control: { type: 'text', key: 'site.url', placeholder: 'https://example.com' } },
			homeRow(tab, 0),
			{ name: 'Icon', desc: 'The small symbol shown for your website: an emoji, a Lucide icon name or an image.', control: { type: 'text', key: 'site.icon' } },
			{ name: 'Cover', desc: 'The picture shown when someone shares your website: a link to an image.', control: { type: 'text', key: 'site.cover', placeholder: '[[cover.png]]' } },
			{ name: 'Cover alternative text', control: { type: 'text', key: 'site.coverAlt' } },
			{ name: 'Links', desc: 'Your profiles and other websites, one web address per line.', control: { type: 'textarea', key: 'site.links' } },
			{
				name: 'Language prefix',
				desc: 'Whether addresses show their language, like /en/about. Changing it moves addresses; the old ones lead to the new ones.',
				control: { type: 'dropdown', key: 'site.languagePrefix', options: { all: 'Every language (/en/…)', others: 'All but the main language' } },
			},
			{
				type: 'list',
				heading: 'Languages',
				desc: 'The languages your website is written in. The first is the main language, used for notes without a lang property. To change it, drag another language to the top, or open it and click Make main language.',
				emptyState: 'No languages.',
				items: s.languages.map((l, i) => ({
					type: 'page' as const,
					name: l.name.trim() || l.code,
					displayValue: () => (isMain(i) ? `${l.code}, main language` : l.code),
					items: [
						{ name: 'Name', desc: 'The name of the language in that language, as visitors see it when they switch language.', control: { type: 'text' as const, key: `site.languages.${i}.name`, placeholder: 'English' } },
						{
							name: 'Code',
							desc: "The short code you write in a note's lang property, e.g. de.",
							control: {
								type: 'text' as const,
								key: `site.languages.${i}.code`,
								disabled: () => isMain(i),
								validate: (v: string) => codeProblem(v, plugin.settings.site.languages.filter((_, k) => k !== i).map((x) => x.code)) ?? undefined,
							},
						},
						{ name: 'Title', desc: 'The name of your website in this language.', control: { type: 'text' as const, key: `site.languages.${i}.title`, placeholder: 'My site' } },
						{ name: 'Description', desc: 'A short summary of your website for search results and shared links.', control: { type: 'textarea' as const, key: `site.languages.${i}.description` } },
						homeRow(tab, i),
						namesList(tab, l.code),
						isMain(i)
							? { name: 'Main language', desc: 'Notes without a lang property are in this language. To delete it or change its code, first make another language the main one.' }
							: {
									name: 'Make main language',
									desc: 'Use this language for notes without a lang property.',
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
						new NameModal(tab.app, 'New language', "Its short code, as you write it in a note's lang property, e.g. de.", s.languages.map((l) => l.code), (code) => {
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
