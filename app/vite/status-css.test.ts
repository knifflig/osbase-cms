// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { buttonVariants } from '../src/components/ui/button-variants';
import { componentsCss, STATUS_COMPONENTS, unconditionalProperties } from './status-css';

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

	it("applies Tailwind's property fallback without its condition (a shadow root ignores @property)", () => {
		const css = '@layer properties{@supports (((-webkit-hyphens:none)) and (not (margin-trim:inline))){*,:before{--tw-x:0}}}.a{b:c}';
		expect(unconditionalProperties(css)).toBe('@layer properties{*,:before{--tw-x:0}}.a{b:c}');
		expect(unconditionalProperties('.a{b:c}')).toBe('.a{b:c}');
	});

	it('is built as committed in dist-status/status.css (run npm run build and commit it)', async () => {
		const out = await build({ configFile: fileURLToPath(new URL('../vite.status.config.ts', import.meta.url)), root: ROOT, logLevel: 'silent', build: { write: false } });
		const results = Array.isArray(out) ? out : [out];
		const files = results.flatMap((r) => ('output' in r ? r.output : []));
		expect(files.map((f) => f.fileName)).toEqual(['status.css']);
		const css = String((files[0] as { source: string | Uint8Array }).source);
		expect(css).not.toContain('@font-face');
		expect(css).toMatch(/@layer properties\{\*,:before,:after,::backdrop\{--tw-/);
		expect(css).toContain('.osbase-cms-status-step');
		expect(readFileSync(new URL('../dist-status/status.css', import.meta.url), 'utf8')).toBe(css);
	}, 60_000);
});
