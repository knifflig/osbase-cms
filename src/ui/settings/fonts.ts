/**
 * The sub-page Fonts of the theme: a font for each kind of text (THEME_FONT_TYPES), each with a sample
 * line set in the chosen font and a button that opens the searchable font picker
 * (src/ui/modals/font-picker.ts): the built-in stacks (fonts already on the reader's system), plus the
 * site's custom fonts. The section Custom fonts adds fonts of the site's own, which the website loads
 * with @font-face (cms.theme_css): a font file of the vault (served from Storage like media, imported
 * from disk if needed) or an https address of a font file.
 *
 * The sample's font comes from a custom property (styles.css, .osbase-cms-font-sample), not an inline
 * style. The rows are rendered, not declarative controls, so the sample and the picker follow each
 * other without a redraw.
 */
import { Notice, Platform, type SettingDefinition, type SettingDefinitionPage, type TextComponent } from 'obsidian';
import { importFont, isFontFile, loadCustomFont } from '../../adapters/themes';
import { attachmentsFolder, cmsRoots } from '../../core/location/folders';
import { type CustomFont, customFontOf, fontFormat, fontNameOk, fontUrl, THEME_FONT_TYPES, THEME_FONTS, type ThemeFontChoice, type ThemeFontType } from '../../core/settings/theme';
import { runAction } from '../action';
import { FontPickerModal } from '../modals/font-picker';
import { NameModal } from '../modals/name';
import { FONT_NAMES, fontFamily, fontLabel, fontOptions } from './font-choices';
import { withPathSuggest } from './suggest';
import type { OsbaseCmsSettingTab } from './tab';

export { FONT_NAMES };

export const FONT_TYPE_NAMES: Record<ThemeFontType, [string, string]> = {
	headings: ['Headings', 'Page titles and headings.'],
	text: ['Text', 'The running text of pages and posts.'],
	code: ['Code', 'Code blocks and inline code.'],
	ui: ['Menus and buttons', 'The header and footer menus, buttons and labels.'],
};

/** Control key of the toggle Custom fonts. */
export const CUSTOM_FONTS_KEY = 'theme.customFonts.enabled';

const SAMPLE = 'The quick brown fox jumps over the lazy dog 0123456789';
const FONT_ACCEPT = '.woff2,.woff,.ttf,.otf';

/** Why a font name can't be used; null if it can. Names are compared without case, and the built-in names are taken. */
export function fontNameProblem(name: string, taken: readonly string[]): string | null {
	const n = name.trim();
	if (n === '') return 'Enter a name.';
	if (!fontNameOk(n)) return 'Use letters, digits, spaces, _ and - (at most 60), starting with a letter or digit.';
	const lower = n.toLowerCase();
	if (taken.some((t) => t.toLowerCase() === lower) || THEME_FONTS.some((f) => f === lower || FONT_NAMES[f].toLowerCase() === lower)) return 'A font of this name exists.';
	return null;
}

/** A font name from a file's name or an address: its last part without the extension, in allowed characters. */
export function suggestedFontName(pathOrUrl: string): string {
	const last = (pathOrUrl.split('?')[0] ?? '').split('/').pop() ?? '';
	return last
		.replace(/\.[^.]*$/, '')
		.replace(/[^A-Za-z0-9 _-]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/^[ _-]+/, '')
		.slice(0, 60);
}

/** Adds a custom font and turns custom fonts on; the picker then offers it. */
export function addCustomFont(tab: OsbaseCmsSettingTab, font: CustomFont): void {
	const cf = tab.plugin.settings.theme.customFonts;
	cf.fonts.push(font);
	cf.enabled = true;
	tab.changed();
}

/** Removes a custom font; a kind of text that used it goes back to Default. */
export function removeCustomFont(tab: OsbaseCmsSettingTab, i: number): void {
	const theme = tab.plugin.settings.theme;
	const [gone] = theme.customFonts.fonts.splice(i, 1);
	if (gone === undefined) return;
	for (const t of THEME_FONT_TYPES) if (customFontOf(theme.fonts[t]) === gone.name) theme.fonts[t] = 'default';
	tab.changed();
}

function askName(tab: OsbaseCmsSettingTab, from: string, add: (name: string) => void): void {
	const taken = tab.plugin.settings.theme.customFonts.fonts.map((f) => f.name);
	new NameModal(tab.app, 'Add to fonts', 'The name the font picker shows, and the font family the website uses.', taken, add, [], (v) => fontNameProblem(v, taken), 'Font name', suggestedFontName(from)).open();
}

/** A font row: the sample in the chosen font, and a button with its name that opens the picker. */
function fontRow(tab: OsbaseCmsSettingTab, t: ThemeFontType): SettingDefinition {
	const theme = () => tab.plugin.settings.theme;
	return {
		name: FONT_TYPE_NAMES[t][0],
		desc: `${FONT_TYPE_NAMES[t][1]} Default is the app's own font.`,
		aliases: ['font', 'typeface'],
		render: (setting) => {
			let line: HTMLElement | null = null;
			const show = (choice: ThemeFontChoice) => {
				const name = customFontOf(choice);
				const font = name === null ? undefined : theme().customFonts.fonts.find((f) => f.name === name);
				if (font !== undefined && line !== null) loadCustomFont(tab.app, line.ownerDocument, font);
				line?.setCssProps({ '--osbase-cms-sample-font': fontFamily(choice, t) });
			};
			setting.setDesc(
				createFragment((f) => {
					f.appendText(`${FONT_TYPE_NAMES[t][1]} Default is the app's own font.`);
					line = f.createDiv({ cls: 'osbase-cms-font-sample', text: SAMPLE });
				}),
			);
			show(theme().fonts[t]);
			setting.addButton((b) => {
				b.setButtonText(fontLabel(theme(), theme().fonts[t]));
				b.buttonEl.addClass('osbase-cms-font-button');
				b.setTooltip('Choose a font');
				b.onClick(() =>
					new FontPickerModal(
						tab.app,
						fontOptions(theme(), t),
						(o) => {
							b.setButtonText(fontLabel(theme(), o.choice));
							show(o.choice);
							void tab.setControlValue(`theme.fonts.${t}`, o.choice);
						},
						FONT_TYPE_NAMES[t][0],
					).open(),
				);
			});
		},
	};
}

/** Upload a font: a font file of the vault (with suggestions), Import from disk, and Add to fonts. */
function fileRow(tab: OsbaseCmsSettingTab, on: () => boolean): SettingDefinition {
	let path = '';
	return {
		name: 'Upload a font',
		desc: 'A .woff2, .woff, .ttf or .otf file in your vault; Import… copies one from this device into the attachments folder of your pages. The website loads it from your Supabase Storage, like your images.',
		visible: on,
		render: (setting) => {
			let text: TextComponent | null = null;
			setting.addText((t) => {
				text = t;
				t.setPlaceholder('pages/_attachments/Lora.woff2');
				withPathSuggest(tab.app, t, () => cmsRoots(tab.plugin.settings), (v) => (path = v.trim()), () => undefined, isFontFile);
			});
			let input: HTMLInputElement | null = null;
			setting.addButton((b) =>
				b
					.setButtonText('Import…')
					.setTooltip('Import a font file from this device')
					.onClick(() => {
						// Obsidian has no file chooser of its own: a hidden file input, which desktop and mobile both open.
						// On mobile no accept list: its pickers may not know the font types and then grey every file
						// out; the extension is checked anyway (importFont). One input at a time, removed after use.
						input?.remove();
						const el = setting.settingEl.createEl('input', { type: 'file', attr: Platform.isMobile ? {} : { accept: FONT_ACCEPT }, cls: 'osbase-cms-hidden-input' });
						input = el;
						const done = () => {
							el.remove();
							if (input === el) input = null;
						};
						el.addEventListener('cancel', done);
						el.addEventListener('change', () => {
							const file = el.files?.[0];
							done();
							if (file === undefined) return;
							void runAction('settings', 'Import font', async () => {
								const s = tab.plugin.settings;
								const vaultPath = await importFont(tab.app, file, attachmentsFolder(s, 'page', 'pages') || s.pages.folder);
								path = vaultPath;
								text?.setValue(vaultPath);
								new Notice(`Copied ${file.name} to ${vaultPath}.`);
							});
						});
						el.click();
					}),
			);
			setting.addButton((b) =>
				b.setButtonText('Add to fonts').onClick(() => {
					if (path === '' || fontFormat(path) === null) {
						new Notice('Choose a .woff2, .woff, .ttf or .otf file first.');
						return;
					}
					askName(tab, path, (name) => addCustomFont(tab, { name, source: 'file', file: path, url: '' }));
				}),
			);
		},
	};
}

/** Font from a web address: an https address of a font file, and Add to fonts. */
function urlRow(tab: OsbaseCmsSettingTab, on: () => boolean): SettingDefinition {
	let url = '';
	return {
		name: 'Font from a web address',
		desc: 'A link to a .woff2, .woff, .ttf or .otf file (https; not a CSS file). Visitors then load the font from that website.',
		visible: on,
		render: (setting) => {
			setting.addText((t) => t.setPlaceholder('https://example.com/fonts/lora.woff2').onChange((v) => (url = v.trim())));
			setting.addButton((b) =>
				b.setButtonText('Add to fonts').onClick(() => {
					if (fontUrl(url) === '') {
						new Notice('Enter the https address of a .woff2, .woff, .ttf or .otf file (no spaces, quotes or parentheses).');
						return;
					}
					askName(tab, url, (name) => addCustomFont(tab, { name, source: 'url', file: '', url }));
				}),
			);
		},
	};
}

export function fontsPage(tab: OsbaseCmsSettingTab): SettingDefinitionPage {
	const theme = () => tab.plugin.settings.theme;
	const on = () => theme().customFonts.enabled;
	return {
		type: 'page',
		name: 'Fonts',
		desc: "The fonts of the website: fonts on the visitor's own device, or fonts of your own.",
		displayValue: () => {
			const set = THEME_FONT_TYPES.filter((t) => theme().fonts[t] !== 'default');
			return set.length === 0 ? 'Default' : set.map((t) => `${FONT_TYPE_NAMES[t][0]}: ${fontLabel(theme(), theme().fonts[t])}`).join(', ');
		},
		items: [
			{ type: 'group', items: THEME_FONT_TYPES.map((t) => fontRow(tab, t)) },
			{
				type: 'group',
				heading: 'Custom fonts',
				items: [
					{
						name: 'Use custom fonts',
						desc: 'Fonts of your own, from a font file or a web address. Off: the website uses only the fonts above and loads no font.',
						control: { type: 'toggle', key: CUSTOM_FONTS_KEY },
					},
					fileRow(tab, on),
					urlRow(tab, on),
					...theme().customFonts.fonts.map(
						(f, i): SettingDefinition => ({
							name: f.name,
							desc: f.source === 'file' ? `Font file: ${f.file}` : `Web address: ${f.url || 'not an https font address'}`,
							visible: on,
							render: (setting) => {
								setting.addExtraButton((b) =>
									b
										.setIcon('trash-2')
										.setTooltip(`Delete ${f.name}`)
										.onClick(() => removeCustomFont(tab, i)),
								);
							},
						}),
					),
				],
			},
		],
	};
}
