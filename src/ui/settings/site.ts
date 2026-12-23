/** Settings page "Website": address, home page, favicon, logo, cover, links, languages with their home pages and listing names. */
import type { SettingDefinitionItem, TFile } from 'obsidian';
import { cmsRoots } from '../../core/location/folders';
import { newLanguage } from '../../core/settings/defaults';
import { codeProblem } from '../../core/rules/names';
import { ensureLanguageHome } from '../../features/structure/manage';
import { runAction } from '../action';
import { NameModal } from '../modals/name';
import { namesList } from './shared';
import { isImage, isNote, withPathSuggest } from './suggest';
import type { OsbaseCmsSettingTab } from './tab';

/** A text field for a vault path, with suggestions; `accept` limits them (notes, images). */
function pathRow(tab: OsbaseCmsSettingTab, name: string, desc: string, key: string, placeholder: string, accept: (f: TFile) => boolean): SettingDefinitionItem {
	return {
		name,
		desc,
		render: (setting) => {
			setting.addText((text) => {
				const v = tab.getControlValue(key);
				text.setValue(typeof v === 'string' ? v : '');
				text.setPlaceholder(placeholder);
				withPathSuggest(tab.app, text, () => cmsRoots(tab.plugin.settings), (v) => void tab.setControlValue(key, v), () => undefined, accept);
			});
		},
	};
}

/** A language's home page: a page's vault path (or a link); the main language must have one. */
export function homeRow(tab: OsbaseCmsSettingTab, i: number): SettingDefinitionItem {
	return pathRow(
		tab,
		'Home page',
		i === 0
			? 'The page visitors see first: the vault path of a page, for example pages/home.md.'
			: "The page visitors of this language see first: a page in this language. Leave empty to use the main language's home page.",
		`site.languages.${i}.home`,
		i === 0 ? 'pages/home.md' : '',
		isNote,
	);
}

/** The Logo sub-page: name, alternative text, file and whether it is a wordmark. */
function logoPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const logo = () => tab.plugin.settings.site.logo;
	return {
		type: 'page',
		name: 'Logo',
		desc: 'Shown in the header of your website, and wherever a custom website needs it.',
		displayValue: () => {
			if (logo().path.trim() === '') return 'None';
			const name = logo().name.trim() || logo().path;
			return tab.plugin.settings.site.logoDark.trim() === '' ? name : `${name}, with a dark logo`;
		},
		items: [
			{ name: 'Name', desc: 'The name the logo stands for, for example your brand.', control: { type: 'text', key: 'site.logo.name' } },
			{ name: 'Alternative text', desc: 'Describes the logo for people who cannot see it.', control: { type: 'text', key: 'site.logo.alt' } },
			pathRow(tab, 'Logo', 'The logo file in your vault, for example an SVG or PNG, shown in light mode (and in dark mode while there is no logo for dark mode).', 'site.logo.path', 'pages/_attachments/logo.svg', isImage),
			pathRow(tab, 'Logo for dark mode', 'A logo file for dark mode, for example a light version of the logo. Leave empty to show the logo in both modes.', 'site.logoDark', 'pages/_attachments/logo-dark.svg', isImage),
			{ name: 'Wordmark', desc: 'Hides the site title next to the logo.', control: { type: 'toggle', key: 'site.logo.wordmark' } },
		],
	};
}

export function sitePage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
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
			pathRow(tab, 'Favicon', 'The small symbol browsers show for your website: the vault path of an image (SVG or PNG), an emoji or a Lucide icon name.', 'site.favicon', 'pages/_attachments/favicon.svg', isImage),
			logoPage(tab),
			pathRow(tab, 'Cover', 'The picture shown when someone shares your website: the vault path of an image.', 'site.cover', 'pages/_attachments/cover.png', isImage),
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
							desc: "The short code you write in a note's lang property, for example de.",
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
						new NameModal(tab.app, 'New language', "Its short code, as you write it in a note's lang property, for example de.", s.languages.map((l) => l.code), (code) => {
							const lang = newLanguage(code.trim().toLowerCase(), plugin.settings.pages.folder);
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
