/**
 * The group "Preview in Obsidian" of the Website page: where the preview opens, the release
 * repository, the local server's port (read-only: chosen on first use, src/core/website/port.ts), and
 * the sub-page "Theme and live updates" (src/core/settings/theme.ts; the database builds the CSS).
 * The Supabase URL and the publishable key are SupaBase Jump's (src/adapters/jump.ts).
 */
import type { SettingDefinitionItem, SettingDefinitionPage } from 'obsidian';
import { DEFAULT_RELEASE_REPO } from '../../core/settings/defaults';
import { isRepo } from '../../core/settings/normalize';
import { THEME_COLORS, THEME_DENSITIES, THEME_FONTS, THEME_PRESETS, type ThemeColor, themeColor, type ThemeFonts, themeLength } from '../../core/settings/theme';
import { localOrigin } from '../../core/website/url';
import { capital } from './shared';
import type { OsbaseCmsSettingTab } from './tab';

const COLOR_NAMES: Record<ThemeColor, [string, string]> = {
	background: ['Background', 'The page background.'],
	foreground: ['Text', 'The colour of the text.'],
	muted: ['Muted text', 'Dates, captions and other quiet text.'],
	accent: ['Accent', 'Links, the current menu item and the focus ring.'],
	border: ['Lines', 'Borders and dividers.'],
	surface: ['Surface', 'Cards, code blocks and other raised areas.'],
	primary: ['Buttons', 'The background of main buttons.'],
	primaryForeground: ['Button text', 'The text on main buttons.'],
};

const FONT_NAMES: Record<ThemeFonts, string> = { default: "The website's own", sans: 'Sans-serif', serif: 'Serif', classic: 'Serif headings, sans-serif text', mono: 'Monospace headings' };

const PRESET_NAMES: Record<(typeof THEME_PRESETS)[number], string> = { default: "The website's own", mono: 'Mono', forest: 'Forest', ocean: 'Ocean', plum: 'Plum' };

/** The sub-page "Theme and live updates": the preset and the tokens set over it, own CSS, live updates. */
export function themePage(tab: OsbaseCmsSettingTab): SettingDefinitionPage {
	const s = () => tab.plugin.settings;
	return {
		type: 'page',
		name: 'Theme and live updates',
		desc: 'How your website looks, and whether open pages update themselves when you change a note.',
		displayValue: () => `${PRESET_NAMES[s().theme.preset]}${s().live ? ', live' : ''}`,
		items: [
			{
				type: 'group',
				heading: 'Theme',
				items: [
					{
						name: 'Preset',
						desc: 'A ready-made palette. The colours below are set over it; leave them empty to keep the preset\'s.',
						control: { type: 'dropdown', key: 'theme.preset', options: Object.fromEntries(THEME_PRESETS.map((p) => [p, PRESET_NAMES[p]])) },
					},
					{ name: 'Density', desc: 'The spacing of the layout.', control: { type: 'dropdown', key: 'theme.density', options: Object.fromEntries(THEME_DENSITIES.map((d) => [d, capital(d)])) } },
					{
						name: 'Fonts',
						desc: "Headings and text, from the reader's own fonts.",
						control: { type: 'dropdown', key: 'theme.fonts', options: Object.fromEntries(THEME_FONTS.map((f) => [f, FONT_NAMES[f]])) },
					},
					{
						name: 'Corner radius',
						desc: "A length like 6px or 0.5rem; empty keeps the preset's.",
						control: { type: 'text', key: 'theme.radius', placeholder: '0.375rem', validate: (v: string) => (v.trim() === '' || themeLength(v) !== '' ? undefined : 'Enter a length in px, rem or em, e.g. 6px.') },
					},
					...THEME_COLORS.map((c) => ({
						name: COLOR_NAMES[c][0],
						desc: `${COLOR_NAMES[c][1]} A CSS colour, e.g. #0b5f8a or light-dark(#fff, #111); empty keeps the preset's.`,
						control: {
							type: 'text' as const,
							key: `theme.colors.${c}`,
							placeholder: "The preset's",
							validate: (v: string) => (v.trim() === '' || themeColor(v) !== '' ? undefined : 'Enter a CSS colour (no url() or image).'),
						},
					})),
					{
						name: 'Custom CSS',
						desc: 'Your own CSS, after the theme. Imports and addresses of other websites are removed, so visitors load nothing from elsewhere.',
						control: { type: 'textarea', key: 'theme.customCss', placeholder: '.prose h2 { letter-spacing: -0.01em; }' },
					},
				],
			},
			{
				type: 'group',
				heading: 'Live updates',
				items: [{ name: 'Live updates', desc: 'Open pages of your website update themselves when a note changes. Turn off to save requests on a busy site.', control: { type: 'toggle', key: 'live' } }],
			},
		],
	};
}

export function previewGroup(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const port = tab.plugin.settings.website.port;
	return {
		type: 'group',
		heading: 'Preview in Obsidian',
		items: [
			{
				name: 'Show on website',
				desc: 'Where the globe button opens a note\'s page on your computer. On a phone or tablet it always takes the note\'s tab. The address and key come from SupaBase Jump.',
				control: { type: 'dropdown', key: 'website.place', options: { beside: 'Beside the note', tab: 'In the same tab' } },
			},
			themePage(tab),
			{
				name: 'Release repository',
				desc: "The GitHub repository whose release of this plugin version has the website. Change it only for a fork you trust: its website runs as it is. Its release needs a .sha256 file next to the zip, which only shows the download arrived whole, not who made it.",
				control: { type: 'text', key: 'website.releaseRepo', placeholder: DEFAULT_RELEASE_REPO, validate: (v: string) => (isRepo(v) ? undefined : 'Enter the repository as owner/name, e.g. knifflig/osbase-cms.') },
			},
			{
				name: 'Address on this computer',
				desc: port === null ? 'Chosen when you first show the website.' : `${localOrigin(port)}: kept, so you stay signed in to your website.`,
			},
		],
	};
}
