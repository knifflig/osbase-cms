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

	it('matches :root in any case', () => {
		expect(hostCss(':ROOT{--a:1} :Root[data-theme=dark]{--b:2}')).toBe(':host{--a:1} :host([data-theme=dark]){--b:2}');
	});

	it('keeps class, id and pseudo-class conditions on the host; a pseudo-element stays after it', () => {
		expect(hostCss(':root.x{--a:1}')).toBe(':host(.x){--a:1}');
		expect(hostCss(':root:hover{--a:1}')).toBe(':host(:hover){--a:1}');
		expect(hostCss(':root.x:not(.y)#z:focus-within h2{x:y}')).toBe(':host(.x:not(.y)#z:focus-within) h2{x:y}');
		expect(hostCss(':root::before{x:y} :root.x::after{x:y}')).toBe(':host::before{x:y} :host(.x)::after{x:y}');
	});

	it('never touches :root inside a string or a comment', () => {
		const css = `h2::before { content: ":root" } h2::after { content: ':root.x' } /* :root{} */ a[title=":root"]{x:y}`;
		expect(hostCss(css)).toBe(css);
		expect(hostCss(`:root[data-x=":root"]{x:y}`)).toBe(`:host([data-x=":root"]){x:y}`);
	});

	it('in the theme: a leading html becomes the host and body the page\'s surface', () => {
		const theme = (css: string) => hostCss(css, { theme: true });
		expect(theme('html{--a:1}')).toBe(':host{--a:1}');
		expect(theme('html[data-theme=dark] h2{x:y}')).toBe(':host([data-theme=dark]) h2{x:y}');
		expect(theme('body{background:red}')).toBe('.osbase-cms-status-scope{background:red}');
		expect(theme('body.x p, h1 {x:y}')).toBe('.osbase-cms-status-scope.x p, h1 {x:y}');
		expect(theme('html body h2{x:y} html > body{x:y}')).toBe(':host .osbase-cms-status-scope h2{x:y} :host > .osbase-cms-status-scope{x:y}');
		expect(theme('@media (width < 40rem) { BODY { x: y } }')).toBe('@media (width < 40rem) { .osbase-cms-status-scope { x: y } }');
		// not inside a selector, a value, a string, or another word
		const untouched = 'a body{x:y} .html{x:y} htmlx{x:y} a{font-family: Foo, body; grid-area: html} b::before{content:"body"}';
		expect(theme(untouched)).toBe(untouched);
		// the website's own sheet: html and body as they are
		expect(hostCss('html{x:y} body{x:y}')).toBe('html{x:y} body{x:y}');
	});
});
