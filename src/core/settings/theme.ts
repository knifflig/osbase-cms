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

/** The website's token each kind of text sets (src/styles.css of the delivered app, branch webapp). */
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

/**
 * A font one can pick for a kind of text: a built-in stack (THEME_FONTS), or a custom font of
 * theme.customFonts as `custom:<name>` (customFontChoice).
 */
export type ThemeFontChoice = ThemeFont | `custom:${string}`;
export type ThemeFonts = Record<ThemeFontType, ThemeFontChoice>;

/** The choice that names a custom font. */
export function customFontChoice(name: string): ThemeFontChoice {
	return `custom:${name}`;
}

/** The custom font a choice names, or null for a built-in stack. */
export function customFontOf(choice: string): string | null {
	return choice.startsWith('custom:') ? choice.slice('custom:'.length) : null;
}

/** The generic family after a custom font, should it not load: monospace for code, else sans-serif. */
export const CUSTOM_FONT_FALLBACK: Record<ThemeFontType, string> = { headings: 'sans-serif', text: 'sans-serif', code: 'monospace', ui: 'sans-serif' };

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
 * The colours one can set over the preset, each a CSS token of the website (src/styles.css of the delivered app, branch webapp):
 * background --ground, foreground --ink, muted --ink-muted, accent --signal (links, current item,
 * focus), link --link (links in the text; the app uses the text colour when unset), border --rule, surface --raised, primary --primary, primaryForeground --primary-foreground.
 */
export const THEME_COLORS = ['background', 'foreground', 'muted', 'accent', 'link', 'border', 'surface', 'primary', 'primaryForeground'] as const;
export type ThemeColor = (typeof THEME_COLORS)[number];

/** The ratios one can choose between heading steps (a modular scale): major second to perfect fourth. */
export const TYPE_RATIOS = [1.125, 1.2, 1.25, 1.333] as const;
export type TypeRatio = (typeof TYPE_RATIOS)[number];
/** The base text size in px one can choose. */
export const TYPE_BASE_MIN = 14;
export const TYPE_BASE_MAX = 22;
/** The line length of the running text in ch one can choose. */
export const MEASURE_MIN = 50;
export const MEASURE_MAX = 90;

/** The type scale: the base text size (px) and the ratio between heading steps; null = the app's own. */
export interface TypeScale {
	base: number | null;
	ratio: TypeRatio | null;
}

/** Where a custom font comes from: a font file in the vault (served from Storage, as media) or a web address. */
export const CUSTOM_FONT_SOURCES = ['file', 'url'] as const;
export type CustomFontSource = (typeof CUSTOM_FONT_SOURCES)[number];

/** A font of the site's own: the website loads it with an @font-face rule (cms.theme_css). */
export interface CustomFont {
	/** The font family's name, as the picker and the CSS show it (fontNameOk). */
	name: string;
	source: CustomFontSource;
	/** source file: the vault path of a .woff2, .woff, .ttf or .otf file. */
	file: string;
	/** source url: an https address of such a file (fontUrl); '' when none or not allowed. */
	url: string;
}

export interface CustomFonts {
	/** Off: no @font-face is written and custom fonts chosen for a kind of text are not used. */
	enabled: boolean;
	fonts: CustomFont[];
}

export interface ThemeSettings {
	preset: ThemePreset;
	/** A CSS colour per token; '' = the preset's. */
	colors: Record<ThemeColor, string>;
	/** Corner radius, a CSS length (0, 6px, 0.375rem); '' = the preset's. */
	radius: string;
	density: ThemeDensity;
	/** A font per kind of text; `default` = the website's own. */
	fonts: ThemeFonts;
	/** The base size and the ratio of the headings (--font-size-base, --type-ratio). */
	typeScale: TypeScale;
	/** The longest line of running text in ch (--measure); null = the app's own. */
	measure: number | null;
	/** The site's own fonts (@font-face), offered in the font picker as `custom:<name>`. */
	customFonts: CustomFonts;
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
	typeScale: { base: null, ratio: null },
	measure: null,
	customFonts: { enabled: false, fonts: [] },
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
 * Every # starts a hex code of exactly 3, 4, 6 or 8 digits (HEX: removed, no # may be left).
 * Same patterns as cms.theme_color.
 */
const COLOR = /^[#a-zA-Z0-9.,%/ ()+-]{1,200}$/;
const NOT_A_COLOR = /(url|image|src)\s*\(/i;
const HEX = /#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z])/g;
const LENGTH = /^(0|[0-9]{1,3}(\.[0-9]{1,3})?(px|rem|em))$/;

/** Trims spaces, tabs and line breaks only, like the database's btrim (other white space stays and fails the patterns). */
function trim(v: string): string {
	return v.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
}

export function themeColor(v: unknown): string {
	if (typeof v !== 'string') return '';
	const t = trim(v);
	return COLOR.test(t) && !NOT_A_COLOR.test(t) && !t.replace(HEX, '').includes('#') ? t : '';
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

/**
 * The fonts: an object of known names per kind of text, or an earlier version's pair name (OLD_FONTS).
 * `custom:<name>` stays while a custom font of that name is in `custom` (enabled or not).
 */
export function normalizeFonts(raw: unknown, custom: readonly CustomFont[] = []): ThemeFonts {
	const r: Record<string, unknown> = typeof raw === 'string' ? (Object.prototype.hasOwnProperty.call(OLD_FONTS, raw) ? { ...OLD_FONTS[raw] } : {}) : obj(raw);
	const pick = (v: unknown): ThemeFontChoice => {
		const name = typeof v === 'string' ? customFontOf(v) : null;
		if (name !== null && custom.some((f) => f.name === name)) return customFontChoice(name);
		return oneOf(THEME_FONTS, v, 'default');
	};
	return Object.fromEntries(THEME_FONT_TYPES.map((t) => [t, pick(r[t])])) as ThemeFonts;
}

/** A custom font's name: letters, digits, spaces, _ and -, starting with a letter or digit, at most 60 characters. Same as cms.normalize_theme. */
const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,59}$/;

export function fontNameOk(v: string): boolean {
	return FONT_NAME.test(v);
}

/** The font file types and their CSS format(). */
export const FONT_FORMATS: Record<string, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' };

/** The format() of a font file's path or address, by its extension (before ? of an address); null if none. */
export function fontFormat(pathOrUrl: string): string | null {
	const m = /\.([a-z0-9]+)$/.exec((pathOrUrl.split('?')[0] ?? '').toLowerCase());
	return m === null ? null : (FONT_FORMATS[m[1]!] ?? null);
}

/**
 * An address a custom font may load from: https, a host name, a path ending in a font file's extension,
 * an optional query; no quotes, parentheses, backslashes, spaces or fragment, at most 500 characters,
 * so it can stand in url("…") as it is. Same as cms.font_url.
 */
const FONT_URL = /^https:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?\/[A-Za-z0-9._~!$&*+,;=:@%/-]*(\?[A-Za-z0-9._~!$&*+,;=:@%/?-]*)?$/;

export function fontUrl(v: unknown): string {
	if (typeof v !== 'string') return '';
	const t = trim(v);
	return t.length <= 500 && FONT_URL.test(t) && fontFormat(t) !== null ? t : '';
}

/**
 * The custom fonts: entries with a valid name (first of a name wins, names compared without case); a bad
 * source is file, a file that is no .woff2, .woff, .ttf or .otf '' (fontFormat), a bad address ''.
 * Same as cms.custom_fonts.
 */
export function normalizeCustomFonts(raw: unknown): CustomFonts {
	const r = obj(raw);
	const seen = new Set<string>();
	const fonts: CustomFont[] = [];
	for (const x of Array.isArray(r['fonts']) ? (r['fonts'] as unknown[]) : []) {
		const f = obj(x);
		const name = typeof f['name'] === 'string' ? trim(f['name']) : '';
		if (!FONT_NAME.test(name) || seen.has(name.toLowerCase())) continue;
		seen.add(name.toLowerCase());
		const file = typeof f['file'] === 'string' ? trim(f['file']) : '';
		fonts.push({
			name,
			source: oneOf(CUSTOM_FONT_SOURCES, f['source'], 'file'),
			file: fontFormat(file) === null ? '' : file,
			url: fontUrl(f['url']),
		});
	}
	return { enabled: typeof r['enabled'] === 'boolean' ? r['enabled'] : false, fonts };
}

/** A whole number from `min` to `max`, else null. */
function whole(v: unknown, min: number, max: number): number | null {
	return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

export function normalizeTypeScale(raw: unknown): TypeScale {
	const r = obj(raw);
	const ratio = r['ratio'];
	return {
		base: whole(r['base'], TYPE_BASE_MIN, TYPE_BASE_MAX),
		ratio: typeof ratio === 'number' && (TYPE_RATIOS as readonly number[]).includes(ratio) ? (ratio as TypeRatio) : null,
	};
}

/** The theme block: unknown names fall back, a vault path is trimmed, colours and the radius that are no safe CSS value are ''. */
export function normalizeTheme(raw: unknown): ThemeSettings {
	const r = obj(raw);
	const colors = obj(r['colors']);
	const customFonts = normalizeCustomFonts(r['customFonts']);
	return {
		preset: oneOf(THEME_PRESETS, r['preset'], DEFAULT_THEME.preset),
		colors: Object.fromEntries(THEME_COLORS.map((c) => [c, themeColor(colors[c])])) as Record<ThemeColor, string>,
		radius: themeLength(r['radius']),
		density: oneOf(THEME_DENSITIES, r['density'], DEFAULT_THEME.density),
		fonts: normalizeFonts(r['fonts'], customFonts.fonts),
		typeScale: normalizeTypeScale(r['typeScale']),
		measure: whole(r['measure'], MEASURE_MIN, MEASURE_MAX),
		customFonts,
		customCss: typeof r['customCss'] === 'string' ? r['customCss'] : '',
		customCssSource: oneOf(THEME_CSS_SOURCES, r['customCssSource'], DEFAULT_THEME.customCssSource),
		customCssFile: typeof r['customCssFile'] === 'string' ? trim(r['customCssFile']) : '',
		customCssFileText: typeof r['customCssFileText'] === 'string' ? r['customCssFileText'] : '',
	};
}
