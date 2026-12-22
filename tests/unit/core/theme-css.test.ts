/**
 * The theme as CSS (src/core/settings/theme-css.ts), the twin of cms.theme_css: the cases of
 * supabase/fixtures/theme-css-cases.json, which supabase/tests/100_website.sql runs against the database.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeTheme } from '../../../src/core/settings/theme';
import { cleanCss, cssUrlOk, themeCss } from '../../../src/core/settings/theme-css';
import { hostCss } from '../../../src/core/website/shadow-css';

const CASES = JSON.parse(readFileSync(new URL('../../../supabase/fixtures/theme-css-cases.json', import.meta.url), 'utf8')) as { why: string; in: unknown; out: string }[];

describe('themeCss', () => {
	it.each(CASES.map((c) => [c.why, c] as const))('%s', (_why, c) => {
		expect(themeCss(normalizeTheme(c.in))).toBe(c.out);
	});

	it('has a case for every preset and density', () => {
		const ins = CASES.map((c) => c.in as { preset?: string; density?: string } | null);
		for (const p of ['mono', 'forest', 'ocean', 'plum']) expect(ins.some((i) => i?.preset === p)).toBe(true);
		for (const d of ['compact', 'spacious']) expect(ins.some((i) => i?.density === d)).toBe(true);
	});
});

describe('cleanCss', () => {
	it('keeps data: and relative addresses, drops other hosts', () => {
		expect(cssUrlOk('data:image/png;base64,AA')).toBe(true);
		expect(cssUrlOk('/a.png')).toBe(true);
		expect(cssUrlOk('//x.example')).toBe(false);
		expect(cssUrlOk('/\\x.example')).toBe(false);
		expect(cssUrlOk('ht tps://x')).toBe(false);
	});

	it('gives up (no CSS) when removals keep changing it', () => {
		const nested = `${'@imp'.repeat(25)}@import;${'ort;'.repeat(25)}`;
		expect(cleanCss(`${'@imp'.repeat(5)}@import;${'ort;'.repeat(5)}a{}`)).toBe('a{}');
		expect(cleanCss(nested)).toBe('');
	});
});

describe('hostCss: CSS for a shadow root', () => {
	it(':root becomes :host, with its conditions inside', () => {
		expect(hostCss(':root{--a:1}')).toBe(':host{--a:1}');
		expect(hostCss(':root,:host{--a:1}')).toBe(':host,:host{--a:1}');
		expect(hostCss(':root[data-theme=dark]{color-scheme:dark}')).toBe(':host([data-theme=dark]){color-scheme:dark}');
		expect(hostCss(':where(:root:not([data-theme=light]) *){x:y}')).toBe(':where(:host(:not([data-theme=light])) *){x:y}');
		expect(hostCss(':root:not(:is(.a)) .b{x:y}')).toBe(':host(:not(:is(.a))) .b{x:y}');
	});

	it('leaves everything else', () => {
		expect(hostCss('h1 { color: red } .root{x:y} :rooted{}')).toBe('h1 { color: red } .root{x:y} :rooted{}');
	});
});
