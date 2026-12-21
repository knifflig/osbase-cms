// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BOOT_BUDGET, compileBoot } from './boot-inline';
import { compileTree } from './precompile-messages';
import { productionModules, sourcesCss } from './tailwind-sources';

describe('the boot script', () => {
	it('compiles to one classic script within its budget', async () => {
		const code = await compileBoot();
		expect(code).not.toMatch(/\bimport\b|\bexport\b/);
		expect(code).toContain('window.__cms=');
		expect(code.length).toBeLessThanOrEqual(BOOT_BUDGET.minified);
	});
});

describe('precompiled messages', () => {
	it('compiles every ICU message and keeps plain ones as text', () => {
		expect(compileTree({ a: 'Hello', b: { c: '{n, plural, one {# item} other {# items}}' } })).toEqual({ a: 'Hello', b: { c: [['n', 2, { one: [0, ' item'], other: [0, ' items'] }]] } });
	});
});

describe('Tailwind sources', () => {
	it('lists the modules of the production graph only: the gallery and unused components are not in it', async () => {
		const modules = await productionModules();
		const rel = modules.map((m) => m.slice(m.indexOf('/src/') + 1));
		expect(rel).toContain('src/main.tsx');
		expect(rel).toContain('src/components/ui/button-variants.ts');
		expect(rel.some((m) => m.startsWith('src/gallery/'))).toBe(false);
		expect(rel).not.toContain('src/components/ui/card.tsx');
		expect(sourcesCss(modules.slice(0, 1))).toMatch(/^\/\* generated[^\n]*\n@source "\.\.\/\.\.\/index\.html";\n@source "\.\.\/[^"]+";\n$/);
	}, 60_000);
});
