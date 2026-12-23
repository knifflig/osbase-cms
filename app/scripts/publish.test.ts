// @vitest-environment node
// scripts/publish.mjs against a fake CMS and a fake renderer (the real files.ts): what it writes, that it
// never prints the key, and that it fails on any CMS error after naming each page.
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as files from '../src/export/files';
import { storageObject, svgDataUrl, SVG_MAX } from '../src/media/sign';
// @ts-expect-error: a plain module without types
import { apiAtLeast, publish } from './publish.mjs';

const KEY = 'sb_publishable_SECRETLOOKINGKEY';
const ENV = { PUBLISH_SUPABASE_URL: 'https://cms.example/', PUBLISH_SUPABASE_KEY: KEY, PUBLISH_CMS_SITE: 'docs' };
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
	const fetchFn = async (input: string, init?: RequestInit) => {
		const u = new URL(input);
		seen.push(`${init?.method ?? 'GET'} ${u.pathname}`);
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
	const renderer = {
		...files,
		storageObject,
		svgDataUrl,
		SVG_MAX,
		createRenderer: async () => ({
			render: async (path: string) => {
				if (path === '/') return { kind: 'redirect', to: '/en' };
				if (path === '/en/gone') return { kind: 'skip', reason: 'not-found' };
				if (path === failPage) throw new Error('cms_resolve: HTTP 500');
				const tokens = svgs.map((row) => `<img src="${files.svgToken(row.key, row.version)}">`).join('');
				return { kind: 'page', html: `<html>${path}${tokens}</html>`, media: images, svgs, noindex: false };
			},
		}),
	};
	return { fetchFn, renderer, seen };
}

async function run(options: Partial<Parameters<typeof cms>[0]> & { siteUrl?: string } = {}) {
	const out = join(mkdtempSync(join(tmpdir(), 'publish-out-')), 'site');
	const { fetchFn, renderer, seen } = cms(options);
	const lines: string[] = [];
	const result = publish({ out, dist: dist(), env: ENV, siteUrl: options.siteUrl, fetchFn, loadRenderer: async () => renderer, makeWindow: () => ({}), log: (l: string) => lines.push(l) });
	return { out, result, lines, seen };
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
		expect(JSON.parse(read('config.json'))).toEqual({ supabaseUrl: 'https://cms.example', key: KEY, site: 'docs' });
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
});
