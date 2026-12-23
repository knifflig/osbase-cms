/**
 * Presets from Obsidian themes: the CSS variables an Obsidian theme sets (its theme.css, or the values
 * the running app computes) mapped to the website's theme settings. Pure: src/adapters/themes.ts reads
 * the files and the live values, src/ui/settings/theme.ts offers the result as a preset.
 *
 * Own code, checked first: Obsidian has no API that lists a theme's variables, and a CSS parser
 * (postcss, csstree) would be a dependency of the bundle for the few rules read here. The parser below
 * reads only the rules whose selector is the page itself (body, :root, html) or a mode
 * (.theme-light, .theme-dark, body.theme-dark, …), in any @media or other block; every other rule is
 * skipped. src/adapters/themes.ts does not read a theme.css over 2 MB.
 */
import {
	type CustomFont,
	customFontChoice,
	THEME_COLORS,
	THEME_FONT_STACKS,
	THEME_FONT_TYPES,
	type ThemeColor,
	themeColor,
	type ThemeFont,
	type ThemeFontChoice,
	type ThemeFontType,
} from './theme';

/** The variables of a theme: those of the page (both modes), then each mode's over them. */
export interface ThemeVariables {
	base: Record<string, string>;
	light: Record<string, string>;
	dark: Record<string, string>;
}

/** What a preset from a theme sets: every colour ('' where the theme has none) and every font (default where none fits). */
export interface ThemePresetValues {
	colors: Record<ThemeColor, string>;
	fonts: Record<ThemeFontType, ThemeFontChoice>;
}

type Scope = keyof ThemeVariables;

/**
 * The scope of a selector list: a mode, the page, or null when none of its selectors is one of them.
 * Other selectors in the list (a theme's variants, `.theme-light.minimal-default-light`) are left aside:
 * the rule counts for the selectors that are.
 */
function scopeOf(selectors: string): Scope | null {
	let scope: Scope | null = null;
	for (const raw of selectors.split(',')) {
		const sel = raw.trim().replace(/\s+/g, ' ');
		const m = /^(?:(?:html|body|:root)?(\.theme-(light|dark))?|\.theme-(light|dark) (?:body|:root|html))$/.exec(sel);
		if (sel === '' || m === null) continue;
		const s: Scope = ((m[2] ?? m[3]) as 'light' | 'dark' | undefined) ?? 'base';
		// a rule for both modes at once counts for the page
		scope = scope === null || scope === s ? s : 'base';
	}
	return scope;
}

/** The declarations of custom properties in a block's text. */
function declarations(block: string): Array<[string, string]> {
	const out: Array<[string, string]> = [];
	for (const part of block.split(';')) {
		const m = /^\s*(--[A-Za-z0-9_-]+)\s*:([^]*)$/.exec(part);
		if (m === null) continue;
		const value = m[2]!.replace(/!important\s*$/i, '').trim();
		if (value !== '') out.push([m[1]!, value]);
	}
	return out;
}

/** The text without its comments (an unclosed comment runs to the end), in one pass. */
function withoutComments(css: string): string {
	let out = '';
	let from = 0;
	for (let at = css.indexOf('/*'); at !== -1; at = css.indexOf('/*', from)) {
		out += `${css.slice(from, at)} `;
		const end = css.indexOf('*/', at + 2);
		if (end === -1) return out;
		from = end + 2;
	}
	return out + css.slice(from);
}

/**
 * Reads the variables of the page and of each mode from a theme's CSS. Later rules win, as in the
 * browser. One pass over the characters (a regex over innermost blocks took quadratic time on a long
 * text without braces): a stack of the open blocks, each with its selector (the text since the last
 * `{`, `}` or `;`) and its own declarations (its text outside the blocks nested in it), so a rule
 * that has nested rules keeps its own variables. A block counts when it closes.
 */
export function parseThemeCss(css: string): ThemeVariables {
	const vars: ThemeVariables = { base: {}, light: {}, dark: {} };
	const text = withoutComments(css);
	const open: Array<{ selector: string; own: string[] }> = [];
	let selectorFrom = 0; // where the text that may be a selector starts
	let ownFrom = 0; // where the innermost open block's own text continues
	for (let i = 0; i < text.length; i++) {
		const ch = text.charCodeAt(i);
		if (ch === 0x7b /* { */) {
			open[open.length - 1]?.own.push(text.slice(ownFrom, selectorFrom));
			open.push({ selector: text.slice(selectorFrom, i), own: [] });
			selectorFrom = ownFrom = i + 1;
		} else if (ch === 0x7d /* } */) {
			const block = open.pop();
			if (block !== undefined) {
				block.own.push(text.slice(ownFrom, i));
				const scope = scopeOf(block.selector);
				if (scope !== null) for (const [k, v] of declarations(block.own.join(';'))) vars[scope][k] = v;
			}
			selectorFrom = ownFrom = i + 1;
		} else if (ch === 0x3b /* ; */) {
			selectorFrom = i + 1;
		}
	}
	return vars;
}

/** A variable's value with var() resolved from `vars` (and its fallback), at most 10 levels deep; null if one can't be. */
export function resolveVar(value: string, vars: Readonly<Record<string, string>>, depth = 0): string | null {
	if (depth > 10) return null;
	let failed = false;
	// innermost var() first: var(--name) or var(--name, fallback without parentheses)
	const out = value.replace(/var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,([^()]*))?\)/g, (_m, name: string, fallback: string | undefined) => {
		const v = vars[name] ?? fallback?.trim();
		const r = v === undefined ? null : resolveVar(v, vars, depth + 1);
		if (r === null) failed = true;
		return r ?? '';
	});
	if (failed) return null;
	return /var\(/.test(out) ? resolveVar(out, vars, depth + 1) : out;
}

/** The theme variable each colour takes, first found wins. */
const COLOR_SOURCES: Record<ThemeColor, readonly string[]> = {
	background: ['--background-primary'],
	foreground: ['--text-normal'],
	muted: ['--text-muted'],
	accent: ['--text-accent', '--interactive-accent'],
	link: ['--text-accent', '--interactive-accent'],
	border: ['--background-modifier-border'],
	surface: ['--background-secondary'],
	primary: ['--interactive-accent'],
	primaryForeground: ['--text-on-accent'],
};

/** The theme variable each kind of text takes. */
const FONT_SOURCES: Record<ThemeFontType, readonly string[]> = {
	headings: ['--font-text-theme'],
	text: ['--font-text-theme'],
	code: ['--font-monospace-theme'],
	ui: ['--font-interface-theme'],
};

/** Generic families and system fonts that are one of the built-in stacks. */
const GENERIC: Record<string, Exclude<ThemeFont, 'default'>> = {
	'ui-sans-serif': 'system-sans',
	'system-ui': 'system-sans',
	'-apple-system': 'system-sans',
	'sans-serif': 'system-sans',
	'ui-serif': 'system-serif',
	serif: 'system-serif',
	'ui-rounded': 'rounded',
	'ui-monospace': 'mono',
	monospace: 'mono',
};

function unquote(s: string): string {
	return s.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
}

/**
 * The font a theme's font-family value can be on the website: a custom font of that name (its first
 * family), a built-in stack whose first font it is, or a generic family; else Default, as the reader
 * may not have the theme's font.
 */
export function matchFont(value: string, custom: readonly CustomFont[]): ThemeFontChoice {
	const first = unquote(value.split(',')[0] ?? '');
	if (first === '' || first.startsWith('??')) return 'default';
	const own = custom.find((f) => f.name.toLowerCase() === first.toLowerCase());
	if (own !== undefined) return customFontChoice(own.name);
	const stack = (Object.keys(THEME_FONT_STACKS) as Array<Exclude<ThemeFont, 'default'>>).find((k) => unquote(THEME_FONT_STACKS[k].split(',')[0]!).toLowerCase() === first.toLowerCase());
	return stack ?? GENERIC[first.toLowerCase()] ?? 'default';
}

/** A mode's value of a variable list: the first one set, resolved, that is a safe CSS colour; '' if none. */
function colorIn(vars: Record<string, string>, names: readonly string[]): string {
	for (const n of names) {
		const raw = vars[n];
		if (raw === undefined) continue;
		const v = resolveVar(raw, vars);
		if (v !== null && themeColor(v.replace(/\s+/g, ' ')) !== '') return themeColor(v.replace(/\s+/g, ' '));
	}
	return '';
}

/** A colour without the white space it does not need: none next to a comma or parenthesis, one space elsewhere. */
function compact(v: string): string {
	return v.replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim();
}

/**
 * The colour as a light-dark() pair; one value when both modes agree or one of them has none. A pair
 * over the 200 characters a colour may have is tried without its spare white space; when it still
 * does not fit, the light value stays and `tooLong` hears of it (the caller logs it).
 */
export function pair(light: string, dark: string, tooLong?: () => void): string {
	if (light === '' || dark === '' || light === dark) return light || dark;
	const both = `light-dark(${light}, ${dark})`;
	if (themeColor(both) !== '') return both;
	const small = `light-dark(${compact(light)},${compact(dark)})`;
	if (themeColor(small) !== '') return small;
	tooLong?.();
	return light;
}

/**
 * A theme's variables as the website's colours and fonts. `custom`: the site's custom fonts, a theme's
 * font may be one. `tooLong`: told of each colour whose light-dark() pair is too long (only its light value is kept).
 */
export function themePreset(vars: ThemeVariables, custom: readonly CustomFont[] = [], tooLong?: (color: ThemeColor) => void): ThemePresetValues {
	const light = { ...vars.base, ...vars.light };
	const dark = { ...vars.base, ...vars.dark };
	const colors = Object.fromEntries(
		THEME_COLORS.map((c) => [c, pair(colorIn(light, COLOR_SOURCES[c]), colorIn(dark, COLOR_SOURCES[c]), tooLong && (() => tooLong(c)))]),
	) as Record<ThemeColor, string>;
	const fonts = Object.fromEntries(
		THEME_FONT_TYPES.map((t) => {
			const raw = FONT_SOURCES[t].map((n) => light[n] ?? dark[n]).find((v) => v !== undefined);
			const v = raw === undefined ? null : resolveVar(raw, light);
			return [t, v === null ? 'default' : matchFont(v, custom)];
		}),
	) as Record<ThemeFontType, ThemeFontChoice>;
	return { colors, fonts };
}

/** The variables a preset reads, for reading the live values of the running app. */
export const THEME_VARIABLES: readonly string[] = [...new Set([...Object.values(COLOR_SOURCES).flat(), ...Object.values(FONT_SOURCES).flat()])];

/** The name of a theme's folder as the preset's key; `obsidian:` keys never clash with THEME_PRESETS. */
export const THEME_PRESET_PREFIX = 'obsidian:';
/** The key of the preset "Obsidian's current look". */
export const CURRENT_LOOK = 'obsidian-current';
