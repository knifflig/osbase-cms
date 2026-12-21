import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { answerFor, extensionOf, mimeOf, safeRelative } from '../../../src/core/website/files';
import { defaultPort, PORT_RANGE, portCandidates } from '../../../src/core/website/port';
import { checksumUrl, parseChecksum, parseStamp, safeEntry, toHex, unpackZip, ZipContentError, zipName, zipUrl } from '../../../src/core/website/release';
import { base64url, fromBase64url, homePath, localOrigin, previewUrl, siteKey } from '../../../src/core/website/url';

describe('the preview URL', () => {
	it('base64url has no padding or +/ and survives any text', () => {
		const text = '{"a":"ä€😀?>>"}';
		const code = base64url(text);
		expect(code).not.toMatch(/[+/=]/);
		expect(fromBase64url(code)).toBe(text);
	});
	it('carries the app configuration in the fragment, as app/src/cms/contract.ts reads it', () => {
		const config = { supabaseUrl: 'https://x.supabase.co', key: 'sb_publishable_k', site: 'crumb', preview: true };
		const url = previewUrl(47001, '/en/', config);
		expect(url.startsWith('http://127.0.0.1:47001/en/#cms=')).toBe(true);
		expect(JSON.parse(fromBase64url(url.split('#cms=')[1]!))).toEqual(config);
		expect(localOrigin(5)).toBe('http://127.0.0.1:5');
	});
	it('opens the main language home: /<code>/ when every address has its language, else /', () => {
		expect(homePath(DEFAULT_SETTINGS)).toBe('/en/');
		expect(homePath({ ...DEFAULT_SETTINGS, site: { ...DEFAULT_SETTINGS.site, languagePrefix: 'others' } })).toBe('/');
		expect(homePath({ ...DEFAULT_SETTINGS, site: { ...DEFAULT_SETTINGS.site, languages: [] } })).toBe('/');
	});
	it('names the site as cms.register_site does without a key: the slug of the vault id', () => {
		expect(siteKey('Crumb & Co')).toBe('crumb-co');
		expect(siteKey('crumb-web-plugin-b636')).toBe('crumb-web-plugin-b636');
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
	it('are named after the version, in the release of that version', () => {
		expect(zipName('1.2.3')).toBe('website-1.2.3.zip');
		expect(zipUrl('me/fork', '1.2.3')).toBe('https://github.com/me/fork/releases/download/1.2.3/website-1.2.3.zip');
		expect(checksumUrl('me/fork', '1.2.3')).toBe('https://github.com/me/fork/releases/download/1.2.3/website-1.2.3.zip.sha256');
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
});
