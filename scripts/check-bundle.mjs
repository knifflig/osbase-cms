#!/usr/bin/env node
// npm run check:bundle (after npm run build): only components the app uses reach the build, and the
// build keeps the privacy rule.
//
// The component library (src/components/ui, src/components/reui, src/hooks: what npm run ui:sync puts in
// the source) holds only what the app and the plugin's status pages use; the gallery (/_ui) shows it. A
// module the gallery lists but the app does not import must still stay out of the build. This check fails when
// - JavaScript: a library module that nothing outside the gallery imports is in a built chunk (read from
//   Vite's manifest, dist/.vite/manifest.json, and each chunk's source map, which lists its modules);
// - CSS: a class that only such unused modules use is in the built CSS (vite/tailwind-sources.ts limits
//   Tailwind to the production module graph; this proves it); classes are compared as whole tokens;
// - supabase-js is in the first page's JavaScript (the entry and its static imports): it must load later;
// - privacy: an app module that is built names a third-party http(s) host (ALLOWED_HOSTS aside), or any
//   built module writes localStorage or sessionStorage (STORAGE_WRITERS aside: the reader's session).
// "Used" is worked out from the source itself: every import (static or dynamic) from the app's own
// files outside the gallery, followed through the library. Sources are read with TypeScript's own
// parser (ts.preProcessFile, ts.createSourceFile), so imports, URLs or calls in comments do not count.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const LIBRARY = ['src/components/ui/', 'src/components/reui/', 'src/hooks/'];
const GALLERY = 'src/gallery/';
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'];

/**
 * Hosts an app module may name: identifiers, not requests: XML namespaces (SVG) and the JSON-LD
 * vocabulary (`"@context": "https://schema.org"`, src/seo/json-ld.ts).
 */
export const ALLOWED_HOSTS = ['www.w3.org', 'schema.org'];
/**
 * Whole addresses an app module may name, exactly as written: the plugin's repository, the target of the
 * footer's "Star on GitHub" link (src/app/shell/site-footer.tsx), which the browser opens only on a
 * click: the app never fetches it. Any other address on github.com counts as a third-party host.
 */
export const ALLOWED_URLS = ['https://github.com/knifflig/osbase-cms'];
/**
 * The only built modules that may write web storage: supabase-js keeps a signed-in reader's session
 * (src/cms/client.ts, storageKey). The auth package adds its own module here when it needs one.
 */
export const STORAGE_WRITERS = [
	'node_modules/@supabase/auth-js/',
	// supabase-js's storage (auth.storage): it passes auth-js's writes on, and refuses them until the
	// reader starts to sign in or already has a session (the privacy rule; src/auth/storage.test.ts)
	'src/auth/storage.ts',
	// Realtime's transport notes a long-poll fallback in the sessionStorage realtime-js hands it;
	// src/auth/supabase.ts hands it one in memory (memoryStorage), so it never reaches the browser's
	'node_modules/@supabase/phoenix/',
	// that memory storage itself: a Map, no web storage
	'src/auth/supabase.ts',
];

const isLibrary = (file) => LIBRARY.some((dir) => file.startsWith(dir));
const isTest = (file) => /\.test\.[jt]sx?$/.test(file);

function walk(dir, root) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path, root) : [relative(root, path).split('\\').join('/')];
	});
}

/** The import specifiers of a source text (static, dynamic, re-exports, side-effect imports); not comments. */
export function importsOf(text) {
	const { importedFiles } = ts.preProcessFile(text, true, true);
	return [...new Set(importedFiles.map((f) => f.fileName))];
}

/** What the privacy check needs from a source: its string literals and whether it writes web storage. */
export function scanSource(text, fileName = 'module.tsx') {
	const strings = [];
	let writesStorage = false;
	const kind = /\.tsx$/.test(fileName) ? ts.ScriptKind.TSX : /\.jsx?$|\.mjs$|\.cjs$/.test(fileName) ? ts.ScriptKind.JSX : ts.ScriptKind.TS;
	const visit = (node) => {
		if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) strings.push(node.text);
		// any use of setItem, on any receiver (the whole module counts): localStorage.setItem(...),
		// store().setItem(...), storage?.['setItem'](...), const { setItem } = localStorage
		const name = ts.isPropertyAccessExpression(node)
			? node.name.text
			: ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)
				? node.argumentExpression.text
				: ts.isBindingElement(node)
					? (node.propertyName ?? node.name).getText(source)
					: '';
		if (name === 'setItem') writesStorage = true;
		ts.forEachChild(node, visit);
	};
	const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
	visit(source);
	return { strings, writesStorage };
}

/** The third-party hosts in a list of strings (http and https URLs; this device, ALLOWED_HOSTS and ALLOWED_URLS aside). */
export function hostsIn(strings) {
	const hosts = new Set();
	for (const text of strings) {
		for (const match of text.matchAll(/\bhttps?:\/\/([^/\s'"`:?#\\]+)[^\s'"`\\<>]*/gi)) {
			if (ALLOWED_URLS.includes(match[0])) continue;
			const host = match[1].toLowerCase();
			if (!ALLOWED_HOSTS.includes(host) && !/^(localhost|127\.0\.0\.1)$/.test(host) && !host.includes('${')) hosts.add(host);
		}
	}
	return [...hosts];
}

/** The app files (relative to root) that import `spec` from `from` resolves to, or null (a package). */
function resolveImport(root, from, spec) {
	let base;
	if (spec.startsWith('@/')) base = join(root, 'src', spec.slice(2));
	else if (spec.startsWith('.')) base = resolve(root, dirname(from), spec);
	else return null;
	for (const ext of EXTENSIONS) {
		const file = base + ext;
		if (existsSync(file) && statSync(file).isFile()) return relative(root, file).split('\\').join('/');
	}
	return null;
}

/** The library modules the app uses: reachable from its own files, not counting the gallery. */
export function usedLibrary(root) {
	const files = walk(join(root, 'src'), root).filter((f) => /\.[jt]sx?$/.test(f) && !isTest(f));
	const queue = files.filter((f) => !isLibrary(f) && !f.startsWith(GALLERY));
	const seen = new Set(queue);
	while (queue.length) {
		const file = queue.pop();
		for (const spec of importsOf(readFileSync(join(root, file), 'utf8'))) {
			const target = resolveImport(root, file, spec);
			if (!target || seen.has(target) || target.startsWith(GALLERY)) continue;
			seen.add(target);
			queue.push(target);
		}
	}
	return { all: files, used: new Set([...seen].filter(isLibrary)), appFiles: [...seen].filter((f) => !isLibrary(f)) };
}

/** The app modules in each built chunk, from the manifest and the chunks' source maps. */
export function builtModules(root, outDir = 'dist') {
	const dist = join(root, outDir);
	const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
	const chunks = new Map();
	for (const [key, entry] of Object.entries(manifest)) {
		if (!entry.file.endsWith('.js')) continue;
		const mapFile = join(dist, `${entry.file}.map`);
		// without its source map a chunk's modules are unknown: reported, so the check fails closed
		const map = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) : null;
		const sources = map ? map.sources.map((s) => relative(root, resolve(dirname(mapFile), s)).split('\\').join('/')) : null;
		const contents = map ? (map.sourcesContent ?? []) : [];
		chunks.set(entry.file, { key, isEntry: !!entry.isEntry, imports: entry.imports ?? [], sources, contents });
	}
	return { manifest, chunks };
}

/** The chunks of the first page: the entry and its static imports (Vite's manifest keys). */
export function firstPage(manifest) {
	const keys = new Set();
	const visit = (key) => {
		if (keys.has(key) || !manifest[key]) return;
		keys.add(key);
		for (const k of manifest[key].imports ?? []) visit(k);
	};
	for (const [key, entry] of Object.entries(manifest)) if (entry.isEntry) visit(key);
	return [...keys].map((k) => manifest[k].file);
}

/** Class-like tokens in a source's string literals (what Tailwind would take as candidates), one word or more. */
export function classTokens(text) {
	const tokens = new Set();
	for (const match of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
		for (const token of match[2].split(/\s+/)) {
			if (/^[!-]?[a-z][\w:/.[\]()%#,=&>*~+'"@-]*$/.test(token)) tokens.add(token);
		}
	}
	return tokens;
}

/**
 * Every word of a text, for whole-token comparison: split at whitespace, quotes and brackets, and each
 * also without a leading `.` (a CSS selector) or trailing sentence punctuation ("its contents.").
 */
export function wordsOf(text) {
	const words = new Set();
	for (const word of text.split(/[\s"'`{};,()<>]+/)) {
		words.add(word);
		words.add(word.replace(/^\./, ''));
		words.add(word.replace(/[.:!?]+$/, ''));
	}
	return words;
}

/** A class as it appears in a CSS selector (Tailwind escapes every character but [A-Za-z0-9_-]). */
export function cssEscape(token) {
	return token.replace(/[^A-Za-z0-9_-]/g, (c) => `\\${c}`).replace(/^(\d)/, '\\3$1 ');
}

/** Whether the CSS has a rule for the class. */
export function cssHasClass(css, token) {
	const escaped = `.${cssEscape(token)}`;
	let at = css.indexOf(escaped);
	while (at !== -1) {
		const next = css[at + escaped.length];
		if (next === undefined || !/[A-Za-z0-9_\\-]/.test(next)) return true;
		at = css.indexOf(escaped, at + 1);
	}
	return false;
}

/**
 * The files Tailwind read for the last production build: the @source list vite/tailwind-sources.ts wrote
 * from the build's module graph (messages included); `fallback` when it holds the dev server's catch-all.
 */
export function tailwindInput(root, fallback) {
	const file = join(root, 'src/generated/sources.css');
	const listed = existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/@source "([^"]+)"/g)].map((m) => relative(root, resolve(root, 'src/generated', m[1])).split('\\').join('/')) : [];
	return listed.length && listed.every((f) => /\.\w+$/.test(f)) ? listed : fallback;
}

export function checkBundle(root, outDir = 'dist') {
	const problems = [];
	const { all, used, appFiles } = usedLibrary(root);
	const { manifest, chunks } = builtModules(root, outDir);

	// JavaScript: a library module nothing outside the gallery imports must not be built
	for (const [file, chunk] of chunks) {
		if (!chunk.sources) {
			problems.push(`${file}: no source map, so its modules cannot be checked (the build needs sourcemap: true)`);
			continue;
		}
		for (const source of chunk.sources) {
			if (isLibrary(source) && !used.has(source)) problems.push(`${file}: ${source} is built, but nothing outside the gallery imports it`);
			if (source.startsWith(GALLERY)) problems.push(`${file}: the gallery (${source}) is built: it must stay behind import.meta.env.DEV`);
		}
	}
	// supabase-js after the first page
	for (const file of firstPage(manifest)) {
		if (chunks.get(file)?.sources?.some((s) => s.includes('node_modules/@supabase/'))) problems.push(`${file}: supabase-js is in the first page's JavaScript`);
	}

	// privacy: no third-party host named by an app module, no web storage written outside STORAGE_WRITERS
	for (const [file, chunk] of chunks) {
		(chunk.sources ?? []).forEach((source, i) => {
			const text = chunk.contents[i];
			if (typeof text !== 'string') return;
			const { strings, writesStorage } = scanSource(text, source);
			if (source.startsWith('src/')) {
				const hosts = hostsIn(strings);
				if (hosts.length) problems.push(`${file}: ${source} names a third-party host (${hosts.join(', ')}): the privacy rule allows none`);
			}
			if (writesStorage && !STORAGE_WRITERS.some((dir) => source.includes(dir))) problems.push(`${file}: ${source} writes localStorage or sessionStorage: only STORAGE_WRITERS may (scripts/check-bundle.mjs)`);
		});
	}

	// CSS: no class that only unused library modules use
	// the files Tailwind scanned, less the gallery and the unused library modules (a gallery that leaked
	// into the build puts them in its list), each read on its own: a quote left open in one file (an
	// apostrophe in a comment) must not change how the next one is read
	const unusedLibrary = (f) => f.startsWith(GALLERY) || (isLibrary(f) && !used.has(f));
	const usedTexts = [...tailwindInput(root, [...appFiles, ...used, 'index.html']), 'src/styles.css', 'src/design.css']
		.filter((f) => !unusedLibrary(f))
		.map((f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : ''));
	const usedTokens = new Set(usedTexts.flatMap((text) => [...classTokens(text)]));
	// index.html, src/styles.css and the design it imports (src/design.css) are among them: their hand-written classes count as used
	const usedWords = new Set(usedTexts.flatMap((text) => [...wordsOf(text)]));
	const css = Object.values(manifest)
		.flatMap((e) => [...(e.css ?? []), ...(e.file.endsWith('.css') ? [e.file] : [])])
		.filter((f, i, list) => list.indexOf(f) === i)
		.map((f) => readFileSync(join(root, outDir, f), 'utf8'))
		.join('\n');
	const unused = all.filter((f) => isLibrary(f) && !used.has(f));
	for (const file of unused) {
		const leaked = [...classTokens(readFileSync(join(root, file), 'utf8'))].filter((t) => !usedTokens.has(t) && !usedWords.has(t) && cssHasClass(css, t));
		if (leaked.length) problems.push(`CSS: classes only ${file} uses are built: ${leaked.slice(0, 5).join(' ')}${leaked.length > 5 ? ` (+${leaked.length - 5})` : ''}`);
	}
	return { problems, used: [...used].sort(), unused: unused.length, chunks: chunks.size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const root = join(dirname(fileURLToPath(import.meta.url)), '..');
	const outDir = process.argv[2] ?? 'dist';
	const { problems, used, unused, chunks } = checkBundle(root, outDir);
	process.stdout.write(`check:bundle: ${chunks} chunks; library modules in use: ${used.length ? used.join(', ') : 'none'}; unused: ${unused}\n`);
	if (problems.length) {
		process.stderr.write(`${problems.join('\n')}\ncheck:bundle: ${problems.length} problem(s)\n`);
		process.exit(1);
	}
	process.stdout.write('check:bundle: only used components are built\n');
}
