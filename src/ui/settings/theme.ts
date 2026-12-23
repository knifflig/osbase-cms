/**
 * The sub-page Theme of Publishing → App settings (src/core/settings/theme.ts; the database builds
 * the CSS): a preset, density and corner radius, the sub-pages Colours (./colors.ts) and Fonts
 * (./fonts.ts), and custom CSS, written here or read from a CSS file in the vault
 * (src/features/website/custom-css.ts copies it into the settings).
 */
import type { SettingDefinitionPage, TFile } from 'obsidian';
import { CURRENT_LOOK, THEME_PRESET_PREFIX } from '../../core/settings/obsidian-theme';
import { MEASURE_MAX, MEASURE_MIN, THEME_DENSITIES, THEME_PRESETS, TYPE_BASE_MAX, TYPE_BASE_MIN, TYPE_RATIOS, themeLength } from '../../core/settings/theme';
import { CSS_FILE_PROBLEMS } from '../../features/website/custom-css';
import { colorsPage } from './colors';
import { fontsPage } from './fonts';
import { capital } from './shared';
import type { OsbaseCmsSettingTab } from './tab';

export const PRESET_NAMES: Record<(typeof THEME_PRESETS)[number], string> = { default: 'Default', mono: 'Mono', forest: 'Forest', ocean: 'Ocean', plum: 'Plum' };

const RATIO_NAMES: Record<number, string> = { 1.125: 'Major second', 1.2: 'Minor third', 1.25: 'Major third', 1.333: 'Perfect fourth' };

/** The options of Text size: Default, then each size in px (keys with their unit, see tab.ts numberUnit). */
export function baseSizeOptions(): Record<string, string> {
	const o: Record<string, string> = { '': 'Default' };
	for (let px = TYPE_BASE_MIN; px <= TYPE_BASE_MAX; px++) o[`${px}px`] = `${px} px`;
	return o;
}

/** The options of Heading scale: Default, then each ratio with its name. */
export function ratioOptions(): Record<string, string> {
	return { '': 'Default', ...Object.fromEntries(TYPE_RATIOS.map((r) => [String(r), `${r} (${RATIO_NAMES[r]})`])) };
}

/** The options of Line length: Default, every 5 characters, and the stored value if it is between them. */
export function measureOptions(current: number | null): Record<string, string> {
	const o: Record<string, string> = { '': 'Default' };
	const values = new Set<number>();
	for (let ch = MEASURE_MIN; ch <= MEASURE_MAX; ch += 5) values.add(ch);
	if (current !== null) values.add(current);
	for (const ch of [...values].sort((a, b) => a - b)) o[`${ch}ch`] = `${ch} characters`;
	return o;
}

/**
 * The Preset dropdown: the palettes, then one entry per installed Obsidian theme ("Theme: <name>") and
 * Obsidian's current look. Those fill in the colours and fonts once (tab.ts applyThemePreset); the
 * stored preset is then Default.
 */
export function presetOptions(themes: { names: readonly string[]; inUse: string }): Record<string, string> {
	return {
		...Object.fromEntries(THEME_PRESETS.map((p) => [p, PRESET_NAMES[p]])),
		[CURRENT_LOOK]: "Obsidian's current look",
		...Object.fromEntries(themes.names.map((t) => [`${THEME_PRESET_PREFIX}${t}`, t === themes.inUse ? `Theme: ${t} (in use)` : `Theme: ${t}`])),
	};
}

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
						desc: "A ready-made palette. Colours set under Colours go over it; Default is the app's own design. A theme installed in Obsidian, or Obsidian's current look, fills in the colours and fonts once; change them after as you like.",
						control: { type: 'dropdown', key: 'theme.preset', options: presetOptions(tab.themeNames()) },
					},
					{ name: 'Density', desc: 'The spacing of the layout.', control: { type: 'dropdown', key: 'theme.density', options: Object.fromEntries(THEME_DENSITIES.map((d) => [d, capital(d)])) } },
					{
						name: 'Corner radius',
						desc: "A length like 6px or 0.5rem; empty keeps the preset's.",
						control: { type: 'text', key: 'theme.radius', placeholder: '0.375rem', validate: (v: string) => (v.trim() === '' || themeLength(v) !== '' ? undefined : 'Enter a length in px, rem or em, for example 6px.') },
					},
					colorsPage(tab),
					fontsPage(tab),
				],
			},
			{
				type: 'group',
				heading: 'Text',
				items: [
					{ name: 'Text size', desc: "The size of the running text. Default is the app's own.", aliases: ['type scale', 'font size'], control: { type: 'dropdown', key: 'theme.typeScale.base', options: baseSizeOptions() } },
					{
						name: 'Heading scale',
						desc: "How much larger each heading level is than the one below it (the type scale). Default is the app's own.",
						aliases: ['type scale', 'ratio'],
						control: { type: 'dropdown', key: 'theme.typeScale.ratio', options: ratioOptions() },
					},
					{
						name: 'Line length',
						desc: "The longest line of running text, in characters. Default is the app's own.",
						aliases: ['measure', 'width'],
						control: { type: 'dropdown', key: 'theme.measure', options: measureOptions(t().measure) },
					},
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
