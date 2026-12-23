/**
 * The theme as CSS: the TypeScript twin of cms.theme_css (with cms.theme_tokens, cms.clean_css and
 * cms.css_url_ok) in the latest supabase/versions/cms.vN.sql. The database serves it to the website
 * (cms_shell's theme_css); the plugin puts the same CSS on its status pages (src/ui/views/status.ts), so
 * they follow the theme settings without asking the database. Both are tested with the cases of
 * supabase/fixtures/theme-css-cases.json (tests/unit/core/theme-css.test.ts, supabase/tests/100_website.sql).
 */
import { CUSTOM_FONT_FALLBACK, customFontOf, fontFormat, THEME_COLORS, THEME_FONT_STACKS, THEME_FONT_TOKENS, THEME_FONT_TYPES, type ThemeColor, type ThemeFont, type ThemeSettings } from './theme';

/** The palette tokens of each preset (default: none, the website's own). */
const PRESET_TOKENS: Record<string, Record<string, string>> = {
	mono: {
		ground: 'light-dark(#ffffff, #0a0a0a)',
		ink: 'light-dark(#0a0a0a, #fafafa)',
		'ink-muted': 'light-dark(#525252, #a3a3a3)',
		signal: 'light-dark(#0a0a0a, #fafafa)',
		rule: 'light-dark(#e5e5e5, #262626)',
		raised: 'light-dark(#f5f5f5, #171717)',
	},
	forest: {
		ground: 'light-dark(#f7f8f3, #141c17)',
		ink: 'light-dark(#1b2a21, #eef2ea)',
		'ink-muted': 'light-dark(#4f5e54, #a9b8ad)',
		signal: 'light-dark(#2f6b3a, #8fd19e)',
		rule: 'light-dark(#dfe5d8, #33443a)',
		raised: 'light-dark(#eef1e8, #1d2820)',
	},
	ocean: {
		ground: 'light-dark(#f6f9fb, #0f1a24)',
		ink: 'light-dark(#102030, #e8f0f6)',
		'ink-muted': 'light-dark(#4b5d6e, #a6b6c4)',
		signal: 'light-dark(#0b5f8a, #7cc4ec)',
		rule: 'light-dark(#d6e2ea, #2b3d4d)',
		raised: 'light-dark(#ecf2f6, #172533)',
	},
	plum: {
		ground: 'light-dark(#fbf8fb, #1c1420)',
		ink: 'light-dark(#2a1830, #f4ecf6)',
		'ink-muted': 'light-dark(#64516b, #bfaec5)',
		signal: 'light-dark(#7a2e8c, #d9a1e8)',
		rule: 'light-dark(#eadcef, #45334c)',
		raised: 'light-dark(#f4edf6, #261c2b)',
	},
};

/** The layout tokens of each density (comfortable: none). */
const DENSITY_TOKENS: Record<string, Record<string, string>> = {
	compact: {
		gutter: 'clamp(0.75rem, 0.4rem + 1.6vw, 2rem)',
		'grid-gap': 'clamp(0.75rem, 0.6rem + 0.6vw, 1rem)',
		'space-section': 'clamp(2rem, 1.5rem + 2.2vw, 3.5rem)',
		'space-title': '1.5rem',
	},
	spacious: {
		gutter: 'clamp(1.25rem, 0.6rem + 3.2vw, 4rem)',
		'grid-gap': 'clamp(1.25rem, 1rem + 1.1vw, 2rem)',
		'space-section': 'clamp(4rem, 2.8rem + 5.6vw, 8rem)',
		'space-title': '3.5rem',
	},
};

/** The token each colour sets. */
const COLOR_TOKENS: Record<ThemeColor, string> = {
	background: 'ground',
	foreground: 'ink',
	muted: 'ink-muted',
	accent: 'signal',
	link: 'link',
	border: 'rule',
	surface: 'raised',
	primary: 'primary',
	primaryForeground: 'primary-foreground',
};

/** The order the tokens are written in. */
const TOKEN_ORDER = [
	'ground',
	'ink',
	'ink-muted',
	'signal',
	'link',
	'rule',
	'raised',
	'primary',
	'primary-foreground',
	'radius',
	'font-body',
	'font-display',
	'font-code',
	'font-ui',
	'font-size-base',
	'type-ratio',
	'measure',
	'gutter',
	'grid-gap',
	'space-section',
	'space-title',
];

/**
 * Postgres' \s in the database (UTF-8, ICU), as cms.css_url_ok removes it: ASCII white space, U+001C–U+001F,
 * U+0085 and Unicode's space separators (a no-break space, U+2028, U+3000, …). Listed from the database
 * image; JavaScript's \s differs (U+FEFF, but not U+001C–U+001F or U+0085). supabase/fixtures/theme-css-cases.json
 * pins a no-break space and U+2028 for both.
 */
// eslint-disable-next-line no-control-regex -- the control characters are white space to Postgres
const SPACE = /[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g;

/** cms.css_url_ok: a data: URL, or a relative address on the site's own host. */
export function cssUrlOk(u: string): boolean {
	const x = u.replace(SPACE, '').toLowerCase();
	return x.startsWith('data:') || (!x.includes(':') && !x.startsWith('//') && !x.startsWith('/\\'));
}

/** Postgres' btrim(text, characters). */
function btrim(s: string, chars: string): string {
	let a = 0;
	let b = s.length;
	while (a < b && chars.includes(s[a]!)) a++;
	while (b > a && chars.includes(s[b - 1]!)) b--;
	return s.slice(a, b);
}

const TOKEN = /("[^"]*"?|'[^']*'?|url\([^)]*\)?|[^"'u]+|u)/gi;

/** One pass over the tokens: a string or url() to another host is emptied (or dropped). */
function cleanTokens(v: string): string {
	return v.replace(TOKEN, (m) => {
		if (m.startsWith('"')) return cssUrlOk(btrim(m, '"')) ? m : '""';
		if (m.startsWith("'")) return cssUrlOk(btrim(m, "'")) ? m : "''";
		if (m.slice(0, 4).toLowerCase() === 'url(' && m.length > 1) return cssUrlOk(btrim(m.replace(/^url\(|\)$/gi, ''), ' "\'')) ? m : '';
		return m;
	});
}

/** cms.clean_css: custom CSS as a website may load it without asking anyone else (the privacy rule). */
export function cleanCss(t: string): string {
	// eslint-disable-next-line no-control-regex -- the control characters are what this removes
	let v = t.replace(/[\x01-\x1f\x7f]/g, ' ').replace(/[\\<]/g, '');
	// [^] as Postgres' `.`: any character, line separators too
	v = v.replace(/\/\*[^]*?\*\//g, ' ').replace(/\/\*[^]*$/, '');
	for (let n = 0; ; n++) {
		const prev = v;
		// cms-media: is the form of the generated @font-face only (the website signs it): never from custom CSS
		v = cleanTokens(v)
			.replace(/@import[^;]*(;|$)/gi, '')
			.replace(/cms-media:/gi, '');
		if (v === prev) return v;
		if (n + 1 > 20) return '';
	}
}

/** The theme's tokens, by name without `--`, as cms.theme_css merges them. */
function tokens(theme: ThemeSettings): Map<string, string> {
	const t = new Map<string, string>();
	for (const [k, v] of Object.entries(PRESET_TOKENS[theme.preset] ?? {})) t.set(k, v);
	for (const [k, v] of Object.entries(DENSITY_TOKENS[theme.density] ?? {})) t.set(k, v);
	for (const type of THEME_FONT_TYPES) {
		const font = theme.fonts[type];
		const custom = customFontOf(font);
		if (custom !== null) {
			// a custom font only while custom fonts are on and the font is still listed
			if (theme.customFonts.enabled && theme.customFonts.fonts.some((f) => f.name === custom)) t.set(THEME_FONT_TOKENS[type], `"${custom}", ${CUSTOM_FONT_FALLBACK[type]}`);
		} else if (font !== 'default') t.set(THEME_FONT_TOKENS[type], THEME_FONT_STACKS[font as Exclude<ThemeFont, 'default'>]);
	}
	for (const c of THEME_COLORS) if (theme.colors[c] !== '') t.set(COLOR_TOKENS[c], theme.colors[c]);
	if (theme.radius !== '') t.set('radius', theme.radius);
	if (theme.typeScale.base !== null) t.set('font-size-base', `${theme.typeScale.base}px`);
	if (theme.typeScale.ratio !== null) t.set('type-ratio', String(theme.typeScale.ratio));
	if (theme.measure !== null) t.set('measure', `${theme.measure}ch`);
	return t;
}

/** Where the website signs a Storage key before it uses the CSS: `url("cms-media:<key>")` (the shell contract). */
export const FONT_KEY_SCHEME = 'cms-media:';

/** A Storage key that can stand in url("…") as it is: no quote, backslash, < or >, no control character. Same as cms.theme_css. */
// eslint-disable-next-line no-control-regex -- control characters are what this refuses
const KEY_OK = /^[^"\\<>\x00-\x1f\x7f]{1,1000}$/;

/**
 * The @font-face rules of the custom fonts, in their order, while custom fonts are on: a vault file by
 * its Storage key (`keys`: font name → key, as cms.rebuild resolves the file; a file without one is
 * left out), an address as it is (normalizeTheme let only https font addresses through). Nothing else
 * reaches url(): the custom CSS is cleaned on its own (cleanCss).
 */
function fontFaces(theme: ThemeSettings, keys: Readonly<Record<string, string>>): string[] {
	if (!theme.customFonts.enabled) return [];
	return theme.customFonts.fonts.flatMap((f) => {
		const key = keys[f.name];
		const src = f.source === 'file' ? (typeof key === 'string' && KEY_OK.test(key) ? `${FONT_KEY_SCHEME}${key}` : '') : f.url;
		const format = fontFormat(f.source === 'file' ? f.file : f.url);
		if (src === '' || format === null) return [];
		return [`@font-face{font-family:"${f.name}";src:url("${src}") format("${format}");font-display:swap}`];
	});
}

/**
 * The theme as the CSS the database makes (cms.theme_css): the @font-face rules of the custom fonts,
 * each on its own line, then `:root{--token:value;…}`, then the cleaned custom CSS on its own line; ''
 * when nothing is set. `theme`: normalised settings (normalizeTheme); `fontKeys`: the Storage key of
 * each custom font file by font name (the plugin has none: its status pages leave those fonts out).
 */
export function themeCss(theme: ThemeSettings, fontKeys: Readonly<Record<string, string>> = {}): string {
	const t = tokens(theme);
	const vars = TOKEN_ORDER.filter((k) => t.has(k)).map((k) => `--${k}:${t.get(k)!}`);
	const custom = btrim(cleanCss(theme.customCssSource === 'file' ? theme.customCssFileText : theme.customCss), ' \t\r\n');
	return [...fontFaces(theme, fontKeys), vars.length > 0 ? `:root{${vars.join(';')}}` : null, custom === '' ? null : custom].filter((p) => p !== null).join('\n');
}
