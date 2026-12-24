// @vitest-environment node
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { checkBundle, classTokens, cssEscape, cssHasClass, firstPage, hostsIn, importsOf, scanSource, wordsOf } from './check-bundle.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));

describe('check-bundle, the parts', () => {
	it('reads every kind of import', () => {
		expect(importsOf(`import a from '@/a';\nexport { b } from "./b";\nimport './c.css';\nconst d = import('./d');`).sort()).toEqual(['./b', './c.css', './d', '@/a']);
	});
	it('does not take imports in comments', () => {
		expect(importsOf(`// import x from '@/components/ui/card';\n/* await import('./y') */\nimport z from './z';`)).toEqual(['./z']);
	});
	it('counts one-word classes and compares whole tokens', () => {
		expect([...classTokens(`"flex table hover:x"`)]).toEqual(['flex', 'table', 'hover:x']);
		const words = wordsOf('cn("flex-col") // its contents.\n.page-width { }');
		expect(words.has('flex')).toBe(false);
		expect(words.has('flex-col')).toBe(true);
		expect(words.has('contents')).toBe(true);
		expect(words.has('page-width')).toBe(true);
	});
	it('finds third-party hosts and web storage writes in code, not in comments', () => {
		const code = `// see https://docs.example/x and localStorage.setItem('a', 'b')
const svg = 'http://www.w3.org/2000/svg';
const local = 'http://127.0.0.1:8123/';
fetch(\`https://cdn.example/\${name}.js\`);
window.localStorage?.setItem('k', 'v');`;
		const { strings, writesStorage } = scanSource(code, 'src/x.ts');
		expect(hostsIn(strings)).toEqual(['cdn.example']);
		expect(writesStorage).toBe(true);
		expect(scanSource(`// localStorage.setItem('a', 'b')\nconst s = sessionStorage.getItem('a');`, 'src/y.ts').writesStorage).toBe(false);
		expect(scanSource(`sessionStorage['setItem']('a', 'b');`, 'src/z.tsx').writesStorage).toBe(true);
		// indirect writes: through a helper, a variable or a destructured method
		expect(scanSource(`const store = () => window.localStorage;\nstore().setItem('a', 'b');`, 'src/w.ts').writesStorage).toBe(true);
		expect(scanSource(`const s = localStorage; s.setItem('a', 'b');`, 'src/v.ts').writesStorage).toBe(true);
		expect(scanSource(`const { setItem } = localStorage;`, 'src/u.ts').writesStorage).toBe(true);
	});
	it("allows the plugin's repository as that one address only, not github.com in general", () => {
		expect(hostsIn(['https://github.com/knifflig/osbase-cms'])).toEqual([]);
		expect(hostsIn(['https://github.com/knifflig/osbase-cms/archive/main.zip'])).toEqual(['github.com']);
		expect(hostsIn(['https://github.com/someone/else'])).toEqual(['github.com']);
		expect(hostsIn(['https://github.com'])).toEqual(['github.com']);
		expect(hostsIn(['https://github.com/knifflig/osbase-cms?x=1'])).toEqual(['github.com']);
	});
	it('takes class-like tokens from string literals and finds them as escaped selectors', () => {
		expect([...classTokens(`cn("data-[state=open]:bg-muted size-4", 'hover:text-signal plain')`)]).toEqual(['data-[state=open]:bg-muted', 'size-4', 'hover:text-signal', 'plain']);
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

		// a tracker and a stored value in an app module: what the privacy rule forbids
		const main = join(dir, 'src/main.tsx');
		const original = readFileSync(main, 'utf8');
		writeFileSync(main, `${original}\nvoid fetch('https://tracker.example/hit');\nlocalStorage.setItem('seen', '1');\n`);
		const tracked = await run();
		expect(tracked.problems.some((p) => p.includes('src/main.tsx names a third-party host (tracker.example)'))).toBe(true);
		expect(tracked.problems.some((p) => p.includes('src/main.tsx writes localStorage or sessionStorage'))).toBe(true);
		writeFileSync(main, original);

		// a static import of the gallery: what a forgotten import.meta.env.DEV guard would do; the gallery
		// lists every library module, so a component the app does not use (the source holds none) is built with it
		writeFileSync(join(dir, 'src/components/ui/probe.tsx'), `export function Probe() {\n\treturn <div className="rotate-[13deg] tracking-[0.37em]" />;\n}\n`);
		writeFileSync(main, `${readFileSync(main, 'utf8')}\nimport Gallery from '@/gallery/gallery';\n(window as unknown as { g: unknown }).g = Gallery;\n`);
		const leaked = await run();
		expect(leaked.problems.some((p) => p.includes('the gallery (src/gallery/gallery.tsx) is built'))).toBe(true);
		expect(leaked.problems.some((p) => /src\/components\/ui\/probe\.tsx is built, but nothing outside the gallery imports it/.test(p))).toBe(true);
		expect(leaked.problems.some((p) => p.startsWith('CSS: classes only src/components/ui/probe.tsx uses are built: rotate-[13deg]'))).toBe(true);
	}, 240_000);
});
