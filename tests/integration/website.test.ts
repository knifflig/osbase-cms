/**
 * The website preview's build and server: the local server (real http on 127.0.0.1, a real folder),
 * getting the build (download through the requestUrl mock, checksum, unpack onto disk, older builds
 * removed) and the settings group. The preview view and its places: ./website-preview.test.ts.
 */
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { zipSync } from 'fflate';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import { WebsiteBuildError, WebsiteServerError, WebsiteSetupError } from '../../src/core/errors';
import { DEFAULT_RELEASE_REPO } from '../../src/core/settings/defaults';
import { checksumUrl, customAppZip, MAX_WEBSITE_BYTES, webappZip, zipUrl } from '../../src/core/website/release';
import { diskStore } from '../../src/adapters/website-host';
import { isBuildFolder, startWebsiteServer, type WebsiteServer } from '../../src/adapters/website-server';
import { prepareBuild, STAMP } from '../../src/features/website/build';
import { cacheBase, websiteCacheDir } from '../../src/adapters/website-files';
import { BUILD_INFO } from '../../src/features/website/build-info';
import { WebsitePreview } from '../../src/features/website/preview';
import { expect, settle, test } from '../fixtures';
import { Platform, requested, responses } from '../mocks/obsidian';

let tmp: string;
beforeEach(() => {
	tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osbase-website-'));
});
afterEach(() => {
	fs.rmSync(tmp, { recursive: true, force: true });
});

/** A website build on disk: index.html and one asset; a secret next to it (outside). */
function dist(name = 'dist'): string {
	const dir = path.join(tmp, name);
	fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
	fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Website</title>');
	fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
	fs.writeFileSync(path.join(dir, 'robots.txt'), 'User-agent: *');
	fs.writeFileSync(path.join(tmp, 'secret.txt'), 'SECRET');
	return dir;
}

/** A raw request (the path is sent as written, not normalised). */
function get(port: number, rawPath: string, opts: { method?: string; host?: string } = {}): Promise<{ status: number; type: string; cache: string; body: string }> {
	return new Promise((resolve, reject) => {
		const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: opts.method ?? 'GET', headers: opts.host === undefined ? {} : { host: opts.host } }, (res) => {
			let body = '';
			res.on('data', (c: Buffer) => (body += c.toString()));
			res.on('end', () => resolve({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), cache: String(res.headers['cache-control'] ?? ''), body }));
		});
		req.on('error', reject);
		req.end();
	});
}

/** A free port picked by the system, for tests that need a known one. */
async function freePort(): Promise<number> {
	const s = http.createServer();
	await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
	const port = (s.address() as { port: number }).port;
	await new Promise<void>((r) => s.close(() => r()));
	return port;
}

describe('the local server', () => {
	test('serves the build with its types, the page for unknown paths, 404 for missing assets', async () => {
		const server = await startWebsiteServer(dist(), [await freePort()]);
		try {
			const page = await get(server.port, '/');
			expect(page).toMatchObject({ status: 200, type: 'text/html; charset=utf-8', cache: 'no-cache' });
			expect(page.body).toContain('<title>Website</title>');
			expect(await get(server.port, '/assets/app.js')).toMatchObject({ status: 200, type: 'text/javascript; charset=utf-8', cache: 'public, max-age=31536000, immutable', body: 'console.log(1)' });
			expect(await get(server.port, '/robots.txt')).toMatchObject({ status: 200, type: 'text/plain; charset=utf-8', cache: 'no-cache' });
			expect(await get(server.port, '/en/posts/hello?x=1')).toMatchObject({ status: 200, type: 'text/html; charset=utf-8', body: page.body });
			expect(await get(server.port, '/assets')).toMatchObject({ status: 200, body: page.body });
			expect((await get(server.port, '/assets/gone.js')).status).toBe(404);
			const head = await get(server.port, '/', { method: 'HEAD' });
			expect(head).toMatchObject({ status: 200, body: '' });
		} finally {
			await server.close();
		}
	});

	test.each([['/../secret.txt'], ['/%2e%2e/secret.txt'], ['/assets/..%2f..%2fsecret.txt'], ['/..%5csecret.txt'], ['/%2e%2e%2fsecret.txt'], ['/assets/%2e%2e/%2e%2e/secret.txt']])('never serves outside its folder: %s', async (raw) => {
		const server = await startWebsiteServer(dist(), [await freePort()]);
		try {
			const res = await get(server.port, raw);
			expect(res.body).not.toContain('SECRET');
		} finally {
			await server.close();
		}
	});

	test('answers /config.json with the app configuration, not a config.json of the build, for its own host only', async () => {
		const dir = dist();
		fs.writeFileSync(path.join(dir, 'config.json'), '{"supabaseUrl":"https://wrong.example","key":"x","site":"y"}');
		const config = { supabaseUrl: 'https://abc.supabase.co', key: 'sb_publishable_k', vaultId: '758ee6a051e2', preview: true };
		let current: typeof config | null = config;
		const server = await startWebsiteServer(dir, [await freePort()], () => current);
		try {
			const res = await get(server.port, '/config.json');
			expect(res).toMatchObject({ status: 200, type: 'application/json; charset=utf-8', cache: 'no-store' });
			expect(JSON.parse(res.body)).toEqual(config);
			expect((await get(server.port, '/config.json', { host: 'evil.example' })).status).toBe(403);
			expect((await get(server.port, '/config.json', { method: 'POST' })).status).toBe(405);
			current = null;
			expect((await get(server.port, '/config.json')).status).toBe(404);
		} finally {
			await server.close();
		}
	});

	test('answers only GET and HEAD, only for its own host, and a broken URL with 400', async () => {
		const server = await startWebsiteServer(dist(), [await freePort()]);
		try {
			expect((await get(server.port, '/', { method: 'POST' })).status).toBe(405);
			expect((await get(server.port, '/', { host: 'evil.example' })).status).toBe(403);
			expect((await get(server.port, '/', { host: `localhost:${server.port}` })).status).toBe(200);
			expect((await get(server.port, '//[', {})).status).toBe(400);
		} finally {
			await server.close();
		}
	});

	test('a page that vanished mid-request: 500, and the server keeps running', async () => {
		const dir = dist();
		const server = await startWebsiteServer(dir, [await freePort()]);
		try {
			fs.rmSync(path.join(dir, 'index.html'));
			expect((await get(server.port, '/')).status).toBe(500);
			expect((await get(server.port, '/assets/app.js')).status).toBe(200);
		} finally {
			await server.close();
		}
	});

	test('takes the next port when one is taken; fails when all are', async () => {
		const busy = http.createServer();
		const port = await freePort();
		await new Promise<void>((r) => busy.listen(port, '127.0.0.1', () => r()));
		try {
			const next = await freePort();
			const server = await startWebsiteServer(dist(), [port, next]);
			expect(server.port).toBe(next);
			await server.close();
			await expect(startWebsiteServer(dist(), [port])).rejects.toBeInstanceOf(WebsiteServerError);
			await expect(startWebsiteServer(dist(), [70000])).rejects.toBeInstanceOf(WebsiteServerError);
		} finally {
			await new Promise<void>((r) => busy.close(() => r()));
		}
	});

	test('runs on desktop only', async () => {
		Platform.isDesktopApp = false;
		await expect(startWebsiteServer(dist(), [47000])).rejects.toMatchObject({ code: 'website-node-only', context: { reason: 'node-only', detail: 'http' } });
		expect(() => isBuildFolder(tmp)).toThrow(WebsiteSetupError);
	});
});

// --- getting the build ----------------------------------------------------------------------

const VERSION = '1.2.3';
/** The web app pinned in main.js (pkg/webapp/webapp.json), and its zip on the release webapp-<version>. */
const WEBAPP = '1.0.0-pre.2';
const OWN = webappZip(WEBAPP);
const FORK = customAppZip(VERSION);
const zipBytes = (files: Record<string, string> = { 'index.html': '<title>Zipped</title>', 'assets/a.js': 'a' }) =>
	zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new TextEncoder().encode(v)])));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** The build's folder in a cache below the test's folder, as websiteCacheDir names it. */
const cacheOf = (repo: string, version: string) => path.join(tmp, 'cache', repo.replace('/', '__'), version);
/** The computer's cache store, with its folder below the test's folder. */
const store = (folder: (repo: string, version: string) => string = cacheOf) => ({ ...diskStore(), folder });
/** A plugin prerelease, which downloads the pinned build from the pinned version's own release. */
const PRE = '1.2.3-pre.1';
/** A request; the delivered app's run as the plugin prerelease PRE, a custom app's as the plugin VERSION. */
const req = (repo: string, sha256: string, webapp = WEBAPP, version = repo === DEFAULT_RELEASE_REPO ? PRE : VERSION) => ({ store: store(), version, repo, info: { webapp, sha256, devDist: '' } });

describe('getting the build', () => {
	test('downloads the pinned web app from its release webapp-<version>, checks it with the hash in main.js, unpacks it once', async () => {
		const zip = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: zip });
		const root = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip)));
		// kept under the web app's version, not the plugin's
		expect(root).toBe(cacheOf(DEFAULT_RELEASE_REPO, WEBAPP));
		expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toBe('<title>Zipped</title>');
		expect(fs.readFileSync(path.join(root, 'assets', 'a.js'), 'utf8')).toBe('a');
		expect(JSON.parse(fs.readFileSync(path.join(root, STAMP), 'utf8'))).toEqual({ version: WEBAPP, sha256: sha(zip), repo: DEFAULT_RELEASE_REPO });
		expect(requested).toEqual([`https://github.com/${DEFAULT_RELEASE_REPO}/releases/download/webapp-${WEBAPP}/website-1.0.0.zip`]);
		// the second open needs no network
		await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(requested).toHaveLength(1);
		// a plugin that pins another web app downloads that one
		const zip2 = zipBytes({ 'index.html': 'v2' });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip('1.0.0')), { status: 200, body: zip2 });
		fs.mkdirSync(`${cacheOf(DEFAULT_RELEASE_REPO, '0.9.0')}.new`, { recursive: true });
		const root2 = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip2), '1.0.0'));
		expect(requested.at(-1)).toBe(`https://github.com/${DEFAULT_RELEASE_REPO}/releases/download/webapp-1.0.0/website-1.0.0.zip`);
		// the builds no vault used for 30 days go; the one just used stays (another vault may run it)
		expect(fs.readdirSync(path.dirname(root2)).sort()).toEqual(['1.0.0', WEBAPP]);
		expect(fs.readFileSync(path.join(root2, 'index.html'), 'utf8')).toBe('v2');
		expect(fs.existsSync(path.join(root2, 'assets'))).toBe(false);
	});

	test('the same main.js: a released plugin downloads the pinned build from the web app release, a prerelease from the pin', async () => {
		const zip = zipBytes();
		const pin = '1.0.0-pre.1';
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip('1.0.0')), { status: 200, body: zip });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip(pin)), { status: 200, body: zip });
		// the release 1.1.1 with the prerelease pin: only from the release webapp-1.0.0, checked with the pinned hash
		const released = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip), pin, '1.1.1'));
		expect(requested).toEqual([`https://github.com/${DEFAULT_RELEASE_REPO}/releases/download/webapp-1.0.0/website-1.0.0.zip`]);
		// kept under the version it came from
		expect(released).toBe(cacheOf(DEFAULT_RELEASE_REPO, '1.0.0'));
		expect(JSON.parse(fs.readFileSync(path.join(released, STAMP), 'utf8'))).toEqual({ version: '1.0.0', sha256: sha(zip), repo: DEFAULT_RELEASE_REPO });
		// the prerelease 1.1.1-pre.1 of the same build: from webapp-1.0.0-pre.1
		const pre = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip), pin, '1.1.1-pre.1'));
		expect(requested.at(-1)).toBe(`https://github.com/${DEFAULT_RELEASE_REPO}/releases/download/webapp-1.0.0-pre.1/website-1.0.0.zip`);
		expect(pre).toBe(cacheOf(DEFAULT_RELEASE_REPO, pin));
		// a development build that falls back to the download takes the pin itself, as a prerelease
		fs.rmSync(path.join(tmp, 'cache'), { recursive: true, force: true });
		await prepareBuild({ ...req(DEFAULT_RELEASE_REPO, sha(zip), pin, '1.1.1'), info: { webapp: pin, sha256: sha(zip), devDist: path.join(tmp, 'none') } });
		expect(requested.at(-1)).toBe(`https://github.com/${DEFAULT_RELEASE_REPO}/releases/download/webapp-1.0.0-pre.1/website-1.0.0.zip`);
		// a plugin version that is none has no source
		await expect(prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip), pin, 'dev'))).rejects.toMatchObject({ code: 'website-download' });
	});

	test('a zip that does not match the hash is not used; the old build stays', async () => {
		const good = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: good });
		const root = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(good)));
		// main.js now expects another build of the same version (the stamp no longer matches): the download is checked
		const err = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zipBytes({ 'index.html': 'other' })))).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(WebsiteBuildError);
		expect(err).toMatchObject({ code: 'website-checksum', context: { zip: 'website-1.0.0.zip' } });
		expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toBe('<title>Zipped</title>');
	});

	test('a custom app: as in 1.1.0, the release <plugin version> of its repository, the hash from its .sha256 file', async () => {
		const zip = zipBytes();
		responses.set(zipUrl('me/fork', FORK), { status: 200, body: zip });
		responses.set(checksumUrl('me/fork', FORK), { status: 200, body: `${sha(zip)}  website-${VERSION}.zip\n` });
		// the hash in main.js is for the delivered app, not for the fork's build
		const root = await prepareBuild(req('me/fork', 'f'.repeat(64)));
		expect(root).toBe(cacheOf('me/fork', VERSION));
		expect(requested).toEqual([
			`https://github.com/me/fork/releases/download/${VERSION}/website-${VERSION}.zip.sha256`,
			`https://github.com/me/fork/releases/download/${VERSION}/website-${VERSION}.zip`,
		]);
		// the stamp says it: no network the next time
		await prepareBuild(req('me/fork', 'f'.repeat(64)));
		expect(requested).toHaveLength(2);
	});

	test('a build without a pinned web app can not get the delivered app (esbuild always pins one)', async () => {
		await expect(prepareBuild(req(DEFAULT_RELEASE_REPO, '', ''))).rejects.toMatchObject({ code: 'website-download', context: { url: 'no web app pinned in this build' } });
		expect(requested).toEqual([]);
	});

	test('a missing or unreadable .sha256 file, a missing zip, no network', async () => {
		await expect(prepareBuild(req('me/fork', ''))).rejects.toMatchObject({ code: 'website-download' });
		responses.set(checksumUrl('me/fork', FORK), { status: 200, body: 'not a hash' });
		await expect(prepareBuild(req('me/fork', ''))).rejects.toMatchObject({ code: 'website-checksum' });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 404, body: 'Not Found' });
		const err = await prepareBuild(req(DEFAULT_RELEASE_REPO, 'a'.repeat(64))).catch((e: unknown) => e);
		expect(err).toMatchObject({ code: 'website-download', context: { url: `${zipUrl(DEFAULT_RELEASE_REPO, OWN)} (HTTP 404)` } });
		expect((err as WebsiteBuildError).userMessage).toContain('Check your internet connection');
	});

	test('a zip without index.html or a folder that is not writable: nothing unpacked', async () => {
		const bad = zipBytes({ 'other.html': 'x' });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: bad });
		// what is wrong is the zip, not the folder
		await expect(prepareBuild(req(DEFAULT_RELEASE_REPO, sha(bad)))).rejects.toMatchObject({ code: 'website-no-index' });
		const good = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: good });
		// a file where the cache's folder should be: nothing can be written below it
		fs.writeFileSync(path.join(tmp, 'blocker'), '');
		const blocked = { ...req(DEFAULT_RELEASE_REPO, sha(good)), store: store(() => path.join(tmp, 'blocker', 'website')) };
		await expect(prepareBuild(blocked)).rejects.toMatchObject({ code: 'website-unpack' });
		expect(fs.existsSync(cacheOf(DEFAULT_RELEASE_REPO, WEBAPP))).toBe(false);
	});

	test('a zip over 100 MB unpacked or downloaded: refused, nothing unpacked', { timeout: 30_000 }, async () => {
		const bomb = zipSync({ 'index.html': new TextEncoder().encode('x'), 'big.bin': new Uint8Array(MAX_WEBSITE_BYTES) }, { level: 1 });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: bomb });
		await expect(prepareBuild(req(DEFAULT_RELEASE_REPO, sha(bomb)))).rejects.toMatchObject({ code: 'website-too-large' });
		const huge = new Uint8Array(MAX_WEBSITE_BYTES + 1);
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: huge });
		await expect(prepareBuild(req(DEFAULT_RELEASE_REPO, sha(huge)))).rejects.toMatchObject({ code: 'website-too-large' });
		expect(fs.existsSync(cacheOf(DEFAULT_RELEASE_REPO, WEBAPP))).toBe(false);
	});

	test('a damaged stamp counts as none: the build is downloaded again', async () => {
		const zip = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: zip });
		const root = await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip)));
		fs.writeFileSync(path.join(root, STAMP), '{');
		await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(requested).toHaveLength(2);
		// unreadable (a folder in its place) is the same
		fs.rmSync(path.join(root, STAMP));
		fs.mkdirSync(path.join(root, STAMP));
		await prepareBuild(req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(requested).toHaveLength(3);
	});

	test("the build lives outside the vault, in the computer's cache folder (never synced by SupaBase Jump)", () => {
		const join = (...p: string[]) => p.join('/');
		expect(cacheBase('linux', {}, '/home/me', join)).toBe('/home/me/.cache');
		expect(cacheBase('linux', { XDG_CACHE_HOME: '/xdg' }, '/home/me', join)).toBe('/xdg');
		expect(cacheBase('linux', { XDG_CACHE_HOME: '' }, '/home/me', join)).toBe('/home/me/.cache');
		expect(cacheBase('darwin', {}, '/Users/me', join)).toBe('/Users/me/Library/Caches');
		expect(cacheBase('win32', { LOCALAPPDATA: 'C:/L' }, 'C:/me', join)).toBe('C:/L');
		expect(cacheBase('win32', {}, 'C:/me', join)).toBe('C:/me/AppData/Local');
		const dir = websiteCacheDir('me/fork', '1.2.3');
		expect(dir.endsWith(path.join('osbase-cms', 'website', 'me__fork', '1.2.3'))).toBe(true);
		expect(dir.startsWith(cacheBase(process.platform, process.env, os.homedir(), path.join))).toBe(true);
	});

	test('on mobile the computer\'s cache folder is not used', () => {
		Platform.isDesktopApp = false;
		expect(() => websiteCacheDir(DEFAULT_RELEASE_REPO, VERSION)).toThrow(WebsiteSetupError);
	});

	test("a development build uses the checkout's webapp/dist, then website-dev/, then the pinned web app: never a build command", async () => {
		const dir = dist();
		const zip = zipBytes();
		const info = (devDist: string) => ({ webapp: WEBAPP, sha256: sha(zip), devDist });
		expect(await prepareBuild({ ...req(DEFAULT_RELEASE_REPO, ''), info: info(dir) })).toBe(dir);
		expect(requested).toEqual([]);
		// synced to another computer: its webapp/dist is not there, website-dev/ is
		const files = new Map([['index.html', new TextEncoder().encode('<title>Dev</title>')]]);
		const elsewhere = { ...req(DEFAULT_RELEASE_REPO, ''), info: info(path.join(tmp, 'none')) };
		const fromDev = await prepareBuild({ ...elsewhere, dev: { folder: '.obsidian/plugins/osbase-cms/website-dev', read: async () => files } });
		expect(fs.readFileSync(path.join(fromDev, 'index.html'), 'utf8')).toBe('<title>Dev</title>');
		expect(requested).toEqual([]);
		// neither: the pinned web app, as in a release build
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, OWN), { status: 200, body: zip });
		const released = await prepareBuild({ ...elsewhere, dev: { folder: 'w', read: async () => null } });
		expect(released).toBe(cacheOf(DEFAULT_RELEASE_REPO, WEBAPP));
		expect(requested).toEqual([zipUrl(DEFAULT_RELEASE_REPO, OWN)]);
	});

	test('no website setup message asks the user to build or run anything', () => {
		for (const e of [new WebsiteSetupError('node-only', 'fs'), new WebsiteSetupError('supabase')]) {
			expect(e.userMessage).not.toMatch(/npm|scripts\/|app\/dist|session\.sh/);
		}
		// SupaBase Jump's settings call the key Anon key
		expect(new WebsiteSetupError('supabase').message).toBe('SupaBase Jump has no Supabase URL, Anon key or vault ID.');
	});

	test('outside esbuild there is no build information', () => {
		expect(BUILD_INFO).toEqual({ webapp: '', sha256: '', devDist: '' });
	});
});

test('the settings show the Publishing page', ({ plugin }) => {
	const tab = (plugin as unknown as { settingTabs: Array<{ getSettingDefinitions: () => unknown[] }> }).settingTabs[0]!;
	const text = JSON.stringify(tab.getSettingDefinitions(), (_k, v: unknown) => (typeof v === 'function' ? undefined : v));
	expect(text).toContain('"name":"Publishing"');
	expect(text).not.toContain('Preview in Obsidian');
	expect(text).toContain('Chosen when you first show the website.');
	expect(text).toContain('Live update');
	expect(text).toContain('"name":"Theme"');
	expect(text).not.toContain('publishable key');
	// a fork's website runs as it is: its checksum shows the download is whole, not who made it
	expect(text).toContain('Use only an app you trust');
	expect(text).toContain('not who made it');
	plugin.settings.website.port = 47123;
	expect(JSON.stringify(tab.getSettingDefinitions(), (_k, v: unknown) => (typeof v === 'function' ? undefined : v))).toContain('http://127.0.0.1:47123');
});

test('a custom app is owner/name or empty', ({ plugin }) => {
	const tab = (plugin as unknown as { settingTabs: Array<{ getSettingDefinitions: () => unknown[] }> }).settingTabs[0]!;
	const find = (items: unknown[]): { control?: { key?: string; validate?: (v: string) => string | undefined } } | undefined => {
		for (const i of items as Array<{ items?: unknown[]; control?: { key?: string } }>) {
			if (i.control?.key === 'website.app') return i;
			const inner = i.items === undefined ? undefined : find(i.items);
			if (inner !== undefined) return inner;
		}
		return undefined;
	};
	const validate = find(tab.getSettingDefinitions())!.control!.validate!;
	expect(validate('me/fork')).toBeUndefined();
	expect(validate('')).toBeUndefined();
	expect(validate('just-a-name')).toContain('owner/name');
});

test('an error of the running server is logged, not thrown', async ({ fileLog }) => {
	const cjsHttp = createRequire(import.meta.url)('http') as typeof http;
	const made: http.Server[] = [];
	const spy = vi.spyOn(cjsHttp, 'createServer').mockImplementation(((...args: Parameters<typeof http.createServer>) => {
		spy.mockRestore();
		const s = cjsHttp.createServer(...args);
		made.push(s);
		return s;
	}) as typeof http.createServer);
	const server = await startWebsiteServer(dist(), [await freePort()]);
	try {
		expect(() => made[0]!.emit('error', Object.assign(new Error('socket broke'), { code: 'ECONNRESET' }))).not.toThrow();
		const records = await fileLog();
		expect(records.some((r) => r.level === 'warning' && r.message.includes('socket broke'))).toBe(true);
	} finally {
		await server.close();
	}
});
