// npm run size (after npm run build): the performance budget of the plan, on the built files.
// - first page, JavaScript: the entry chunk and its static imports (what index.html loads), without the
//   markdown chunk and Shiki: at most 90 KB gzipped
// - first page, CSS: the stylesheet index.html loads
// - the boot script is inline in index.html; vite/boot-inline.ts holds its own budget
import { readFileSync } from 'node:fs';
import { firstPage } from './scripts/check-bundle.mjs';

const manifest = JSON.parse(readFileSync(new URL('./dist/.vite/manifest.json', import.meta.url), 'utf8'));
const files = firstPage(manifest);
const css = [...new Set(Object.values(manifest).filter((e) => e.isEntry).flatMap((e) => e.css ?? []))];

export default [
	{ name: 'first page: JavaScript', path: files.map((f) => `dist/${f}`), limit: '90 KB', gzip: true },
	{ name: 'first page: CSS', path: css.map((f) => `dist/${f}`), limit: '20 KB', gzip: true },
];
