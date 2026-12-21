// @vitest-environment node
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { checkBundle, classTokens, cssEscape, cssHasClass, firstPage, importsOf } from './check-bundle.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));

describe('check-bundle, the parts', () => {
	it('reads every kind of import', () => {
		expect(importsOf(`import a from '@/a';\nexport { b } from "./b";\nimport './c.css';\nconst d = import('./d');`).sort()).toEqual(['./b', './c.css', './d', '@/a']);
	});
	it('takes class-like tokens from string literals and finds them as escaped selectors', () => {
		expect([...classTokens(`cn("data-[state=open]:bg-muted size-4", 'hover:text-signal plain')`)]).toEqual(['data-[state=open]:bg-muted', 'size-4', 'hover:text-signal']);
		expect(cssEscape('data-[state=open]:bg-muted')).toBe('data-\\[state\\=open\\]\\:bg-muted');
		const css = '.size-4{width:1rem}.hover\\:text-signal:hover{color:red}.size-40{width:10rem}';
		expect(cssHasClass(css, 'size-4')).toBe(true);
		expect(cssHasClass(css, 'hover:text-signal')).toBe(true);
		expect(cssHasClass(css, 'size-5')).toBe(false);
		expect(cssHasClass('.size-40{}', 'size-4')).toBe(false);
	});
	it('takes the entry and its static imports as the first page', () => {
		const manifest = {
			'index.html': { file: 'a.js', isEntry: true, imports: ['_b.js'], dynamicImports: ['src/x.ts'] },
			'_b.js': { file: 'b.js' },
			'src/x.ts': { file: 'x.js', isDynamicEntry: true },
		};
		expect(firstPage(manifest)).toEqual(['a.js', 'b.js']);
	});
});

describe('check-bundle, on a real build', () => {
	const dir = mkdtempSync(join(tmpdir(), 'check-bundle-'));
	afterAll(() => rmSync(dir, { recursive: true, force: true }));

	it('passes the app as it is, and fails once the gallery (and every component only it imports) reaches the build', async () => {
		for (const name of ['index.html', 'package.json', 'tsconfig.json', 'vite.config.ts', 'vite', 'src', 'public', 'scripts']) {
			cpSync(join(app, name), join(dir, name), { recursive: true, filter: (f) => !f.includes('/src/generated') });
		}
		symlinkSync(join(app, 'node_modules'), join(dir, 'node_modules'));
		// a production build, as `npm run build` makes it (the test runner sets NODE_ENV=test)
		const run = async () => {
			const before = process.env.NODE_ENV;
			process.env.NODE_ENV = 'production';
			try {
				await build({ root: dir, configFile: join(dir, 'vite.config.ts'), logLevel: 'silent', mode: 'production' });
			} finally {
				process.env.NODE_ENV = before;
			}
			return checkBundle(dir);
		};

		const clean = await run();
		expect(clean.problems).toEqual([]);

		// a static import of the gallery: what a forgotten import.meta.env.DEV guard would do
		const main = join(dir, 'src/main.tsx');
		writeFileSync(main, `${readFileSync(main, 'utf8')}\nimport Gallery from '@/gallery/gallery';\n(window as unknown as { g: unknown }).g = Gallery;\n`);
		const leaked = await run();
		expect(leaked.problems.some((p) => p.includes('the gallery (src/gallery/gallery.tsx) is built'))).toBe(true);
		expect(leaked.problems.some((p) => /src\/components\/ui\/card\.tsx is built, but nothing outside the gallery imports it/.test(p))).toBe(true);
		expect(leaked.problems.some((p) => p.startsWith('CSS: classes only src/components/ui/'))).toBe(true);
	}, 240_000);
});
