import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { answerFor, extensionOf, mimeOf, safeRelative } from '../../../src/core/website/files';
import { defaultPort, PORT_RANGE, portCandidates } from '../../../src/core/website/port';
import { checksumUrl, checkZip, customAppZip, parseChecksum, parseStamp, safeEntry, toHex, unpackZip, ZipContentError, webappZip, zipName, zipUrl } from '../../../src/core/website/release';
import { base64url, browserUrl, configFragment, frameFragment, fromBase64url, homePath, localOrigin, servedConfig } from '../../../src/core/website/url';
import { namingOf, vaultArgs } from '../../../src/core/website/api';
import { addressKey, NotePaths, noteRows } from '../../../src/core/website/lookup';
import { BUILD_KEEP_MS, effectivePlace, folderOf, LOOKUP_REFRESH_MS, mayRefresh, pageTitle, parseLastUsed, routeMessage, staleVersions, tokenRefreshDelay, withBase } from '../../../src/core/website/preview';

describe('the preview URL', () => {
	it('base64url has no padding or +/ and survives any text', () => {
		const text = '{"a":"ä€😀?>>"}';
		const code = base64url(text);
		expect(code).not.toMatch(/[+/=]/);
		expect(fromBase64url(code)).toBe(text);
	});
	it('carries the address and the app configuration in the fragment, as src/boot/launch.ts of the web app reads it', () => {
		const config = { supabaseUrl: 'https://x.supabase.co', key: 'sb_publishable_k', vaultId: '758ee6a051e2', preview: true, router: 'hash' as const, accessToken: 'tok' };
		const fragment = frameFragment('/en/recipes/pretzels', config);
		expect(fragment.startsWith('#/en/recipes/pretzels&cms=')).toBe(true);
		// the app takes [#&]cms=<base64url> out and keeps the rest as its route
		const match = /[#&]cms=([\w-]+)/.exec(fragment)!;
		expect(JSON.parse(fromBase64url(match[1]!))).toEqual(config);
		expect(fragment.replace(match[0], '')).toBe('#/en/recipes/pretzels');
		// a renewed configuration alone: the app keeps its route
		expect(JSON.parse(fromBase64url(configFragment(config).slice('#cms='.length)))).toEqual(config);
		expect(localOrigin(5)).toBe('http://127.0.0.1:5');
	});
	it('opens a page in a browser in the hash router\'s form, with nothing else in the fragment', () => {
		expect(browserUrl(localOrigin(47001), '/en/recipes/pretzels')).toBe('http://127.0.0.1:47001/#/en/recipes/pretzels');
		expect(browserUrl(localOrigin(47001), 'en/')).toBe('http://127.0.0.1:47001/#/en/');
	});
	it('never serves the access token at /config.json', () => {
		const config = { supabaseUrl: 'https://x.supabase.co', key: 'k', vaultId: '758ee6a051e2', preview: true, router: 'hash' as const, accessToken: 'secret-token' };
		expect(servedConfig(config)).toEqual({ supabaseUrl: 'https://x.supabase.co', key: 'k', vaultId: '758ee6a051e2', preview: true, router: 'hash' });
		expect(JSON.stringify(servedConfig(config))).not.toContain('secret-token');
		expect(config.accessToken).toBe('secret-token');
	});
	it('opens the main language home: /<code>/ when every address has its language, else /', () => {
		expect(homePath(DEFAULT_SETTINGS)).toBe('/en/');
		expect(homePath({ ...DEFAULT_SETTINGS, site: { ...DEFAULT_SETTINGS.site, languagePrefix: 'others' } })).toBe('/');
		expect(homePath({ ...DEFAULT_SETTINGS, site: { ...DEFAULT_SETTINGS.site, languages: [] } })).toBe('/');
	});
	it("names the vault id as the database's API version says: p_site up to API 2, p_vault_id from API 3", () => {
		expect(['2.5', '2.0', '1.9', null, 'x', ''].map(namingOf)).toEqual(['site', 'site', 'site', 'site', 'site', 'site']);
		expect(['3.0', '3.1', '10.0'].map(namingOf)).toEqual(['vault_id', 'vault_id', 'vault_id']);
		expect(vaultArgs('site', '758ee6a051e2')).toEqual({ p_site: '758ee6a051e2' });
		expect(vaultArgs('vault_id', 'Crumb & Co')).toEqual({ p_vault_id: 'Crumb & Co' });
	});
});

describe('the port', () => {
	it('is the same for the same vault and always in the range', () => {
		for (const seed of ['a', 'crumb', 'Crumb & Co', '', 'x'.repeat(500)]) {
			const p = defaultPort(seed);
			expect(p).toBe(defaultPort(seed));
			expect(p).toBeGreaterThanOrEqual(PORT_RANGE.first);
			expect(p).toBeLessThanOrEqual(PORT_RANGE.last);
		}
		expect(defaultPort('vault-1')).not.toBe(defaultPort('vault-2'));
	});
	it('tries the stored port first, then the default and the next ones, wrapping round', () => {
		const ports = portCandidates(null, 'crumb', 5);
		expect(ports[0]).toBe(defaultPort('crumb'));
		expect(ports).toHaveLength(5);
		expect(new Set(ports).size).toBe(5);
		expect(portCandidates(40000, 'crumb', 3)).toEqual([40000, ...portCandidates(null, 'crumb', 3)]);
		expect(portCandidates(ports[1]!, 'crumb', 3)).toEqual([ports[1], ports[0], ports[2]]);
		const all = portCandidates(null, 'crumb', 5000);
		expect(all).toHaveLength(1000);
		expect(Math.min(...all)).toBe(PORT_RANGE.first);
		expect(Math.max(...all)).toBe(PORT_RANGE.last);
	});
});

describe('the files a request gets', () => {
	it('types files by extension', () => {
		expect(mimeOf('index.html')).toBe('text/html; charset=utf-8');
		expect(mimeOf('assets/app.JS')).toBe('text/javascript; charset=utf-8');
		expect(mimeOf('a/b.css')).toBe('text/css; charset=utf-8');
		expect(mimeOf('font.woff2')).toBe('font/woff2');
		expect(mimeOf('x.unknown')).toBe('application/octet-stream');
		expect(mimeOf('.hidden')).toBe('application/octet-stream');
		expect(extensionOf('a.b/c')).toBe('');
	});
	it.each([
		['/', ''],
		['/index.html', 'index.html'],
		['/assets/app.js', 'assets/app.js'],
		['//assets///app.js', 'assets/app.js'],
		['/a%20b.png', 'a b.png'],
	])('%s is %s', (path, rel) => {
		expect(safeRelative(path)).toBe(rel);
	});
	it.each([['/../secret'], ['/a/../../secret'], ['/%2e%2e/secret'], ['/assets/..%2f..%2fsecret'], ['/..%5csecret'], ['/a%00b'], ['/C:/x'], ['/./x'], ['/%zz']])('refuses %s', (path) => {
		expect(safeRelative(path)).toBeNull();
		expect(answerFor(path, () => true)).toEqual({ kind: 'not-found' });
	});
	it('serves files, the page for the root and unknown pages, nothing for a missing asset', () => {
		const files = new Set(['assets/app.js', 'robots.txt']);
		const has = (r: string) => files.has(r);
		expect(answerFor('/assets/app.js', has)).toEqual({ kind: 'file', path: 'assets/app.js' });
		expect(answerFor('/', has)).toEqual({ kind: 'index' });
		expect(answerFor('/index.html', has)).toEqual({ kind: 'index' });
		expect(answerFor('/en/posts/hello', has)).toEqual({ kind: 'index' });
		expect(answerFor('/en/about.html', has)).toEqual({ kind: 'index' });
		expect(answerFor('/en/v1.2', has)).toEqual({ kind: 'index' });
		expect(answerFor('/assets/gone.js', has)).toEqual({ kind: 'not-found' });
		expect(answerFor('/favicon.ico', has)).toEqual({ kind: 'not-found' });
	});
});

describe('the release assets', () => {
	it("the delivered app: website-<v>.zip on the web app's release webapp-<version>, the same name in a prerelease", () => {
		expect(zipName('1.2.3')).toBe('website-1.2.3.zip');
		expect(webappZip('1.0.0')).toEqual({ tag: 'webapp-1.0.0', name: 'website-1.0.0.zip' });
		expect(webappZip('1.0.0-pre.3')).toEqual({ tag: 'webapp-1.0.0-pre.3', name: 'website-1.0.0.zip' });
		expect(zipUrl('knifflig/osbase-cms', webappZip('1.0.0-pre.3'))).toBe('https://github.com/knifflig/osbase-cms/releases/download/webapp-1.0.0-pre.3/website-1.0.0.zip');
		expect(checksumUrl('knifflig/osbase-cms', webappZip('1.0.0'))).toBe('https://github.com/knifflig/osbase-cms/releases/download/webapp-1.0.0/website-1.0.0.zip.sha256');
	});
	it("a custom app: as in 1.1.0, website-<version>.zip on its release of the plugin's version", () => {
		expect(zipUrl('me/fork', customAppZip('1.1.0'))).toBe('https://github.com/me/fork/releases/download/1.1.0/website-1.1.0.zip');
		expect(checksumUrl('me/fork', customAppZip('1.1.1-pre.2'))).toBe('https://github.com/me/fork/releases/download/1.1.1-pre.2/website-1.1.1-pre.2.zip.sha256');
	});
	it('reads the hash of a sha256sum line', () => {
		const h = 'A'.repeat(64);
		expect(parseChecksum(`${h}  website-1.zip\n`)).toBe('a'.repeat(64));
		expect(parseChecksum(h)).toBe('a'.repeat(64));
		expect(parseChecksum('nope')).toBeNull();
		expect(parseChecksum('')).toBeNull();
		expect(toHex(new Uint8Array([0, 15, 255]).buffer)).toBe('000fff');
	});
	it('reads a stamp, and nothing from a damaged one', () => {
		expect(parseStamp('{"version":"1","sha256":"h","repo":"a/b"}')).toEqual({ version: '1', sha256: 'h', repo: 'a/b' });
		expect(parseStamp('{"version":1}')).toBeNull();
		expect(parseStamp('{')).toBeNull();
		expect(parseStamp(null)).toBeNull();
	});
	it.each([['index.html', true], ['assets/a.js', true], ['../x', false], ['a/../../x', false], ['/etc/x', false], ['a\\b', false], ['C:x', false], ['', false], ['./a', false]])('entry %s safe: %s', (name, ok) => {
		expect(safeEntry(name)).toBe(ok);
	});
	it('unpacks a build with index.html, folders left out', () => {
		const bytes = zipSync({ 'index.html': new TextEncoder().encode('<html>'), 'assets/': new Uint8Array(), 'assets/a.js': new TextEncoder().encode('x') });
		const files = unpackZip(bytes);
		expect([...files.keys()].sort()).toEqual(['assets/a.js', 'index.html']);
	});
	it('refuses a damaged zip, an unsafe entry and a zip without index.html', () => {
		expect(() => unpackZip(new Uint8Array([1, 2, 3]))).toThrow(ZipContentError);
		expect(() => unpackZip(zipSync({ 'index.html': new Uint8Array(), '../evil.js': new Uint8Array([1]) }))).toThrow(/unsafe entry/);
		expect(() => unpackZip(zipSync({ 'app/index.html': new Uint8Array() }))).toThrow(/no index.html/);
	});
	it('names the problem, and caps the unpacked size by the sizes the zip declares and the inflated ones', () => {
		const problem = (f: () => unknown) => {
			try {
				f();
			} catch (e) {
				return (e as ZipContentError).problem;
			}
			return null;
		};
		expect(problem(() => unpackZip(new Uint8Array([1, 2, 3])))).toBe('not-zip');
		expect(problem(() => unpackZip(zipSync({ 'index.html': new Uint8Array(), '../evil.js': new Uint8Array([1]) })))).toBe('unsafe-entry');
		expect(problem(() => unpackZip(zipSync({ 'app/index.html': new Uint8Array() })))).toBe('no-index');
		const ten = zipSync({ 'index.html': new Uint8Array(4), 'a.js': new Uint8Array(6) });
		expect(problem(() => unpackZip(ten, 9))).toBe('too-large');
		expect(unpackZip(ten, 10).size).toBe(2);
		expect(problem(() => checkZip(ten, 9))).toBe('too-large');
	});
	it('checkZip inflates only index.html, with the same checks', () => {
		expect(() => checkZip(zipSync({ 'index.html': new TextEncoder().encode('<html>'), 'assets/a.js': new Uint8Array([1]) }))).not.toThrow();
		expect(() => checkZip(new Uint8Array([1, 2, 3]))).toThrow(/not a zip/);
		expect(() => checkZip(zipSync({ 'index.html': new Uint8Array(), '../evil.js': new Uint8Array([1]) }))).toThrow(/unsafe entry/);
		expect(() => checkZip(zipSync({ 'app/index.html': new Uint8Array() }))).toThrow(/no index.html/);
	});
});

describe('the preview', () => {
	it('opens beside on desktop when set, always in the tab on mobile', () => {
		expect(effectivePlace('beside', false)).toBe('beside');
		expect(effectivePlace('tab', false)).toBe('tab');
		expect(effectivePlace('beside', true)).toBe('tab');
	});
	it('points the page at the folder of the build', () => {
		const html = '<!doctype html><html><head><meta charset="utf-8" /><base href="/" /><title>W</title></head></html>';
		expect(withBase(html, 'capacitor://localhost/_capacitor_file_/c/v/')).toContain('<base href="capacitor://localhost/_capacitor_file_/c/v/" />');
		expect(withBase(html, 'x/').match(/<base/g)).toHaveLength(1);
		expect(withBase('<html><head><title>W</title></head></html>', 'f/')).toBe('<html><head><base href="f/" /><title>W</title></head></html>');
		expect(withBase('<p>x</p>', 'f/')).toBe('<base href="f/" /><p>x</p>');
		expect(withBase('<head>', 'a"b/')).toBe('<head><base href="a%22b/" />');
		expect(folderOf('app://local/v/.obsidian/plugins/x/index.html?1700')).toBe('app://local/v/.obsidian/plugins/x/');
	});
	it('titles the tab with the page title without the site name', () => {
		expect(pageTitle('Pretzels – Crumb & Co')).toBe('Pretzels');
		expect(pageTitle('Pretzels - Crumb')).toBe('Pretzels');
		expect(pageTitle('Crumb & Co')).toBe('Crumb & Co');
		expect(pageTitle('')).toBe('');
	});
	it('removes every build but the current version', () => {
		const now = 10 * BUILD_KEEP_MS;
		const old = now - BUILD_KEEP_MS;
		const folders = ['1.0.1', '1.0.2', '1.0.2.new', '1.0.1.new', 'x'].map((name) => ({ name, lastUsed: old }));
		expect(staleVersions(folders, '1.0.2', now)).toEqual(['1.0.1', '1.0.1.new', 'x']);
		expect(staleVersions([], '1.0.2', now)).toEqual([]);
	});
	it('keeps what another vault used in the last 30 days and what is served right now', () => {
		const now = 10 * BUILD_KEEP_MS;
		const folders = [
			{ name: 'recent', lastUsed: now - BUILD_KEEP_MS + 1 },
			{ name: 'old', lastUsed: now - BUILD_KEEP_MS },
			{ name: 'unknown', lastUsed: null },
			{ name: 'served', lastUsed: null },
		];
		expect(staleVersions(folders, 'current', now, new Set(['served']))).toEqual(['old', 'unknown']);
		expect(parseLastUsed('1700000000000\n')).toBe(1700000000000);
		expect(parseLastUsed('soon')).toBeNull();
		expect(parseLastUsed(null)).toBeNull();
		expect(parseLastUsed('0')).toBeNull();
	});
	it('accepts only the exact route message of the app', () => {
		expect(routeMessage({ type: 'osbase-cms:route', path: '/en/x', title: 'X – Site' })).toEqual({ path: '/en/x', title: 'X – Site' });
		expect(routeMessage({ type: 'osbase-cms:route', path: '/en/x' })).toEqual({ path: '/en/x' });
		for (const bad of [null, 'x', { type: 'other', path: '/a', title: '' }, { type: 'osbase-cms:route', path: 'a', title: '' }, { type: 'osbase-cms:route', path: '/a', title: 3 }, { type: 'osbase-cms:route', path: 3, title: '' }]) {
			expect(routeMessage(bad)).toBeNull();
		}
	});
	it('refreshes the lookup on a miss at most every 15 s', () => {
		expect(mayRefresh(null, 0)).toBe(true);
		expect(mayRefresh(1000, 1000 + LOOKUP_REFRESH_MS - 1)).toBe(false);
		expect(mayRefresh(1000, 1000 + LOOKUP_REFRESH_MS)).toBe(true);
	});
	it('renews the token 60 s before it expires, at least 30 s and at most 15 min from now; polls every minute without one', () => {
		expect(tokenRefreshDelay(null, 0)).toBe(60_000);
		expect(tokenRefreshDelay(600, 0)).toBe(540_000);
		expect(tokenRefreshDelay(3600, 0)).toBe(900_000);
		expect(tokenRefreshDelay(2_000_000_000, 0)).toBe(900_000);
		expect(tokenRefreshDelay(100, 90_000)).toBe(30_000);
	});
});

describe('the note ↔ address lookup', () => {
	const rows = [
		{ file_path: 'pages/home.md', path: '/en/', lang: 'en' },
		{ file_path: 'content/posts/pretzels.md', path: '/en/posts/pretzels', lang: 'en' },
		{ file_path: 'content/posts/pretzels.md', path: '/en/posts/old', lang: 'en' },
		{ file_path: 'pages/käse.de.md', path: '/de/käse', lang: 'de' },
	];
	it('maps both ways; addresses compare as the app has them', () => {
		const paths = new NotePaths(rows);
		expect(paths.size).toBe(3);
		expect(paths.addressOf('content/posts/pretzels.md')).toBe('/en/posts/pretzels');
		expect(paths.addressOf('pages/none.md')).toBeNull();
		expect(paths.noteAt('/en')).toBe('pages/home.md');
		expect(paths.noteAt('/en/posts/pretzels/')).toBe('content/posts/pretzels.md');
		expect(paths.noteAt('/de/käse')).toBe('pages/käse.de.md');
		expect(paths.noteAt('/en/posts/old')).toBe('content/posts/pretzels.md');
		expect(paths.noteAt('/nowhere')).toBeNull();
		expect(addressKey('//en//')).toBe('/en');
		expect(new NotePaths().size).toBe(0);
	});
	it('keeps only rows of the expected shape', () => {
		expect(noteRows(null)).toEqual([]);
		expect(noteRows([null, 3, { file_path: 'a.md' }, { file_path: '', path: '/a' }, { file_path: 'a.md', path: '/a' }, { file_path: 'b.md', path: '/b', lang: 'de' }])).toEqual([
			{ file_path: 'a.md', path: '/a', lang: '' },
			{ file_path: 'b.md', path: '/b', lang: 'de' },
		]);
	});
});
