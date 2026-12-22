/**
 * The sub-page Fonts of the theme: a font for each kind of text (THEME_FONT_TYPES), from the system
 * font stacks the database writes (THEME_FONT_STACKS), each with a sample line set in the chosen stack.
 * The sample's font comes from a custom property (styles.css, .osbase-cms-font-sample), not an inline
 * style. Each row is rendered (not a dropdown control) so its sample changes with the dropdown. As on
 * a reader's device, a stack shows the first of its fonts this computer has.
 */
import type { SettingDefinitionPage } from 'obsidian';
import { THEME_FONT_STACKS, THEME_FONT_TYPES, THEME_FONTS, type ThemeFont, type ThemeFontType } from '../../core/settings/theme';
import type { OsbaseCmsSettingTab } from './tab';

export const FONT_NAMES: Record<ThemeFont, string> = { default: 'Default', 'system-sans': 'System sans-serif', 'system-serif': 'System serif', rounded: 'Rounded', humanist: 'Humanist', slab: 'Slab serif', mono: 'Monospace' };

export const FONT_TYPE_NAMES: Record<ThemeFontType, [string, string]> = {
	headings: ['Headings', 'Page titles and headings.'],
	text: ['Text', 'The running text of pages and posts.'],
	code: ['Code', 'Code blocks and inline code.'],
	ui: ['Menus and buttons', 'The header and footer menus, buttons and labels.'],
};

const SAMPLE = 'The quick brown fox jumps over the lazy dog 0123456789';

/** Sets the sample line in `font`: its stack as a custom property, or the inherited font for Default. */
function setSample(line: HTMLElement, font: ThemeFont): void {
	line.setCssProps({ '--osbase-cms-sample-font': font === 'default' ? 'inherit' : THEME_FONT_STACKS[font] });
}

export function fontsPage(tab: OsbaseCmsSettingTab): SettingDefinitionPage {
	const fonts = () => tab.plugin.settings.theme.fonts;
	return {
		type: 'page',
		name: 'Fonts',
		desc: "The fonts of the website, from the reader's own fonts, so visitors load nothing from elsewhere.",
		displayValue: () => {
			const set = THEME_FONT_TYPES.filter((t) => fonts()[t] !== 'default');
			return set.length === 0 ? 'Default' : set.map((t) => `${FONT_TYPE_NAMES[t][0]}: ${FONT_NAMES[fonts()[t]]}`).join(', ');
		},
		items: [
			{
				type: 'group',
				items: THEME_FONT_TYPES.map((t) => ({
					name: FONT_TYPE_NAMES[t][0],
					desc: `${FONT_TYPE_NAMES[t][1]} Default is the app's own font.`,
					aliases: ['font', 'typeface'],
					// a rendered row: an open sub-page keeps its descriptions when the tab redraws, so the sample follows the dropdown here
					render: (setting) => {
						let line: HTMLElement | null = null;
						setting.setDesc(
							createFragment((f) => {
								f.appendText(`${FONT_TYPE_NAMES[t][1]} Default is the app's own font.`);
								line = f.createDiv({ cls: 'osbase-cms-font-sample', text: SAMPLE });
								setSample(line, fonts()[t]);
							}),
						);
						setting.addDropdown((d) =>
							d
								.addOptions(Object.fromEntries(THEME_FONTS.map((f) => [f, FONT_NAMES[f]])))
								.setValue(fonts()[t])
								.onChange((v) => {
									if (line !== null) setSample(line, v as ThemeFont);
									void tab.setControlValue(`theme.fonts.${t}`, v);
								}),
						);
					},
				})),
			},
		],
	};
}
