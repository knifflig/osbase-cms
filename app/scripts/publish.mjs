#!/usr/bin/env node
// node scripts/publish.mjs <out> (after npm run build): writes the published site of a CMS site into the
// folder <out>, for a static host that serves `x.html` for `/x` and 404.html for any other address
// (GitHub Pages from a branch). Reads the CMS anonymously (the publishable key), needs API 2.5 or later.
// - every public page of cms_paths as an HTML snapshot (src/export/render.tsx, built into
//   dist/export/render.js), and a copy of each image the snapshots show (media/<hash>.<ext>); an SVG is
//   never copied (a file of the site's origin would run its scripts there): the snapshots carry it as a
//   data: URL, and the app signs it as on any page
// - the app's build (assets), config.json, 404.html (noindex), robots.txt, .nojekyll, sitemap.xml
//   (cms_sitemap) and feed-<lang>.xml (cms_feed), on the site's own address from the CMS
// The CMS:  PUBLISH_SUPABASE_URL, PUBLISH_SUPABASE_KEY (the publishable key), PUBLISH_CMS_SITE.
// --site-url URL: another address than the CMS's (tests only: a local server under a sub path).
// The key is never printed. Exits non-zero on any CMS error, after naming every page that failed.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_API = [2, 5];
const SKIP = new Set(['index.html', '404.html', 'export', '.vite', '_redirects', 'robots.txt', 'config.json', 'config.example.json']);

/** Writes a file below `out`, making its folders. */
function write(out, file, content) {
	const path = join(out, file);
	if (relative(out, path).startsWith('..')) throw new Error(`Not inside the folder: ${file}`);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, content);
}

/** Whether `version` ("2.5") is at least MIN_API. */
export function apiAtLeast(version, min = MIN_API) {
	const [major = 0, minor = 0] = String(version).split('.').map(Number);
	return major > min[0] || (major === min[0] && minor >= min[1]);
}

/**
 * Publishes into `out`. `env` names the CMS; `dist` is the build; `fetchFn` reads the CMS and Storage;
 * `loadRenderer` gives the renderer module (dist/export/render.js); `makeWindow(url)` the DOM it runs on.
 */
export async function publish({ out, dist, env, siteUrl: override, fetchFn = fetch, loadRenderer, makeWindow, log = (line) => process.stdout.write(`${line}\n`) }) {
	const config = { supabaseUrl: (env.PUBLISH_SUPABASE_URL ?? '').replace(/\/+$/, ''), key: env.PUBLISH_SUPABASE_KEY ?? '', site: env.PUBLISH_CMS_SITE ?? '' };
	const missing = ['PUBLISH_SUPABASE_URL', 'PUBLISH_SUPABASE_KEY', 'PUBLISH_CMS_SITE'].filter((name) => !env[name]);
	if (missing.length) throw new Error(`Set ${missing.join(', ')}`);
	const headers = { apikey: config.key, Authorization: `Bearer ${config.key}` };
	const ask = async (what, path, init = {}) => {
		let response;
		try {
			response = await fetchFn(`${config.supabaseUrl}${path}`, { ...init, headers: { ...headers, ...init.headers } });
		} catch (cause) {
			throw new Error(`${what}: no answer from the CMS (${cause instanceof Error ? cause.message : String(cause)})`, { cause });
		}
		if (!response.ok) throw Object.assign(new Error(`${what}: HTTP ${response.status}`), { status: response.status });
		return response;
	};
	const rpc = (name, args) => ask(name, `/rest/v1/rpc/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) }).then((r) => r.json());

	const r = await loadRenderer();
	const tooOld = (speaks) => new Error(`The CMS ${speaks}; publishing needs API ${MIN_API.join('.')} or later: run the latest setup SQL`);
	// an older CMS has no cms_api_version at all (PostgREST answers 404)
	const version = await rpc('cms_api_version', {}).catch((error) => {
		throw error?.status === 404 ? tooOld('has no API version (cms_api_version)') : error;
	});
	if (!apiAtLeast(version)) throw tooOld(`speaks API ${version}`);
	const shell = await rpc('cms_shell', { p_site: config.site });
	const main = (shell.sites ?? []).find((s) => s.main) ?? shell.sites?.[0];
	if (!main) throw new Error(`The CMS has no site "${config.site}"`);
	const cmsUrl = r.siteUrlOf(main.url);
	const siteUrl = override ? r.siteUrlOf(override) : cmsUrl;
	const base = r.basePath(siteUrl);
	const origin = new URL(siteUrl).origin;
	const rows = await ask('cms_paths', `/rest/v1/cms_paths?site=eq.${encodeURIComponent(config.site)}&select=path,kind,access&order=path`).then((x) => x.json());
	const paths = [...new Set(['/', ...rows.filter((p) => (p.access ?? 'public') === 'public').map((p) => p.path)])];

	rmSync(out, { recursive: true, force: true });
	mkdirSync(out, { recursive: true });
	for (const name of readdirSync(dist)) {
		if (!SKIP.has(name)) cpSync(join(dist, name), join(out, name), { recursive: true, filter: (src) => !src.endsWith('.map') });
	}
	const template = r.withBase(readFileSync(join(dist, 'index.html'), 'utf8'), base);
	write(out, 'config.json', JSON.stringify(config));
	write(out, '404.html', r.notFoundPage(template));
	write(out, 'robots.txt', r.robotsTxt(siteUrl));
	for (const [file, content] of Object.entries(r.STATIC_FILES)) write(out, file, content);

	const renderer = await r.createRenderer(makeWindow(`${origin}${base}`), config, template, origin, base);
	const claim = r.fileClaims();
	const media = new Map();
	const svgs = new Map();
	const pages = [];
	const failed = [];
	let redirects = 0;
	for (const path of paths) {
		try {
			const page = await renderer.render(path);
			if (page.kind === 'redirect') {
				write(out, claim(r.fileOf(path), path), r.redirectPage(template, `${base}${page.to.replace(/^\/+/, '')}`));
				redirects++;
				continue;
			}
			if (page.kind === 'skip') {
				log(`publish: ${path} left out (${page.reason})`);
				continue;
			}
			const files = [claim(r.fileOf(path), path)];
			const below = r.folderIndexOf(path);
			if (below && paths.some((p) => p.startsWith(`${path}/`))) files.push(claim(below, path));
			pages.push({ files, html: page.html });
			for (const row of page.media) media.set(r.copyName(row.key, row.version), row);
			for (const row of page.svgs ?? []) svgs.set(r.svgToken(row.key, row.version), row);
		} catch (error) {
			failed.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	// the images: signed for ten minutes (anonymous, under the CMS's read policy) and downloaded once; a
	// copy is written as a file, an SVG is read into the pages as a data: URL
	const svgData = new Map();
	const byBucket = new Map();
	for (const [name, row] of [...media, ...svgs]) {
		const object = r.storageObject(row);
		if (!object) {
			failed.push(`${row.key}: no storage address`);
			continue;
		}
		byBucket.set(object.bucket, [...(byBucket.get(object.bucket) ?? []), { name, object, svg: svgs.has(name) }]);
	}
	const objectUrl = (path) => path.split('/').map(encodeURIComponent).join('/');
	for (const [bucket, list] of byBucket) {
		for (let i = 0; i < list.length; i += 50) {
			const part = list.slice(i, i + 50);
			const unsigned = part.filter((x) => !x.object.public).map((x) => x.object.path);
			const signed = unsigned.length
				? await ask(`sign ${bucket}`, `/storage/v1/object/sign/${encodeURIComponent(bucket)}`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ expiresIn: 600, paths: unsigned }),
					}).then((x) => x.json())
				: [];
			const urls = new Map((Array.isArray(signed) ? signed : []).map((s) => [s.path, s.signedURL]));
			await Promise.all(
				part.map(async ({ name, object, svg }) => {
					const url = object.public ? `/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectUrl(object.path)}` : urls.get(object.path) ? `/storage/v1${urls.get(object.path).replace(/^\/?/, '/')}` : null;
					if (!url) return void failed.push(`${object.path}: could not be signed`);
					try {
						if (svg) {
							const data = await r.svgDataUrl(`${config.supabaseUrl}${url}`, (u) => fetchFn(u, { headers }));
							if (!data.startsWith('data:')) throw new Error(`image ${object.path}: not an SVG file of at most ${r.SVG_MAX / 1024} KB`);
							svgData.set(name, data);
						} else {
							write(out, name, Buffer.from(await (await ask(`image ${object.path}`, url)).arrayBuffer()));
						}
					} catch (error) {
						failed.push(error instanceof Error ? error.message : String(error));
					}
				}),
			);
		}
	}
	for (const { files, html } of pages) {
		const shown = html.replace(/cms-svg:[0-9a-f]{20}/g, (token) => svgData.get(token) ?? '');
		for (const file of files) write(out, file, shown);
	}
	const written = pages.length;

	// sitemap and feeds, as the CMS writes them; with --site-url on that address instead
	const onSite = (text) => (siteUrl === cmsUrl ? text : text.split(cmsUrl).join(siteUrl));
	write(out, 'sitemap.xml', onSite(await ask('cms_sitemap', `/rest/v1/rpc/cms_sitemap?site=${encodeURIComponent(config.site)}`).then((x) => x.text())));
	for (const lang of new Set((shell.sites ?? []).map((s) => s.lang))) {
		write(out, r.feedFile(lang), onSite(await ask(`cms_feed ${lang}`, `/rest/v1/rpc/cms_feed?site=${encodeURIComponent(config.site)}&lang=${encodeURIComponent(lang)}`).then((x) => x.text())));
	}

	log(`publish: ${written} pages, ${redirects} redirects, ${media.size + svgs.size} images for ${siteUrl} (CMS API ${version})`);
	if (failed.length) throw new Error(`${failed.length} failed:\n${failed.join('\n')}`);
	return { pages: written, redirects, images: media.size + svgs.size, siteUrl, cmsUrl, version };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const args = process.argv.slice(2);
	const at = args.indexOf('--site-url');
	const siteUrl = at >= 0 ? args.splice(at, 2)[1] : undefined;
	const [out] = args;
	const app = fileURLToPath(new URL('..', import.meta.url));
	const dist = join(app, 'dist');
	if (!out || !existsSync(join(dist, 'export', 'render.js'))) {
		process.stderr.write('usage: node scripts/publish.mjs <out> [--site-url URL], after npm run build\n');
		process.exit(2);
	}
	const { Window } = await import('happy-dom');
	publish({
		out,
		dist,
		env: process.env,
		siteUrl,
		loadRenderer: () => import(new URL('../dist/export/render.js', import.meta.url).href),
		makeWindow: (url) => new Window({ url, settings: { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true } }),
	}).then(
		() => process.exit(0),
		(error) => {
			process.stderr.write(`publish: ${error instanceof Error ? error.message : String(error)}\n`);
			process.exit(1);
		},
	);
}
