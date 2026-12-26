// The publisher: writes the published site of a CMS site into a folder, for a static host that serves
// `x.html` for `/x` and 404.html for any other address (GitHub Pages from a branch). Built by
// vite.export.config.ts (mode publish) into dist/export/publish.js with every library bundled (happy-dom
// too), so it runs with plain Node 22 in an unpacked release zip, without node_modules:
//   node export/publish.js <out> [--site-url URL] [--images copy|alt]
// It loads the renderer ./render.js beside it (src/export/render.tsx) and the app's build (index.html,
// assets) from the folder above it: the zip's root, or dist/ in a checkout (scripts/publish.mjs runs it
// there). Reads the CMS anonymously (the publishable key), needs API 2.5 or later (3.x too).
// - every public page of cms_paths as an HTML snapshot, and with `--images copy` (the default) a copy of
//   each image the snapshots show (media/<hash>.<ext>); an SVG is never copied (a file of the site's
//   origin would run its scripts there): the snapshots carry it as a data: URL, and the app signs it as on
//   any page. `--images alt` is the machine version: no image is copied or carried, each one in a
//   snapshot is its alt text (with its caption), and no page names a social image (src/export/alt.ts)
// - the app's build (assets), config.json, 404.html (noindex), robots.txt, .nojekyll, sitemap.xml
//   (cms_sitemap) and feed-<lang>.xml (cms_feed), on the site's own address from the CMS
// The CMS: the variables PUBLISH_SUPABASE_URL, PUBLISH_SUPABASE_KEY (the publishable key) and
// PUBLISH_CMS_VAULT_ID (the vault id from SupaBase Jump's settings); when none of them is set, config.json
// in the app's folder (supabaseUrl, key, vaultId). API 2 and 3 name the vault id differently: the names
// come from cms_api_version(), asked first (src/cms/naming.ts).
// --site-url URL: another address than the CMS's (tests only: a local server under a sub path).
// The key is never printed. Exits non-zero on any CMS error, after naming every page that failed.
// Own code (moved from scripts/publish.mjs): no upstream tool renders the CMS's views or knows its
// addresses; happy-dom (pinned) is the DOM the views render on, Node's own modules do the rest.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';
import { http } from '@/lib/http';
import { namingOf, vaultArg, vaultFilter, vaultQuery } from '@/cms/naming';
import type * as RendererModule from './render';

export type Images = 'copy' | 'alt';
export type CmsConfig = { supabaseUrl: string; key: string; vaultId: string };
type Renderer = typeof RendererModule;
type Row = { key: string; version?: string | null; download?: string | null };

const MIN_API: [number, number] = [2, 5];
/** What the app's folder holds that a published site gets otherwise, or not at all. */
const SKIP = new Set(['index.html', '404.html', 'export', 'status', '.vite', '_redirects', 'robots.txt', 'config.json', 'config.example.json']);
const VARIABLES = ['PUBLISH_SUPABASE_URL', 'PUBLISH_SUPABASE_KEY', 'PUBLISH_CMS_VAULT_ID'] as const;

/** Writes a file below `out`, making its folders. */
function write(out: string, file: string, content: string | Uint8Array): void {
	const path = join(out, file);
	if (relative(out, path).startsWith('..')) throw new Error(`Not inside the folder: ${file}`);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, content);
}

/** Whether `version` ("2.5") is at least MIN_API. */
export function apiAtLeast(version: unknown, min: [number, number] = MIN_API): boolean {
	const [major = 0, minor = 0] = String(version).split('.').map(Number);
	return major > min[0] || (major === min[0] && minor >= min[1]);
}

/**
 * The CMS to publish: the PUBLISH_* variables when any is set (they win), else `file` (config.json's
 * supabaseUrl, key and vaultId). Names what is missing, never a value.
 */
export function cmsConfig(env: Record<string, string | undefined>, file?: Partial<Record<keyof CmsConfig, unknown>> | null): CmsConfig {
	const fromEnv = VARIABLES.some((name) => env[name]);
	if (fromEnv || !file) {
		const missing = VARIABLES.filter((name) => !env[name]);
		if (missing.length) throw new Error(`Set ${missing.join(', ')}${fromEnv ? '' : ', or put a config.json with supabaseUrl, key and vaultId beside index.html'}`);
		return { supabaseUrl: String(env.PUBLISH_SUPABASE_URL).replace(/\/+$/, ''), key: String(env.PUBLISH_SUPABASE_KEY), vaultId: String(env.PUBLISH_CMS_VAULT_ID) };
	}
	const text = (value: unknown) => (typeof value === 'string' ? value : '');
	const config = { supabaseUrl: text(file.supabaseUrl).replace(/\/+$/, ''), key: text(file.key), vaultId: text(file.vaultId) };
	const missing = (Object.keys(config) as (keyof CmsConfig)[]).filter((name) => !config[name]);
	if (missing.length) throw new Error(`config.json has no ${missing.join(', ')}`);
	return config;
}

export type PublishOptions = {
	out: string;
	/** the app's build: index.html and its assets */
	dist: string;
	/** where the CMS is: the PUBLISH_* variables, or else `file` (config.json) */
	env: Record<string, string | undefined>;
	file?: Partial<Record<keyof CmsConfig, unknown>> | null;
	siteUrl?: string;
	images?: Images;
	fetchFn?: typeof fetch;
	loadRenderer: () => Promise<Pick<Renderer, keyof Renderer>>;
	makeWindow: (url: string) => unknown;
	log?: (line: string) => void;
};

export type Published = { pages: number; redirects: number; images: number; siteUrl: string; cmsUrl: string; version: unknown };

/** Publishes into `out`; `fetchFn` reads the CMS and Storage; `loadRenderer` gives the renderer module; `makeWindow(url)` the DOM it runs on. */
export async function publish({ out, dist, env, file, siteUrl: override, images = 'copy', fetchFn = http, loadRenderer, makeWindow, log = (line) => void process.stdout.write(`${line}\n`) }: PublishOptions): Promise<Published> {
	if (images !== 'copy' && images !== 'alt') throw new Error(`--images is copy or alt, not ${String(images)}`);
	const config = cmsConfig(env, file);
	const headers = { apikey: config.key, Authorization: `Bearer ${config.key}` };
	const ask = async (what: string, path: string, init: RequestInit = {}): Promise<Response> => {
		let response: Response;
		try {
			response = await fetchFn(`${config.supabaseUrl}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
		} catch (cause) {
			throw new Error(`${what}: no answer from the CMS (${cause instanceof Error ? cause.message : String(cause)})`, { cause });
		}
		if (!response.ok) throw Object.assign(new Error(`${what}: HTTP ${response.status}`), { status: response.status });
		return response;
	};
	const rpc = <T,>(name: string, args: unknown): Promise<T> =>
		ask(name, `/rest/v1/rpc/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) }).then((r) => r.json() as Promise<T>);

	const r = await loadRenderer();
	const tooOld = (speaks: string) => new Error(`The CMS ${speaks}; publishing needs API ${MIN_API.join('.')} or later: run the latest setup SQL`);
	// an older CMS has no cms_api_version at all (PostgREST answers 404)
	const version = await rpc<unknown>('cms_api_version', {}).catch((error: unknown) => {
		if ((error as { status?: number } | null)?.status === 404) throw tooOld('has no API version (cms_api_version)');
		throw error instanceof Error ? error : new Error(String(error));
	});
	if (!apiAtLeast(version)) throw tooOld(`speaks API ${String(version)}`);
	// the names API 2 or 3 gives the vault id, for every request below and the renderer's
	const vault = { ...config, naming: namingOf(version) };
	type Site = { lang: string; main?: boolean; url?: string | null };
	const shell = await rpc<{ sites?: Site[] }>('cms_shell', vaultArg(vault));
	const main = (shell.sites ?? []).find((s) => s.main) ?? shell.sites?.[0];
	if (!main) throw new Error(`The CMS has no site for the vault id "${config.vaultId}"`);
	const cmsUrl = r.siteUrlOf(main.url);
	const siteUrl = override ? r.siteUrlOf(override) : cmsUrl;
	const base = r.basePath(siteUrl);
	const origin = new URL(siteUrl).origin;
	const rows = (await ask('cms_paths', `/rest/v1/cms_paths?${vaultFilter(vault)}&select=path,kind,access&order=path`).then((x) => x.json())) as { path: string; access?: string | null }[];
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
	for (const [name, content] of Object.entries(r.STATIC_FILES)) write(out, name, content);

	const renderer = await r.createRenderer(makeWindow(`${origin}${base}`) as Parameters<Renderer['createRenderer']>[0], vault, template, origin, base, { images });
	const claim = r.fileClaims();
	const media = new Map<string, Row>();
	const svgs = new Map<string, Row>();
	const pages: { files: string[]; html: string }[] = [];
	const failed: string[] = [];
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
			// the machine version names no file, whatever the renderer lists
			if (images === 'alt') continue;
			for (const row of page.media) media.set(r.copyName(row.key, row.version), row);
			for (const row of page.svgs ?? []) svgs.set(r.svgToken(row.key, row.version), row);
		} catch (error) {
			failed.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	// the images: signed for ten minutes (anonymous, under the CMS's read policy) and downloaded once; a
	// copy is written as a file, an SVG is read into the pages as a data: URL
	const svgData = new Map<string, string>();
	const byBucket = new Map<string, { name: string; object: { bucket: string; path: string; public: boolean }; svg: boolean }[]>();
	for (const [name, row] of [...media, ...svgs]) {
		const object = r.storageObject(row as Parameters<Renderer['storageObject']>[0]);
		if (!object) {
			failed.push(`${row.key}: no storage address`);
			continue;
		}
		byBucket.set(object.bucket, [...(byBucket.get(object.bucket) ?? []), { name, object, svg: svgs.has(name) }]);
	}
	const objectUrl = (path: string) => path.split('/').map(encodeURIComponent).join('/');
	for (const [bucket, list] of byBucket) {
		for (let i = 0; i < list.length; i += 50) {
			const part = list.slice(i, i + 50);
			const unsigned = part.filter((x) => !x.object.public).map((x) => x.object.path);
			const signed: unknown = unsigned.length
				? await ask(`sign ${bucket}`, `/storage/v1/object/sign/${encodeURIComponent(bucket)}`, {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ expiresIn: 600, paths: unsigned }),
					}).then((x) => x.json())
				: [];
			const urls = new Map((Array.isArray(signed) ? (signed as { path: string; signedURL?: string }[]) : []).map((s) => [s.path, s.signedURL]));
			await Promise.all(
				part.map(async ({ name, object, svg }) => {
					const signedUrl = urls.get(object.path);
					const url = object.public ? `/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectUrl(object.path)}` : signedUrl ? `/storage/v1${signedUrl.replace(/^\/?/, '/')}` : null;
					if (!url) return void failed.push(`${object.path}: could not be signed`);
					try {
						if (svg) {
							const data = await r.svgDataUrl(`${config.supabaseUrl}${url}`, (u) => fetchFn(u, { headers }));
							if (!data.startsWith('data:')) throw new Error(`image ${object.path}: not an SVG file of at most ${r.SVG_MAX / 1024} KB`);
							svgData.set(name, data);
						} else {
							write(out, name, new Uint8Array(await (await ask(`image ${object.path}`, url)).arrayBuffer()));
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
		for (const name of files) write(out, name, shown);
	}
	const written = pages.length;

	// sitemap and feeds, as the CMS writes them; with --site-url on that address instead
	const onSite = (text: string) => (siteUrl === cmsUrl ? text : text.split(cmsUrl).join(siteUrl));
	write(out, 'sitemap.xml', onSite(await ask('cms_sitemap', `/rest/v1/rpc/cms_sitemap?${vaultQuery(vault)}`).then((x) => x.text())));
	for (const lang of new Set((shell.sites ?? []).map((s) => s.lang))) {
		write(out, r.feedFile(lang), onSite(await ask(`cms_feed ${lang}`, `/rest/v1/rpc/cms_feed?${vaultQuery(vault)}&lang=${encodeURIComponent(lang)}`).then((x) => x.text())));
	}

	const imageCount = media.size + svgs.size;
	log(`publish: ${written} pages, ${redirects} redirects, ${images === 'alt' ? 'images as alt text' : `${imageCount} images`} for ${siteUrl} (CMS API ${String(version)})`);
	if (failed.length) throw new Error(`${failed.length} failed:\n${failed.join('\n')}`);
	return { pages: written, redirects, images: imageCount, siteUrl, cmsUrl, version };
}

export const USAGE = 'usage: node export/publish.js <out> [--site-url URL] [--images copy|alt]';

/** The command line: `<out> [--site-url URL] [--images copy|alt]`; null when it is not that. */
export function parseArgs(argv: string[]): { out: string; siteUrl?: string; images: Images } | null {
	const args = [...argv];
	const take = (name: string): string | undefined | null => {
		const at = args.indexOf(name);
		if (at < 0) return undefined;
		const value = args[at + 1];
		args.splice(at, 2);
		return value === undefined || value.startsWith('--') ? null : value;
	};
	const siteUrl = take('--site-url');
	const images = take('--images');
	if (siteUrl === null || images === null) return null;
	if (images !== undefined && images !== 'copy' && images !== 'alt') return null;
	if (args.length !== 1 || args[0].startsWith('--')) return null;
	return { out: args[0], siteUrl, images: images ?? 'copy' };
}

/**
 * A DOM for the renderer: happy-dom, with no script, stylesheet or frame loaded (happy-dom 21 evaluates no
 * JavaScript and loads no CSS or frame unless asked; script files are turned off here).
 */
export const makeWindow = (url: string) => new Window({ url, settings: { disableJavaScriptFileLoading: true } });

/**
 * Runs the command line with the app in `app` (default: the folder above this file) and the renderer
 * render.js beside this file (a relative import the build keeps: vite.export.config.ts); the exit code:
 * 0 published, 1 failed, 2 wrong use.
 */
export async function main(argv: string[], env: Record<string, string | undefined> = process.env, app = resolve(dirname(fileURLToPath(import.meta.url)), '..')): Promise<number> {
	const args = parseArgs(argv);
	const render = join(app, 'export', 'render.js');
	if (!args || !existsSync(join(app, 'index.html')) || !existsSync(render)) {
		process.stderr.write(`${USAGE}\n  (in the unpacked website zip, or in dist/ after npm run build: index.html and export/render.js beside it)\n`);
		return 2;
	}
	try {
		const configFile = join(app, 'config.json');
		const file = existsSync(configFile) ? (JSON.parse(readFileSync(configFile, 'utf8')) as Record<string, unknown>) : null;
		await publish({ out: resolve(args.out), dist: app, env, file, siteUrl: args.siteUrl, images: args.images, loadRenderer: () => import('./render.js'), makeWindow });
		return 0;
	} catch (error) {
		process.stderr.write(`publish: ${error instanceof Error ? error.message : String(error)}\n`);
		return 1;
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	void main(process.argv.slice(2)).then((code) => process.exit(code));
}
