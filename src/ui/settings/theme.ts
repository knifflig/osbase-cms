/**
 * The sub-page Theme of Website → Preview in Obsidian (src/core/settings/theme.ts; the database builds
 * the CSS): a preset, density and corner radius, the sub-pages Colours (./colors.ts) and Fonts
 * (./fonts.ts), and custom CSS, written here or read from a CSS file in the vault
 * (src/features/website/custom-css.ts copies it into the settings).
 */
import type { SettingDefinitionPage, TFile } from 'obsidian';
import { THEME_DENSITIES, THEME_PRESETS, themeLength } from '../../core/settings/theme';
import { CSS_FILE_PROBLEMS } from '../../features/website/custom-css';
import { colorsPage } from './colors';
import { fontsPage } from './fonts';
import { capital } from './shared';
import type { OsbaseCmsSettingTab } from './tab';

export const PRESET_NAMES: Record<(typeof THEME_PRESETS)[number], string> = { default: 'Default', mono: 'Mono', forest: 'Forest', ocean: 'Ocean', plum: 'Plum' };

/** Control key of the toggle "From a file in the vault" (theme.customCssSource text | file; see tab.ts). */
export const CSS_FROM_FILE_KEY = 'theme.customCssFromFile';

const isCss = (f: TFile): boolean => f.extension.toLowerCase() === 'css';

export function themePage(tab: OsbaseCmsSettingTab): SettingDefinitionPage {
	const t = () => tab.plugin.settings.theme;
	const fromFile = () => t().customCssSource === 'file';
	const problem = tab.plugin.customCss.problem;
	return {
		type: 'page',
		name: 'Theme',
		desc: 'How the website app osBase CMS delivers looks: colours, fonts, spacing and your own CSS.',
		displayValue: () => PRESET_NAMES[t().preset],
		items: [
			{
				type: 'group',
				items: [
					{
						name: 'Preset',
						desc: "A ready-made palette. Colours set under Colours go over it; Default is the app's own design.",
						control: { type: 'dropdown', key: 'theme.preset', options: Object.fromEntries(THEME_PRESETS.map((p) => [p, PRESET_NAMES[p]])) },
					},
					{ name: 'Density', desc: 'The spacing of the layout.', control: { type: 'dropdown', key: 'theme.density', options: Object.fromEntries(THEME_DENSITIES.map((d) => [d, capital(d)])) } },
					{
						name: 'Corner radius',
						desc: "A length like 6px or 0.5rem; empty keeps the preset's.",
						control: { type: 'text', key: 'theme.radius', placeholder: '0.375rem', validate: (v: string) => (v.trim() === '' || themeLength(v) !== '' ? undefined : 'Enter a length in px, rem or em, e.g. 6px.') },
					},
					colorsPage(tab),
					fontsPage(tab),
				],
			},
			{
				type: 'group',
				heading: 'Custom CSS',
				items: [
					{
						name: 'From a file in the vault',
						desc: 'Off: the CSS written here. On: a CSS file of your vault, copied into the settings whenever it changes. Your written CSS stays for when you switch back.',
						control: { type: 'toggle', key: CSS_FROM_FILE_KEY },
					},
					{
						name: 'Custom CSS',
						desc: 'Your own CSS, after the theme. Imports and addresses of other websites are removed, so visitors load nothing from elsewhere.',
						visible: () => !fromFile(),
						control: { type: 'textarea', key: 'theme.customCss', placeholder: '.prose h2 { letter-spacing: -0.01em; }' },
					},
					{
						name: 'CSS file',
						desc: 'A .css file in your vault, used after the theme. Imports and addresses of other websites are removed, so visitors load nothing from elsewhere.',
						visible: fromFile,
						control: { type: 'file', key: 'theme.customCssFile', placeholder: 'website/theme.css', filter: isCss },
					},
					{
						name: problem === null ? 'File not copied' : CSS_FILE_PROBLEMS[problem],
						desc: problem === 'not-css' ? 'Choose a file whose name ends in .css. The website keeps the CSS copied last.' : `${t().customCssFile}: the website keeps the CSS copied last.`,
						visible: () => fromFile() && tab.plugin.customCss.problem !== null,
					},
				],
			},
		],
	};
}
