// @vitest-environment node
// The publisher (src/export/publish.ts) against a fake CMS and a fake renderer (the real files.ts): what it
// writes, that it never prints the key, and that it fails on any CMS error after naming each page; its
// config (config.json or the PUBLISH_* variables), its command line, and the machine version (--images alt).
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as files from './files';
import { storageObject, svgDataUrl, SVG_MAX } from '@/media/sign';
import { API_2, API_3 } from '@/cms/naming';
import { apiAtLeast, cmsConfig, parseArgs, publish, type Images, type PublishOptions } from './publish';

const KEY = 'sb_publishable_SECRETLOOKINGKEY';
const ENV = { PUBLISH_SUPABASE_URL: 'https://cms.example/', PUBLISH_SUPABASE_KEY: KEY, PUBLISH_CMS_VAULT_ID: '758ee6a051e2' };
const TEMPLATE = '<!doctype html>\n<html lang="en"><head><base href="/" /><title>Website</title><!-- cms:site-head --><script>boot</script></head><body><div id="root"><div class="boot-bar"></div><div class="boot-line"></div></div></body></html>';
const IMAGE = { key: 'u/docs/aW1n.jpg', version: '"1"', download: 'storage/v1/object/authenticated/vault-attachments/u/docs/aW1n.jpg' };
const SVG = { key: 'u/docs/bG9nbw.svg', version: '"2"', download: 'storage/v1/object/authenticated/vault-attachments/u/docs/bG9nbw.svg' };
const PUBLIC = { key: 'u/docs/a b.png', version: '"3"', download: 'storage/v1/object/public/open files/u/docs/a b.png' };

function dist() {
	const dir = mkdtempSync(join(tmpdir(), 'publish-dist-'));
	writeFileSync(join(dir, 'index.html'), TEMPLATE);
	writeFileSync(join(dir, '404.html'), TEMPLATE);
	mkdirSync(join(dir, 'assets'));
	writeFileSync(join(dir, 'assets', 'index.js'), 'app');
	writeFileSync(join(dir, 'assets', 'index.js.map'), 'map');
	mkdirSync(join(dir, 'export'));
	writeFileSync(join(dir, 'export', 'render.js'), 'renderer');
	return dir;
}

function cms({ version = '2.5' as string | null, url = 'https://knifflig.github.io/osbase-cms', failPage = '', extraPaths = [] as string[], images = [IMAGE] as (typeof IMAGE)[], svgs = [] as (typeof SVG)[] } = {}) {
	const seen: string[] = [];
	/** each CMS request as `<path>?<query> <body>`: which names the vault id went under */
	const requests: string[] = [];
	const fetchFn = async (input: string, init?: RequestInit) => {
		const u = new URL(input);
		seen.push(`${init?.method ?? 'GET'} ${u.pathname}`);
		if (u.pathname.startsWith('/rest/')) requests.push(`${u.pathname}${u.search} ${typeof init?.body === 'string' ? init.body : ''}`.trim());
		expect(new Headers(init?.headers).get('apikey')).toBe(KEY);
		const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
		if (u.pathname === '/rest/v1/rpc/cms_api_version') return version === null ? json({ code: 'PGRST202', message: 'Could not find the function' }, 404) : json(version);
		if (u.pathname === '/rest/v1/rpc/cms_shell') return json({ sites: [{ lang: 'en', main: true, url }, { lang: 'de', main: false, url }], menus: [], theme_css: '' });
		if (u.pathname === '/rest/v1/cms_paths')
			return json([
				{ path: '/en', kind: 'entry', access: 'public' },
				{ path: '/en/docs', kind: 'entry', access: 'public' },
				{ path: '/en/docs/setup', kind: 'entry', access: 'public' },
				{ path: '/en/members', kind: 'entry', access: 'members' },
				{ path: '/en/gone', kind: 'entry', access: 'public' },
				...extraPaths.map((path) => ({ path, kind: 'entry', access: 'public' })),
			]);
		if (init?.method === 'POST' && u.pathname.startsWith('/storage/v1/object/sign/')) {
			const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
			return json(paths.map((p) => ({ path: p, signedURL: `/object/sign/vault-attachments/${p}?token=t` })));
		}
		if (u.pathname.endsWith('.svg')) return new Response('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
		if (u.pathname.startsWith('/storage/v1/object/sign/vault-attachments/')) return new Response('JPEG');
		if (u.pathname === '/storage/v1/object/public/open%20files/u/docs/a%20b.png') return new Response('PNG');
		if (u.pathname === '/rest/v1/rpc/cms_sitemap') return new Response(`<urlset><url><loc>${url}/en</loc></url></urlset>`);
		if (u.pathname === '/rest/v1/rpc/cms_feed') return new Response(`<rss>${u.searchParams.get('lang')}</rss>`);
		return json({ message: 'no' }, 404);
	};
	const asked: unknown[] = [];
	const configs: unknown[] = [];
	const renderer = {
		...files,
		storageObject,
		svgDataUrl,
		SVG_MAX,
		createRenderer: async (...args: unknown[]) => (asked.push(args[5]), configs.push(args[1]), {
			render: async (path: string) => {
				if (path === '/') return { kind: 'redirect', to: '/en' };
				if (path === '/en/gone') return { kind: 'skip', reason: 'not-found' };
				if (path === failPage) throw new Error('cms_resolve: HTTP 500');
				const tokens = svgs.map((row) => `<img src="${files.svgToken(row.key, row.version)}">`).join('');
				return { kind: 'page', html: `<html>${path}${tokens}</html>`, media: images, svgs, noindex: false };
			},
		}),
	};
	return { fetchFn, renderer, seen, asked, requests, configs };
}

type RunOptions = Partial<Parameters<typeof cms>[0]> & { siteUrl?: string; mode?: Images; env?: Record<string, string | undefined>; file?: PublishOptions['file'] };

async function run(options: RunOptions = {}) {
	const out = join(mkdtempSync(join(tmpdir(), 'publish-out-')), 'site');
	const { fetchFn, renderer, seen, asked, requests, configs } = cms(options);
	const lines: string[] = [];
	const loadRenderer = (async () => renderer) as unknown as PublishOptions['loadRenderer'];
	const result = publish({ out, dist: dist(), env: options.env ?? ENV, file: options.file, siteUrl: options.siteUrl, images: options.mode, fetchFn: fetchFn as typeof fetch, loadRenderer, makeWindow: () => ({}), log: (l: string) => lines.push(l) });
	return { out, result, lines, seen, asked, requests, configs };
}

describe('publish', () => {
	it('writes every public page, the copies of its images and the files of the host', async () => {
		const { out, result, lines } = await run();
		expect(await result).toMatchObject({ pages: 3, redirects: 1, images: 1, siteUrl: 'https://knifflig.github.io/osbase-cms', version: '2.5' });
		const read = (f: string) => readFileSync(join(out, f), 'utf8');
		expect(read('en.html')).toBe('<html>/en</html>');
		// a page with pages below it also as the folder's index
		expect(read('en/docs.html')).toBe('<html>/en/docs</html>');
		expect(read('en/docs/index.html')).toBe('<html>/en/docs</html>');
		expect(existsSync(join(out, 'en/members.html'))).toBe(false);
		expect(existsSync(join(out, 'en/gone.html'))).toBe(false);
		expect(read('index.html')).toContain('url=/osbase-cms/en');
		expect(read(files.copyName(IMAGE.key, IMAGE.version))).toBe('JPEG');
		expect(read('404.html')).toContain('noindex');
		expect(read('404.html')).toContain('<base href="/osbase-cms/" />');
		expect(read('robots.txt')).toContain('Sitemap: https://knifflig.github.io/osbase-cms/sitemap.xml');
		expect(read('sitemap.xml')).toContain('<loc>https://knifflig.github.io/osbase-cms/en</loc>');
		expect(read('feed-de.xml')).toBe('<rss>de</rss>');
		expect(existsSync(join(out, '.nojekyll'))).toBe(true);
		expect(JSON.parse(read('config.json'))).toEqual({ supabaseUrl: 'https://cms.example', key: KEY, vaultId: '758ee6a051e2' });
		expect(readdirSync(join(out, 'assets'))).toEqual(['index.js']);
		expect(existsSync(join(out, 'export'))).toBe(false);
		expect(lines.join('\n')).not.toContain(KEY);
		expect(lines).toContain('publish: /en/gone left out (not-found)');
	});

	it('puts the sitemap on another address with --site-url (tests)', async () => {
		const { out, result } = await run({ siteUrl: 'http://localhost:4300/crumb' });
		await result;
		expect(readFileSync(join(out, 'sitemap.xml'), 'utf8')).toContain('<loc>http://localhost:4300/crumb/en</loc>');
		expect(readFileSync(join(out, 'index.html'), 'utf8')).toContain('url=/crumb/en');
	});

	it('fails on a CMS before API 2.5, a site without an address and any page that failed, without the key', async () => {
		await expect((await run({ version: '2.4' })).result).rejects.toThrow('The CMS speaks API 2.4; publishing needs API 2.5 or later');
		await expect((await run({ url: '' })).result).rejects.toThrow(/no address in the CMS/);
		const failed = await run({ failPage: '/en/docs/setup' });
		const error = await failed.result.catch((e: Error) => e);
		expect(String(error)).toContain('/en/docs/setup: cms_resolve: HTTP 500');
		expect(String(error)).not.toContain(KEY);
	});

	it('compares API versions', () => {
		expect(apiAtLeast('2.5')).toBe(true);
		expect(apiAtLeast('2.10')).toBe(true);
		expect(apiAtLeast('3.0')).toBe(true);
		expect(apiAtLeast('2.4')).toBe(false);
	});

	it('says what to do when the CMS has no API version at all', async () => {
		await expect((await run({ version: null })).result).rejects.toThrow('The CMS has no API version (cms_api_version); publishing needs API 2.5 or later: run the latest setup SQL');
	});

	it('never copies an SVG next to the pages: the snapshot carries it as a data: URL', async () => {
		const { out, result } = await run({ svgs: [SVG] });
		expect(await result).toMatchObject({ images: 2 });
		const html = readFileSync(join(out, 'en.html'), 'utf8');
		expect(html).toMatch(/<img src="data:image\/svg\+xml,%3Csvg/);
		expect(html).not.toContain('cms-svg:');
		const names = readdirSync(join(out, 'media'));
		expect(names.some((n) => n.endsWith('.svg'))).toBe(false);
		expect(names).toEqual([files.copyName(IMAGE.key, IMAGE.version).slice('media/'.length)]);
	});

	it('signs nothing for public files, and asks for them by their encoded address', async () => {
		const { out, result, seen } = await run({ images: [PUBLIC] });
		await result;
		expect(seen.filter((l) => l.startsWith('POST /storage/'))).toEqual([]);
		expect(readFileSync(join(out, files.copyName(PUBLIC.key, PUBLIC.version)), 'utf8')).toBe('PNG');
	});

	it('refuses addresses whose file the site needs, and two addresses for one file, naming them', async () => {
		const reserved = await (await run({ extraPaths: ['/404', '/en/docs/index'] })).result.catch((e: Error) => String(e));
		expect(reserved).toContain("/404: Not a publishable address: /404 would be the site's not-found page (404.html)");
		expect(reserved).toContain('/en/docs/index: Not a publishable address: /en/docs/index would be en/docs/index.html, the file of /en/docs');
		const twice = await (await run({ extraPaths: ['/en/'] })).result.catch((e: Error) => String(e));
		expect(twice).toContain('/en/ and /en would both be published as en.html');
	});

	it('with --images alt, asks the renderer for alt text and copies, signs and downloads no image', async () => {
		const { out, result, seen, asked, lines } = await run({ mode: 'alt', svgs: [SVG] });
		expect(await result).toMatchObject({ pages: 3, images: 0 });
		expect(asked).toEqual([{ images: 'alt' }]);
		expect(existsSync(join(out, 'media'))).toBe(false);
		expect(seen.filter((l) => l.includes('/storage/'))).toEqual([]);
		expect(readFileSync(join(out, 'en.html'), 'utf8')).not.toContain('data:image/svg');
		// everything else as with copies
		for (const f of ['404.html', 'robots.txt', '.nojekyll', 'sitemap.xml', 'feed-en.xml', 'feed-de.xml', 'config.json', 'assets/index.js', 'en/docs/index.html']) expect(existsSync(join(out, f)), f).toBe(true);
		expect(lines.at(-1)).toContain('images as alt text');
	});

	it('copies images by default, and refuses another --images', async () => {
		const copy = await run();
		await copy.result;
		expect(copy.asked).toEqual([{ images: 'copy' }]);
		await expect((await run({ mode: 'none' as Images })).result).rejects.toThrow('--images is copy or alt, not none');
	});

	it('reads the CMS from config.json when no PUBLISH_* variable is set', async () => {
		const { out, result } = await run({ env: {}, file: { supabaseUrl: 'https://cms.example/', key: KEY, vaultId: 'v1', pluginVersion: '1.1.0' } as PublishOptions['file'] });
		await result;
		expect(JSON.parse(readFileSync(join(out, 'config.json'), 'utf8'))).toEqual({ supabaseUrl: 'https://cms.example', key: KEY, vaultId: 'v1' });
	});

	it('asks cms_api_version first and names the vault id as API 2.5 does: p_site, site', async () => {
		const { result, requests, configs } = await run();
		await result;
		const at = (name: string) => requests.filter((r) => r.startsWith(name));
		expect(requests[0]).toBe('/rest/v1/rpc/cms_api_version {}');
		expect(at('/rest/v1/rpc/cms_shell')).toEqual(['/rest/v1/rpc/cms_shell {"p_site":"758ee6a051e2"}']);
		expect(at('/rest/v1/cms_paths')).toEqual(['/rest/v1/cms_paths?site=eq.758ee6a051e2&select=path,kind,access&order=path']);
		expect(at('/rest/v1/rpc/cms_sitemap')).toEqual(['/rest/v1/rpc/cms_sitemap?site=758ee6a051e2']);
		expect(at('/rest/v1/rpc/cms_feed')).toEqual(['/rest/v1/rpc/cms_feed?site=758ee6a051e2&lang=en', '/rest/v1/rpc/cms_feed?site=758ee6a051e2&lang=de']);
		expect(configs).toEqual([{ supabaseUrl: 'https://cms.example', key: KEY, vaultId: '758ee6a051e2', naming: API_2 }]);
	});

	it('names the vault id as API 3.0 does: p_vault_id, vault_id, also for the renderer', async () => {
		const { out, result, requests, configs } = await run({ version: '3.0' });
		expect(await result).toMatchObject({ pages: 3, version: '3.0' });
		const at = (name: string) => requests.filter((r) => r.startsWith(name));
		expect(at('/rest/v1/rpc/cms_shell')).toEqual(['/rest/v1/rpc/cms_shell {"p_vault_id":"758ee6a051e2"}']);
		expect(at('/rest/v1/cms_paths')).toEqual(['/rest/v1/cms_paths?vault_id=eq.758ee6a051e2&select=path,kind,access&order=path']);
		expect(at('/rest/v1/rpc/cms_sitemap')).toEqual(['/rest/v1/rpc/cms_sitemap?vault_id=758ee6a051e2']);
		expect(at('/rest/v1/rpc/cms_feed')).toEqual(['/rest/v1/rpc/cms_feed?vault_id=758ee6a051e2&lang=en', '/rest/v1/rpc/cms_feed?vault_id=758ee6a051e2&lang=de']);
		expect(requests.join('\n')).not.toMatch(/p_site|[?&]site=/);
		expect(configs).toEqual([{ supabaseUrl: 'https://cms.example', key: KEY, vaultId: '758ee6a051e2', naming: API_3 }]);
		expect(JSON.parse(readFileSync(join(out, 'config.json'), 'utf8'))).toEqual({ supabaseUrl: 'https://cms.example', key: KEY, vaultId: '758ee6a051e2' });
	});
});

describe('the publisher\'s config and command line', () => {
	const FILE = { supabaseUrl: 'https://file.example', key: 'file-key', vaultId: 'file-vault' };

	it('takes the PUBLISH_* variables over config.json, and config.json without them', () => {
		expect(cmsConfig(ENV, FILE)).toEqual({ supabaseUrl: 'https://cms.example', key: KEY, vaultId: '758ee6a051e2' });
		expect(cmsConfig({}, FILE)).toEqual(FILE);
	});

	it('names what is missing, never a value', () => {
		expect(() => cmsConfig({ PUBLISH_SUPABASE_KEY: KEY }, FILE)).toThrow('Set PUBLISH_SUPABASE_URL, PUBLISH_CMS_VAULT_ID');
		expect(() => cmsConfig({}, null)).toThrow('Set PUBLISH_SUPABASE_URL, PUBLISH_SUPABASE_KEY, PUBLISH_CMS_VAULT_ID, or put a config.json with supabaseUrl, key and vaultId');
		expect(() => cmsConfig({}, { supabaseUrl: 'https://x', key: KEY })).toThrow('config.json has no vaultId');
		// `site` is no longer read
		expect(() => cmsConfig({}, { supabaseUrl: 'https://x', key: KEY, site: 'docs' } as PublishOptions['file'])).toThrow('config.json has no vaultId');
		try {
			cmsConfig({ PUBLISH_SUPABASE_KEY: KEY }, null);
		} catch (error) {
			expect(String(error)).not.toContain(KEY);
		}
	});

	it('reads <out> [--site-url URL] [--images copy|alt]', () => {
		expect(parseArgs(['out'])).toEqual({ out: 'out', siteUrl: undefined, images: 'copy' });
		expect(parseArgs(['--images', 'alt', 'out', '--site-url', 'http://localhost:4300/x'])).toEqual({ out: 'out', siteUrl: 'http://localhost:4300/x', images: 'alt' });
		expect(parseArgs([])).toBeNull();
		expect(parseArgs(['out', '--images'])).toBeNull();
		expect(parseArgs(['out', '--images', 'none'])).toBeNull();
		expect(parseArgs(['out', 'two'])).toBeNull();
		expect(parseArgs(['out', '--other'])).toBeNull();
	});
});
