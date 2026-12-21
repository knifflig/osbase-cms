/**
 * "Open website": the local server (real http on 127.0.0.1, a real folder), getting the build
 * (download through the requestUrl mock, checksum, unpack onto disk) and the command with its errors.
 */
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe } from 'vitest';
import { WebsiteBuildError, WebsiteServerError, WebsiteSetupError } from '../../src/core/errors';
import { DEFAULT_RELEASE_REPO } from '../../src/core/settings/defaults';
import { checksumUrl, zipUrl } from '../../src/core/website/release';
import { webviewerState, webviewerUrl } from '../../src/adapters/webviewer';
import { isBuildFolder, startWebsiteServer, type WebsiteServer } from '../../src/adapters/website-server';
import { prepareBuild, STAMP } from '../../src/features/website/build';
import { BUILD_INFO } from '../../src/features/website/build-info';
import { WebsitePreview } from '../../src/features/website/preview';
import { fromBase64url } from '../../src/core/website/url';
import { expect, settle, test } from '../fixtures';
import { FileSystemAdapter, type MockApp, Notice, Platform, requested, responses, StateView, type WorkspaceLeaf } from '../mocks/obsidian';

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
		await expect(startWebsiteServer(dist(), [47000])).rejects.toMatchObject({ code: 'website-mobile' });
		expect(() => isBuildFolder(tmp)).toThrow(WebsiteSetupError);
	});
});

// --- getting the build ----------------------------------------------------------------------

const VERSION = '1.2.3';
const zipBytes = (files: Record<string, string> = { 'index.html': '<title>Zipped</title>', 'assets/a.js': 'a' }) =>
	zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new TextEncoder().encode(v)])));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function diskVault(app: MockApp): FileSystemAdapter {
	const adapter = new FileSystemAdapter(path.join(tmp, 'vault'));
	fs.mkdirSync(path.join(adapter.basePath, '.obsidian', 'plugins', 'osbase-cms'), { recursive: true });
	(app.vault as unknown as { adapter: unknown }).adapter = adapter;
	return adapter;
}

const PLUGIN_DIR = '.obsidian/plugins/osbase-cms';
const req = (repo: string, sha256: string, version = VERSION) => ({ pluginDir: PLUGIN_DIR, version, repo, info: { sha256, devDist: '' } });

describe('getting the build', () => {
	test('downloads the zip of its version, checks it with the hash in main.js, unpacks it once', async ({ app }) => {
		const adapter = diskVault(app);
		const zip = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, VERSION), { status: 200, body: zip });
		const root = await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(root).toBe(path.join(adapter.basePath, PLUGIN_DIR, 'website'));
		expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toBe('<title>Zipped</title>');
		expect(fs.readFileSync(path.join(root, 'assets', 'a.js'), 'utf8')).toBe('a');
		expect(JSON.parse(fs.readFileSync(path.join(root, STAMP), 'utf8'))).toEqual({ version: VERSION, sha256: sha(zip), repo: DEFAULT_RELEASE_REPO });
		expect(requested).toEqual([zipUrl(DEFAULT_RELEASE_REPO, VERSION)]);
		// the second open needs no network
		await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(requested).toHaveLength(1);
		// a new plugin version downloads its own build
		const zip2 = zipBytes({ 'index.html': 'v2' });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, '1.2.4'), { status: 200, body: zip2 });
		await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(zip2), '1.2.4'));
		expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toBe('v2');
		expect(fs.existsSync(path.join(root, 'assets'))).toBe(false);
	});

	test('a zip that does not match the hash is not used; the old build stays', async ({ app }) => {
		diskVault(app);
		const good = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, VERSION), { status: 200, body: good });
		const root = await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(good)));
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, '9.9.9'), { status: 200, body: zipBytes({ 'index.html': 'evil' }) });
		const err = await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(good), '9.9.9')).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(WebsiteBuildError);
		expect(err).toMatchObject({ code: 'website-checksum' });
		expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toBe('<title>Zipped</title>');
	});

	test('another repository: the hash comes from its .sha256 file', async ({ app }) => {
		diskVault(app);
		const zip = zipBytes();
		responses.set(zipUrl('me/fork', VERSION), { status: 200, body: zip });
		responses.set(checksumUrl('me/fork', VERSION), { status: 200, body: `${sha(zip)}  website-${VERSION}.zip\n` });
		// the hash in main.js is for the plugin's own repository, not for the fork's build
		await prepareBuild(app as never, req('me/fork', 'f'.repeat(64)));
		expect(requested).toEqual([checksumUrl('me/fork', VERSION), zipUrl('me/fork', VERSION)]);
		// the stamp says it: no network the next time
		await prepareBuild(app as never, req('me/fork', 'f'.repeat(64)));
		expect(requested).toHaveLength(2);
	});

	test('a missing or unreadable .sha256 file, a missing zip, no network', async ({ app }) => {
		diskVault(app);
		await expect(prepareBuild(app as never, req('me/fork', ''))).rejects.toMatchObject({ code: 'website-download' });
		responses.set(checksumUrl('me/fork', VERSION), { status: 200, body: 'not a hash' });
		await expect(prepareBuild(app as never, req('me/fork', ''))).rejects.toMatchObject({ code: 'website-checksum' });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, VERSION), { status: 404, body: 'Not Found' });
		const err = await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, 'a'.repeat(64))).catch((e: unknown) => e);
		expect(err).toMatchObject({ code: 'website-download', context: { url: `${zipUrl(DEFAULT_RELEASE_REPO, VERSION)} (HTTP 404)` } });
		expect((err as WebsiteBuildError).userMessage).toContain('Check your internet connection');
	});

	test('a zip without index.html or a folder that is not writable: nothing unpacked', async ({ app }) => {
		const adapter = diskVault(app);
		const bad = zipBytes({ 'other.html': 'x' });
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, VERSION), { status: 200, body: bad });
		await expect(prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(bad)))).rejects.toMatchObject({ code: 'website-unpack' });
		const good = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, VERSION), { status: 200, body: good });
		adapter.failing.add(`${PLUGIN_DIR}/website.new`);
		await expect(prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(good)))).rejects.toMatchObject({ code: 'website-unpack' });
		expect(fs.existsSync(path.join(adapter.basePath, PLUGIN_DIR, 'website'))).toBe(false);
	});

	test('a damaged stamp counts as none: the build is downloaded again', async ({ app }) => {
		diskVault(app);
		const zip = zipBytes();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, VERSION), { status: 200, body: zip });
		const root = await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(zip)));
		fs.writeFileSync(path.join(root, STAMP), '{');
		await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(requested).toHaveLength(2);
		// unreadable (a folder in its place) is the same
		fs.rmSync(path.join(root, STAMP));
		fs.mkdirSync(path.join(root, STAMP));
		await prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, sha(zip)));
		expect(requested).toHaveLength(3);
	});

	test('a vault that is no folder on disk (mobile) has no place for it', async ({ app }) => {
		await expect(prepareBuild(app as never, req(DEFAULT_RELEASE_REPO, ''))).rejects.toMatchObject({ code: 'website-mobile' });
	});

	test("a development build uses the checkout's app/dist, and says how to build it when missing", async ({ app }) => {
		const dir = dist();
		expect(await prepareBuild(app as never, { ...req(DEFAULT_RELEASE_REPO, ''), info: { sha256: '', devDist: dir } })).toBe(dir);
		const err = await prepareBuild(app as never, { ...req(DEFAULT_RELEASE_REPO, ''), info: { sha256: '', devDist: path.join(tmp, 'none') } }).catch((e: unknown) => e);
		expect(err).toMatchObject({ code: 'website-dev-build' });
		expect((err as WebsiteSetupError).userMessage).toContain('npm run build');
		expect(requested).toEqual([]);
	});

	test('outside esbuild there is no build information', () => {
		expect(BUILD_INFO).toEqual({ sha256: '', devDist: '' });
	});
});

// --- the command ----------------------------------------------------------------------------

const JUMP = { settings: { supabaseUrl: 'https://abc.supabase.co/', vaultId: 'Crumb & Co' } };

function webviewers(app: MockApp): WorkspaceLeaf[] {
	return app.workspace.getLeavesOfType('webviewer');
}

describe('Open website', () => {
	test('is a command and a ribbon button', ({ plugin }) => {
		const p = plugin as unknown as { ribbon: Array<{ icon: string; title: string }> };
		expect(p.ribbon).toEqual([expect.objectContaining({ icon: 'globe', title: 'Open website' })]);
	});

	test('says what is missing, in order: desktop, key, SupaBase Jump, Web viewer', async ({ app, plugin, run }) => {
		Platform.isDesktopApp = false;
		await run('open-website');
		expect(Notice.shown.at(-1)).toBe('Opening the website is not available on mobile yet. Open it on your computer.');
		Platform.isDesktopApp = true;
		await run('open-website');
		expect(Notice.shown.at(-1)).toContain('Set the publishable key');
		plugin.settings.website.publishableKey = 'sb_publishable_k';
		await run('open-website');
		expect(Notice.shown.at(-1)).toContain('Install SupaBase Jump and finish its setup');
		app.enablePlugin('supabase-jump', '1.2.5', { settings: { supabaseUrl: 'https://abc.supabase.co' } });
		await run('open-website');
		expect(Notice.shown.at(-1)).toContain('Install SupaBase Jump and finish its setup');
		app.enablePlugin('supabase-jump', '1.2.5', JUMP);
		app.webviewerOn = false;
		await run('open-website');
		expect(Notice.shown.at(-1)).toBe('The website opens in Web viewer. Turn it on in Settings → Core plugins → Web viewer, then try again.');
		expect(webviewers(app)).toEqual([]);
	});

	test('opens a Web viewer tab on the local server with the configuration in the fragment; keeps the port', async ({ app, plugin, run }) => {
		app.enablePlugin('supabase-jump', '1.2.5', JUMP);
		plugin.settings.website.publishableKey = 'sb_publishable_k';
		plugin.website = new WebsitePreview(plugin, { sha256: '', devDist: dist() });
		await run('open-website');
		expect(Notice.shown).toEqual([]);
		const leaves = webviewers(app);
		expect(leaves).toHaveLength(1);
		const url = webviewerUrl(leaves[0] as never)!;
		const port = plugin.website.port!;
		expect(url.startsWith(`http://127.0.0.1:${port}/en/#cms=`)).toBe(true);
		expect(JSON.parse(fromBase64url(url.split('#cms=')[1]!))).toEqual({ supabaseUrl: 'https://abc.supabase.co', key: 'sb_publishable_k', site: 'crumb-co', preview: true });
		expect((leaves[0]!.view as StateView).getState()).toMatchObject({ navigate: true });
		expect((await get(port, '/en/')).body).toContain('<title>Website</title>');
		// the port is kept, in the saved settings too
		expect(plugin.settings.website.port).toBe(port);
		expect((plugin as unknown as { data: { website: { port: number } } }).data.website.port).toBe(port);

		// again: the tab is brought forward, the server keeps running
		const p = plugin as unknown as { ribbon: Array<{ cb: () => unknown }> };
		p.ribbon[0]!.cb();
		await settle();
		expect(webviewers(app)).toHaveLength(1);
		expect(app.workspace.revealed).toEqual([leaves[0]]);
		expect(plugin.website.port).toBe(port);

		// unload stops the server
		plugin.unload();
		await settle();
		await expect(get(port, '/')).rejects.toThrow();
	});

	test('a new build folder restarts the server; the port stays', async ({ app, plugin }) => {
		app.enablePlugin('supabase-jump', '1.2.5', JUMP);
		plugin.settings.website.publishableKey = 'k';
		const started: Array<{ root: string; ports: readonly number[] }> = [];
		const closed: string[] = [];
		const start = async (root: string, ports: readonly number[]): Promise<WebsiteServer> => {
			started.push({ root, ports });
			return { port: ports[0]!, root, close: async () => void closed.push(root) };
		};
		const info = { sha256: '', devDist: dist('a') };
		plugin.website = new WebsitePreview(plugin, info, start);
		await plugin.website.open();
		info.devDist = dist('b');
		await plugin.website.open();
		expect(started.map((s) => path.basename(s.root))).toEqual(['a', 'b']);
		expect(closed.map((r) => path.basename(r))).toEqual(['a']);
		expect(started[1]!.ports[0]).toBe(started[0]!.ports[0]);
		await plugin.website.stop();
		await plugin.website.stop();
		expect(closed).toHaveLength(2);
	});

	test('a Web viewer that does not open (no core plugin registry, unknown view): the tab is closed again', async ({ app, plugin, run }) => {
		app.enablePlugin('supabase-jump', '1.2.5', JUMP);
		plugin.settings.website.publishableKey = 'k';
		plugin.website = new WebsitePreview(plugin, { sha256: '', devDist: dist() });
		app.internalPlugins = undefined;
		app.workspace.viewTypes.clear();
		await run('open-website');
		expect(Notice.shown.at(-1)).toContain('Turn it on in Settings → Core plugins → Web viewer');
		expect(app.workspace.leaves).toEqual([]);
		await plugin.website.stop();
	});
});

describe('the Web viewer adapter', () => {
	test('reads whether the core plugin is on, and degrades when it can not tell', ({ app }) => {
		expect(webviewerState(app as never)).toBe('on');
		app.webviewerOn = false;
		expect(webviewerState(app as never)).toBe('off');
		app.internalPlugins = { getPluginById: () => null };
		expect(webviewerState(app as never)).toBe('off');
		app.internalPlugins = { getPluginById: () => ({}) as never };
		expect(webviewerState(app as never)).toBe('unknown');
		app.internalPlugins = {};
		expect(webviewerState(app as never)).toBe('unknown');
	});

	test('reads the URL of Web viewer tabs only', async ({ app }) => {
		const leaf = app.workspace.getLeaf('tab');
		await leaf.setViewState({ type: 'webviewer', state: { title: 'x' } });
		expect(webviewerUrl(leaf as never)).toBeNull();
		app.workspace.viewTypes.add('markdown');
		await leaf.setViewState({ type: 'markdown', state: { url: 'http://x' } });
		expect(webviewerUrl(leaf as never)).toBeNull();
	});
});

test('the settings show the website group', ({ plugin }) => {
	const tab = (plugin as unknown as { settingTabs: Array<{ getSettingDefinitions: () => unknown[] }> }).settingTabs[0]!;
	const text = JSON.stringify(tab.getSettingDefinitions(), (_k, v: unknown) => (typeof v === 'function' ? undefined : v));
	expect(text).toContain('Preview in Obsidian');
	expect(text).toContain('Chosen when you first open the website.');
	plugin.settings.website.port = 47123;
	expect(JSON.stringify(tab.getSettingDefinitions(), (_k, v: unknown) => (typeof v === 'function' ? undefined : v))).toContain('http://127.0.0.1:47123');
});

test('the release repository must be owner/name', ({ plugin }) => {
	const tab = (plugin as unknown as { settingTabs: Array<{ getSettingDefinitions: () => unknown[] }> }).settingTabs[0]!;
	const find = (items: unknown[]): { control?: { key?: string; validate?: (v: string) => string | undefined } } | undefined => {
		for (const i of items as Array<{ items?: unknown[]; control?: { key?: string } }>) {
			if (i.control?.key === 'website.releaseRepo') return i;
			const inner = i.items === undefined ? undefined : find(i.items);
			if (inner !== undefined) return inner;
		}
		return undefined;
	};
	const validate = find(tab.getSettingDefinitions())!.control!.validate!;
	expect(validate('me/fork')).toBeUndefined();
	expect(validate('just-a-name')).toContain('owner/name');
});
