// npm run size (after npm run build): the performance budget of the plan, on the built files.
// - first page, JavaScript: the entry chunk and its static imports (what index.html loads), without the
//   markdown chunk and Shiki: at most 87 KB gzipped (3 KB below the plan's 90 KB, kept as headroom)
// - first page, CSS: the stylesheet index.html loads
// - the markdown chunk (src/markdown/markdown.ts and what only it imports; it loads beside the first
//   page, src/views/registry.ts): at most 60 KB gzipped
// - the boot script is inline in index.html; vite/boot-inline.ts holds its own budget
import { readFileSync } from 'node:fs';
import { firstPage } from './scripts/check-bundle.mjs';

const manifest = JSON.parse(readFileSync(new URL('./dist/.vite/manifest.json', import.meta.url), 'utf8'));
const files = firstPage(manifest);
const markdown = manifest['src/markdown/markdown.ts'];
if (!markdown) throw new Error('the build has no markdown chunk (src/markdown/markdown.ts)');
const css = [...new Set(Object.values(manifest).filter((e) => e.isEntry).flatMap((e) => e.css ?? []))];

export default [
	{ name: 'first page: JavaScript', path: files.map((f) => `dist/${f}`), limit: '87 KB', gzip: true },
	{ name: 'markdown chunk: JavaScript', path: [`dist/${markdown.file}`], limit: '60 KB', gzip: true },
	{ name: 'first page: CSS', path: css.map((f) => `dist/${f}`), limit: '19 KB', gzip: true },
];
