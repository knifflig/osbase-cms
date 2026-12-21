/**
 * The website's theme and live updates, part of the settings (`theme`, `live`). The plugin keeps them;
 * the database turns them into the CSS a website loads (cms.theme_css in the setup SQL, served by
 * public.cms_shell) and sends change broadcasts while `live` is on. The same names and the same
 * normalising are cms.normalize_theme in the latest supabase/versions/cms.vN.sql;
 * supabase/fixtures/theme.json lists the names, supabase/fixtures/theme-cases.json the cases both
 * sides are tested with.
 */

/** Ready-made palettes; `default` is the website's own (no colour tokens are written). */
export const THEME_PRESETS = ['default', 'mono', 'forest', 'ocean', 'plum'] as const;
export type ThemePreset = (typeof THEME_PRESETS)[number];

/** Spacing of the layout; `comfortable` is the website's own. */
export const THEME_DENSITIES = ['compact', 'comfortable', 'spacious'] as const;
export type ThemeDensity = (typeof THEME_DENSITIES)[number];

/** Font pairs (headings / text), from the reader's system fonts; `default` is the website's own. */
export const THEME_FONTS = ['default', 'sans', 'serif', 'classic', 'mono'] as const;
export type ThemeFonts = (typeof THEME_FONTS)[number];

/**
 * The colours one can set over the preset, each a CSS token of the website (docs/app/globals.css):
 * background --ground, foreground --ink, muted --ink-muted, accent --signal (links, current item,
 * focus), border --rule, surface --raised, primary --primary, primaryForeground --primary-foreground.
 */
export const THEME_COLORS = ['background', 'foreground', 'muted', 'accent', 'border', 'surface', 'primary', 'primaryForeground'] as const;
export type ThemeColor = (typeof THEME_COLORS)[number];

export interface ThemeSettings {
	preset: ThemePreset;
	/** A CSS colour per token; '' = the preset's. */
	colors: Record<ThemeColor, string>;
	/** Corner radius, a CSS length (0, 6px, 0.375rem); '' = the preset's. */
	radius: string;
	density: ThemeDensity;
	fonts: ThemeFonts;
	/** Own CSS after the tokens. The database removes @import, url() and strings to other hosts, backslashes and `<`. */
	customCss: string;
}

export const DEFAULT_THEME: ThemeSettings = {
	preset: 'default',
	colors: Object.fromEntries(THEME_COLORS.map((c) => [c, ''])) as Record<ThemeColor, string>,
	radius: '',
	density: 'comfortable',
	fonts: 'default',
	customCss: '',
};

/** Change broadcasts to the website (Realtime) are on by default. */
export const DEFAULT_LIVE = true;

/**
 * A colour value that can go into a custom property and nothing else: hex, a colour name or a colour
 * function (rgb(), oklch(), light-dark(), color-mix(), var()), at most 200 characters, no url() or image.
 * Same patterns as cms.theme_color.
 */
const COLOR = /^[#a-zA-Z0-9.,%/ ()+-]{1,200}$/;
const NOT_A_COLOR = /(url|image|src)\s*\(/i;
const LENGTH = /^(0|[0-9]{1,3}(\.[0-9]{1,3})?(px|rem|em))$/;

/** Trims spaces, tabs and line breaks only, like the database's btrim (other white space stays and fails the patterns). */
function trim(v: string): string {
	return v.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
}

export function themeColor(v: unknown): string {
	if (typeof v !== 'string') return '';
	const t = trim(v);
	return COLOR.test(t) && !NOT_A_COLOR.test(t) ? t : '';
}

export function themeLength(v: unknown): string {
	if (typeof v !== 'string') return '';
	const t = trim(v);
	return LENGTH.test(t) ? t : '';
}

function oneOf<T extends string>(list: readonly T[], v: unknown, fallback: T): T {
	return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
}

function obj(v: unknown): Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** The theme block: unknown names fall back, colours and the radius that are no safe CSS value are ''. */
export function normalizeTheme(raw: unknown): ThemeSettings {
	const r = obj(raw);
	const colors = obj(r['colors']);
	return {
		preset: oneOf(THEME_PRESETS, r['preset'], DEFAULT_THEME.preset),
		colors: Object.fromEntries(THEME_COLORS.map((c) => [c, themeColor(colors[c])])) as Record<ThemeColor, string>,
		radius: themeLength(r['radius']),
		density: oneOf(THEME_DENSITIES, r['density'], DEFAULT_THEME.density),
		fonts: oneOf(THEME_FONTS, r['fonts'], DEFAULT_THEME.fonts),
		customCss: typeof r['customCss'] === 'string' ? r['customCss'] : '',
	};
}
