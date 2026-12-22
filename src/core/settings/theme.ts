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

/**
 * The kinds of text one can give a font: headings (--font-display), text (--font-body), code
 * (--font-code), and menus and buttons (--font-ui).
 */
export const THEME_FONT_TYPES = ['headings', 'text', 'code', 'ui'] as const;
export type ThemeFontType = (typeof THEME_FONT_TYPES)[number];

/** The website's token each kind of text sets (app/src/styles.css, the delivered app). */
export const THEME_FONT_TOKENS: Record<ThemeFontType, string> = { headings: 'font-display', text: 'font-body', code: 'font-code', ui: 'font-ui' };

/** The fonts one can pick for each kind of text; `default` is the website's own (no token is written). */
export const THEME_FONTS = ['default', 'system-sans', 'system-serif', 'rounded', 'humanist', 'slab', 'mono'] as const;
export type ThemeFont = (typeof THEME_FONTS)[number];

/**
 * The CSS font-family stack of each font: only fonts already on the reader's system, so a website
 * loads nothing from elsewhere for them (the privacy rule). After the stacks of Modern Font Stacks
 * (modernfontstacks.com, CC0), with double quotes only, as the database writes them into its CSS.
 * The same stacks are cms.theme_tokens('font', …) in the latest supabase/versions/cms.vN.sql and
 * `fontStacks` in supabase/fixtures/theme.json.
 */
export const THEME_FONT_STACKS: Record<Exclude<ThemeFont, 'default'>, string> = {
	'system-sans': 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
	'system-serif': 'ui-serif, Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif',
	rounded: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, sans-serif',
	humanist: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", sans-serif',
	slab: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small", serif',
	mono: 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace',
};

export type ThemeFonts = Record<ThemeFontType, ThemeFont>;

/**
 * The font pairs of earlier versions (one name for headings and text), as the new shape: sans and
 * serif set both, classic serif headings over sans-serif text, mono monospace headings over
 * sans-serif text (what each wrote before).
 */
const OLD_FONTS: Record<string, Partial<ThemeFonts>> = {
	sans: { headings: 'system-sans', text: 'system-sans' },
	serif: { headings: 'system-serif', text: 'system-serif' },
	classic: { headings: 'system-serif', text: 'system-sans' },
	mono: { headings: 'mono', text: 'system-sans' },
};

/** Where the custom CSS comes from: written in the settings, or a CSS file in the vault. */
export const THEME_CSS_SOURCES = ['text', 'file'] as const;
export type ThemeCssSource = (typeof THEME_CSS_SOURCES)[number];

/**
 * The colours one can set over the preset, each a CSS token of the website (app/src/styles.css, the delivered app):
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
	/** A font per kind of text; `default` = the website's own. */
	fonts: ThemeFonts;
	/** Own CSS written in the settings, after the tokens. The database removes @import, url() and strings to other hosts, backslashes and `<`. */
	customCss: string;
	/** Which own CSS the website gets: customCss (`text`) or customCssFileText (`file`). */
	customCssSource: ThemeCssSource;
	/** The vault path of the CSS file, for customCssSource `file`; '' = none. */
	customCssFile: string;
	/**
	 * The text of customCssFile as the plugin copied it last (src/features/website/custom-css.ts); kept
	 * apart from customCss, so switching to a file never replaces the CSS written by hand. Cleaned as customCss.
	 */
	customCssFileText: string;
}

export const DEFAULT_THEME: ThemeSettings = {
	preset: 'default',
	colors: Object.fromEntries(THEME_COLORS.map((c) => [c, ''])) as Record<ThemeColor, string>,
	radius: '',
	density: 'comfortable',
	fonts: Object.fromEntries(THEME_FONT_TYPES.map((t) => [t, 'default'])) as ThemeFonts,
	customCss: '',
	customCssSource: 'text',
	customCssFile: '',
	customCssFileText: '',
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

/** The fonts: an object of known names per kind of text, or an earlier version's pair name (OLD_FONTS). */
export function normalizeFonts(raw: unknown): ThemeFonts {
	const r: Record<string, unknown> = typeof raw === 'string' ? (Object.prototype.hasOwnProperty.call(OLD_FONTS, raw) ? { ...OLD_FONTS[raw] } : {}) : obj(raw);
	return Object.fromEntries(THEME_FONT_TYPES.map((t) => [t, oneOf(THEME_FONTS, r[t], 'default')])) as ThemeFonts;
}

/** The theme block: unknown names fall back, a vault path is trimmed, colours and the radius that are no safe CSS value are ''. */
export function normalizeTheme(raw: unknown): ThemeSettings {
	const r = obj(raw);
	const colors = obj(r['colors']);
	return {
		preset: oneOf(THEME_PRESETS, r['preset'], DEFAULT_THEME.preset),
		colors: Object.fromEntries(THEME_COLORS.map((c) => [c, themeColor(colors[c])])) as Record<ThemeColor, string>,
		radius: themeLength(r['radius']),
		density: oneOf(THEME_DENSITIES, r['density'], DEFAULT_THEME.density),
		fonts: normalizeFonts(r['fonts']),
		customCss: typeof r['customCss'] === 'string' ? r['customCss'] : '',
		customCssSource: oneOf(THEME_CSS_SOURCES, r['customCssSource'], DEFAULT_THEME.customCssSource),
		customCssFile: typeof r['customCssFile'] === 'string' ? trim(r['customCssFile']) : '',
		customCssFileText: typeof r['customCssFileText'] === 'string' ? r['customCssFileText'] : '',
	};
}
