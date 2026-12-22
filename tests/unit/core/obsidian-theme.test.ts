/** Presets from Obsidian themes (src/core/settings/obsidian-theme.ts): reading a theme's CSS and mapping it to the website's theme. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchFont, pair, parseThemeCss, resolveVar, THEME_VARIABLES, themePreset } from '../../../src/core/settings/obsidian-theme';
import { normalizeTheme, themeColor } from '../../../src/core/settings/theme';
import { themeCss } from '../../../src/core/settings/theme-css';

const css = (name: string): string => readFileSync(new URL(`./themes/${name}`, import.meta.url), 'utf8');
const LORA = [{ name: 'Lora', source: 'url' as const, file: '', url: 'https://x.example/lora.woff2' }];

describe('parseThemeCss', () => {
	it('reads the page and each mode, skips variants, other selectors and comments; later rules win', () => {
		const v = parseThemeCss(css('minimal-like.css'));
		expect(v.base['--accent-h']).toBe('201');
		expect(v.light['--bg1']).toBe('white');
		expect(v.dark['--bg1']).toBe('hsl(var(--base-h), var(--base-s), var(--base-l))');
		// a rule for both modes counts for the page; !important is dropped; inside @media too
		expect(v.base['--background-primary']).toBe('var(--bg1)');
		expect(v.dark['--text-accent']).toBe('hsl(var(--accent-h), var(--accent-s), calc(var(--accent-l) + 10%))');
		// .theme-light.minimal-light-tonal, .is-mobile.theme-dark and h1 are other selectors
		expect(v.light['--bg1']).not.toBe('#f0f0f0');
		expect(v.dark['--background-primary']).toBeUndefined();
		expect(Object.values(v).some((x) => x['--text-normal'] === 'red')).toBe(false);
	});

	it('reads :root and body.theme-dark', () => {
		const v = parseThemeCss(css('plain.css'));
		expect(v.base['--text-accent']).toBe('#b58900');
		expect(v.dark['--background-primary']).toBe('#002b36');
		expect(v.light).toEqual({});
	});

	it('keeps the variables of a block that has nested blocks, and reads the nested ones', () => {
		const v = parseThemeCss('body { --a: 1; .x { --b: 2 } --c: 3; } .theme-dark { --d: 4; @media (min-width: 1px) { body.theme-light { --e: 5 } } --f: 6 }');
		expect(v).toEqual({ base: { '--a': '1', '--c': '3' }, light: { '--e': '5' }, dark: { '--d': '4', '--f': '6' } });
		// a stray } and an unclosed block or comment change nothing before them
		expect(parseThemeCss('} body{--a:1} body{--b:2 /* x')).toEqual({ base: { '--a': '1' }, light: {}, dark: {} });
	});

	it('is linear: a long text without braces, or with many unclosed comments, takes no time', () => {
		for (const text of ['a'.repeat(2_000_000), ';'.repeat(1_000_000), '/*'.repeat(500_000), `body{${'--x:1;'.repeat(200_000)}}`]) {
			const start = performance.now();
			parseThemeCss(text);
			expect(performance.now() - start).toBeLessThan(500);
		}
	});

	it('takes html, :root and body, alone or with a mode, and .theme-dark body', () => {
		const v = parseThemeCss('html{--a:1} :root.theme-dark{--b:2} .theme-light body{--c:3} body .x{--d:4} {--e:5}');
		expect(v).toEqual({ base: { '--a': '1' }, light: { '--c': '3' }, dark: { '--b': '2' } });
	});
});

describe('resolveVar', () => {
	it('replaces var() from the variables, its fallback, nested ones; null when one is missing or loops', () => {
		expect(resolveVar('var(--a)', { '--a': 'var(--b)', '--b': '#fff' })).toBe('#fff');
		expect(resolveVar('hsl(var(--h), 10%, var(--l, 20%))', { '--h': '200' })).toBe('hsl(200, 10%, 20%)');
		expect(resolveVar('var(--missing)', {})).toBeNull();
		expect(resolveVar('var(--a)', { '--a': 'var(--a)' })).toBeNull();
		expect(resolveVar('var(--a, var(--b))', { '--b': '1' })).toBe('1');
	});
});

describe('matchFont', () => {
	it('a custom font by its first family, a built-in stack by its first font, a generic family; else Default', () => {
		expect(matchFont('"lora", Georgia, serif', LORA)).toBe('custom:Lora');
		expect(matchFont('ui-serif, Georgia', [])).toBe('system-serif');
		expect(matchFont('Rockwell', [])).toBe('slab');
		expect(matchFont("'Seravek'", [])).toBe('humanist');
		expect(matchFont('-apple-system, BlinkMacSystemFont', [])).toBe('system-sans');
		expect(matchFont('monospace', [])).toBe('mono');
		expect(matchFont('"Inter", sans-serif', [])).toBe('default');
		expect(matchFont('', [])).toBe('default');
		expect(matchFont('??', [])).toBe('default');
	});
});

describe('themePreset', () => {
	it('a Minimal-like theme: light-dark() pairs of every colour, its serif a custom font, the rest Default', () => {
		const p = themePreset(parseThemeCss(css('minimal-like.css')), LORA);
		expect(p.colors).toEqual({
			background: 'light-dark(white, hsl(0, 0%, 15%))',
			foreground: 'light-dark(hsl(0, 0%, calc(96% - 90%)), hsl(0, 0%, calc(15% + 67%)))',
			muted: 'light-dark(hsl(0, 0%, 50%), hsl(0, 0%, 60%))',
			accent: 'light-dark(hsl(201, 17%, 50%), hsl(201, 17%, calc(50% + 10%)))',
			link: 'light-dark(hsl(201, 17%, 50%), hsl(201, 17%, calc(50% + 10%)))',
			border: 'light-dark(hsl(0, 0%, calc(96% - 6%)), hsl(0, 0%, calc(15% + 6%)))',
			surface: 'light-dark(hsl(0, 0%, 96%), hsl(0, 0%, calc(15% - 2%)))',
			// the same in both modes: one value
			primary: 'hsl(201, 17%, 50%)',
			primaryForeground: 'white',
		});
		expect(p.fonts).toEqual({ headings: 'custom:Lora', text: 'custom:Lora', code: 'default', ui: 'system-sans' });
		// every value is a colour the settings keep, so the website gets them as they are
		const theme = normalizeTheme({ colors: p.colors, fonts: p.fonts, customFonts: { enabled: true, fonts: LORA } });
		expect(theme.colors).toEqual(p.colors);
		expect(themeCss(theme)).toContain('--ground:light-dark(white, hsl(0, 0%, 15%))');
	});

	it('a plain theme: one value where a mode has none, a missing variable leaves the colour empty, its fonts by stack', () => {
		const p = themePreset(parseThemeCss(css('plain.css')));
		expect(p.colors).toMatchObject({ background: 'light-dark(#fdf6e3, #002b36)', foreground: 'light-dark(#586e75, #93a1a1)', accent: '#b58900', link: '#b58900', border: '', surface: '', primary: '' });
		expect(p.fonts).toEqual({ headings: 'system-serif', text: 'system-serif', code: 'default', ui: 'default' });
	});

	it('pairs two values, keeps one when they agree or one is missing, and never writes an unsafe pair', () => {
		expect(pair('#fff', '#000')).toBe('light-dark(#fff, #000)');
		expect(pair('#fff', '#fff')).toBe('#fff');
		expect(pair('', '#000')).toBe('#000');
		expect(pair('#fff', '')).toBe('#fff');
		const long = `rgb(${'1 '.repeat(60)})`;
		expect(themeColor(`light-dark(${long}, ${long}0)`)).toBe('');
		expect(pair(long, `${long}0`)).toBe(long);
	});

	it('a pair too long with its spare white space fits without it; one that still does not is reported', () => {
		const light = `color-mix(in srgb, ${'hsl(1, 2%, 3%), '.repeat(5)}white)`;
		const dark = `color-mix(in srgb, ${'hsl(4, 5%, 6%), '.repeat(5)}black)`;
		expect(`light-dark(${light}, ${dark})`.length).toBeGreaterThan(200);
		const told: string[] = [];
		expect(pair(light, dark, () => told.push('x'))).toBe(`light-dark(${light.replace(/, /g, ',')},${dark.replace(/, /g, ',')})`);
		expect(told).toEqual([]);
		const long = `rgb(${'1 '.repeat(60)})`;
		expect(pair(long, `${long}0`, () => told.push('long'))).toBe(long);
		expect(told).toEqual(['long']);
		// themePreset names the colour
		const colors: string[] = [];
		themePreset({ base: {}, light: { '--background-primary': long }, dark: { '--background-primary': `${long}0` } }, [], (c) => colors.push(c));
		expect(colors).toEqual(['background']);
	});

	it('reads only the variables it maps', () => {
		expect(THEME_VARIABLES).toEqual(expect.arrayContaining(['--background-primary', '--text-on-accent', '--font-monospace-theme']));
	});
});
