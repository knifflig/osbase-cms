// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { buttonVariants } from '../src/components/ui/button-variants';
import postcss from 'postcss';
import { componentsCss, shadowCss, STATUS_COMPONENTS, unconditionalProperties, utilities, withoutColorMixFallbacks, withoutOverridden } from './status-css';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

describe("the plugin's status pages' stylesheet", () => {
	it("gives each status class the classes of the app's component (markers such as group/button left out)", () => {
		const css = componentsCss();
		const cta = STATUS_COMPONENTS.find((c) => c.selector === '.osbase-cms-status-button.is-cta');
		expect(cta?.classes).toBe(buttonVariants({ variant: 'default', size: 'lg' }));
		expect(css).toContain('.osbase-cms-status-button.is-cta {\n  @apply inline-flex shrink-0 items-center');
		expect(css).toContain('bg-primary text-primary-foreground');
		expect(css).not.toMatch(/@apply[^;]*\bgroup\//);
	});

	it('leaves out the has-* variants and the important modifier, which match or override nothing on the pages', () => {
		expect(utilities('group/button inline-flex has-data-[icon=inline-end]:pe-2 sm:has-[>svg]:px-2 [&>svg]:size-3! px-2')).toBe('inline-flex [&>svg]:size-3 px-2');
		// the components have both today: the test covers them
		expect(STATUS_COMPONENTS.some((c) => /(^|\s|:)has-/.test(c.classes))).toBe(true);
		expect(STATUS_COMPONENTS.some((c) => /!(\s|$)/.test(c.classes))).toBe(true);
		expect(componentsCss()).not.toMatch(/(^|[\s:])has-|!(\s|;)/m);
	});

	it('leaves out the declarations a later one of the same property and importance overrides, in nested rules too', () => {
		expect(withoutOverridden('.a{content:x;color:red;content:x;&:after{line-height:1;--l:2;line-height:var(--l)}}')).toBe('.a{color:red;content:x;&:after{--l:2;line-height:var(--l)}}');
		expect(withoutOverridden('.a{color:red!important;color:blue}@media (x){.b{margin:0;margin:1px}}')).toBe('.a{color:red!important;color:blue}@media (x){.b{margin:1px}}');
	});

	it("applies Tailwind's property fallback without its condition (a shadow root ignores @property)", () => {
		const css = '@layer properties{@supports (((-webkit-hyphens:none)) and (not (margin-trim:inline))){*,:before{--tw-x:0}}}.a{b:c}';
		expect(unconditionalProperties(css)).toBe('@layer properties{*,:before{--tw-x:0}}.a{b:c}');
		expect(unconditionalProperties('.a{b:c}')).toBe('.a{b:c}');
	});

	it('finds the properties layer, not the statement that only names it', () => {
		const css = '@layer properties;@layer theme{.t{a:b}}@supports (color: color-mix(in lab, red, red)){.x{c:d}}@layer properties{@supports (x:y){*{--tw-x:0}}}';
		expect(unconditionalProperties(css)).toBe('@layer properties;@layer theme{.t{a:b}}@supports (color: color-mix(in lab, red, red)){.x{c:d}}@layer properties{*{--tw-x:0}}');
	});

	it('drops the fallbacks for browsers without color-mix(): the condition goes, and the declaration it replaces', () => {
		const css = '.a {\n  color: currentcolor;\n  @supports (color: color-mix(in lab, red, red)) {\n    color: color-mix(in oklab, currentcolor 10%, transparent);\n  }\n  padding: 0;\n}';
		expect(withoutColorMixFallbacks(css)).toBe('.a {\n  \n    color: color-mix(in oklab, currentcolor 10%, transparent);\n  \n  padding: 0;\n}');
		// a block of rules keeps its rules; other @supports stay
		expect(withoutColorMixFallbacks('.b{color:red}@supports (color: color-mix(in lab, red, red)){.b{color:blue}}@supports (x:y){.c{d:e}}')).toBe(
			'.b{color:red}.b{color:blue}@supports (x:y){.c{d:e}}',
		);
	});

	it('leaves out what a shadow root ignores and the tokens nothing reads', () => {
		const css = [
			':root{--a:red;--b:var(--a);--unused:var(--a);--chain:1px;--only-chain:var(--chain);--self:var(--self)}',
			'html{font-size:var(--step)}body{margin:var(--step)}:root{--step:1rem}',
			'@property --tw-x{syntax:"*";inherits:false}',
			'.x{color:var(--b)}h2{margin:0}',
		].join('');
		const out = shadowCss(css);
		expect(out).toContain('--a:red');
		expect(out).toContain('--b:var(--a)');
		expect(out).toContain('.x{color:var(--b)}');
		expect(out).toContain('h2{margin:0}');
		for (const gone of ['--unused', '--chain', '--only-chain', '--self', '--step', 'html', 'body', '@property']) expect(out).not.toContain(gone);
	});

	it('is built as committed in dist-status/status.css (run npm run build and commit it)', async () => {
		const out = await build({
			configFile: fileURLToPath(new URL('../vite.status.config.ts', import.meta.url)),
			root: ROOT,
			logLevel: 'silent',
			build: { write: false },
		});
		const results = Array.isArray(out) ? out : [out];
		const files = results.flatMap((r) => ('output' in r ? r.output : []));
		expect(files.map((f) => f.fileName)).toEqual(['status.css']);
		const css = String((files[0] as { source: string | Uint8Array }).source);
		expect(css).not.toContain('@font-face');
		expect(css).toMatch(/@layer properties\{\*,:before,:after,::backdrop\{--tw-/);
		expect(css).toContain('.osbase-cms-status-step');
		// small: no preflight for elements the pages don't have, no fallbacks, no unread tokens
		for (const gone of [
			'@supports',
			'@property',
			'border-collapse',
			'resize:vertical',
			'::-webkit-datetime-edit',
			'::placeholder',
			'--chart-1',
			'--step-5',
			'--shadow-float',
			'scroll-padding-top',
		])
			expect(css.includes(gone), gone).toBe(false);
		expect(css).toContain('--signal:');
		// nothing the scanner's CSS lint warns about (scripts/scan-like-obsidian.mjs): no :has, no partly
		// supported feature (clip-path, text-decoration-*, columns), no declaration a later one overrides,
		// and !important only in the reader's reduced motion (src/reduced-motion.css, a documented exception)
		for (const gone of [':has(', 'clip-path', 'text-decoration', 'column-gap', 'columns:']) expect(css.includes(gone), gone).toBe(false);
		expect(withoutOverridden(css)).toBe(css);
		expect(css).toContain('.osbase-cms-status-foot.is-bare{');
		const important: string[] = [];
		postcss.parse(css).walkDecls((d) => {
			if (d.important) important.push(`${(d.parent?.parent as postcss.AtRule | undefined)?.params ?? ''} ${d.prop}`);
		});
		expect(important.sort()).toEqual(['animation-duration', 'animation-iteration-count', 'scroll-behavior', 'transition-duration'].map((p) => `(prefers-reduced-motion:reduce) ${p}`));
		expect(readFileSync(new URL('../dist-status/status.css', import.meta.url), 'utf8')).toBe(css);
	}, 60_000);
});
