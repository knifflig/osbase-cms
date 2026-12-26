/**
 * The website preview: its configuration from SupaBase Jump (key, sign-in token and its renewal), the
 * note ↔ address lookup, where the build is kept on mobile (Capacitor's cache, the plugin's folder),
 * and the view with its places (beside, the tab, Edit note, Open website) driven through the commands.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { resolveObjectURL } from 'node:buffer';
import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import { getJumpStatus, jumpAccessToken, readApiVersion, readNotePaths } from '../../src/adapters/jump';
import { buildStore, capacitorStore, diskStore, probeIsolation, type ProbeHost, readVaultFolder, toBase64, vaultStore } from '../../src/adapters/website-host';
import { startWebsiteServer, type WebsiteServer } from '../../src/adapters/website-server';
import { DEFAULT_RELEASE_REPO, DEFAULT_SETTINGS } from '../../src/core/settings/defaults';
import { webappZip, zipUrl } from '../../src/core/website/release';
import { fromBase64url } from '../../src/core/website/url';
import { prepareBuild } from '../../src/features/website/build';
import { LOOKUP_FAILED, WebsitePreview } from '../../src/features/website/preview';
import { REQUIRED_API } from '../../src/features/website/setup-steps';
import { FRAME_SANDBOX, OPAQUE_SANDBOX } from '../../src/core/website/preview';
import { BESIDE_CLASS, WEBSITE_VIEW, WebsiteView } from '../../src/ui/views/website';
import { WebsitePlaces } from '../../src/ui/website';
import OsbaseCmsPlugin from '../../src/main';
import { expect, MANIFEST, settle, test } from '../fixtures';
import { opened, openTargets } from '../setup';
import { DeferredView, type El, MarkdownView, type MockApp, Notice, Platform, requested, responses, type TFile, type WorkspaceLeaf } from '../mocks/obsidian';

let tmp: string;
beforeEach(() => {
	tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osbase-preview-'));
});
afterEach(() => {
	fs.rmSync(tmp, { recursive: true, force: true });
	delete (globalThis as { Capacitor?: unknown }).Capacitor;
	vi.useRealTimers();
});

function dist(): string {
	const dir = path.join(tmp, 'dist');
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, 'index.html'), '<html><head><base href="/" /><title>Website</title></head></html>');
	return dir;
}

const ROWS = [
	{ file_path: 'pages/home.md', path: '/en/', lang: 'en' },
	{ file_path: 'content/posts/pretzels.md', path: '/en/posts/pretzels', lang: 'en' },
	{ file_path: 'content/posts/bread.md', path: '/en/posts/bread', lang: 'en' },
];

/** A stand-in for SupaBase Jump: its settings and its signed-in client. */
/** What cms_shell answers for a set-up site (supabase/versions/cms.vN.sql). */
export const SHELL = { sites: [{ site: 'Crumb & Co', lang: 'en', main: true, home_path: '/en/' }], menus: [], theme_css: '', live: false, api_version: REQUIRED_API };

/** The names a database of API `version` takes in an rpc call for the vault id (src/core/website/api.ts). */
function argsFor(version: unknown, vaultId: unknown): Record<string, unknown> {
	return typeof version === 'string' && Number.parseInt(version, 10) >= 3 ? { p_vault_id: vaultId } : { p_site: vaultId };
}

function jump(o: { token?: string | null; expires?: number; rows?: unknown; rpcError?: unknown; signedIn?: boolean; shell?: { data: unknown; error: unknown }; api?: { data: unknown; error: unknown } } = {}) {
	const state = {
		token: o.token === undefined ? 'tok-1' : o.token,
		expires: o.expires ?? 2_000_000_000,
		rows: o.rows ?? ROWS,
		rpcError: o.rpcError ?? null,
		rpcCalls: 0,
		sessionCalls: 0,
		shell: o.shell ?? { data: SHELL as unknown, error: null as unknown },
		shellCalls: 0,
		api: o.api ?? { data: '2.5' as unknown, error: null as unknown },
		apiCalls: 0,
		/** The arguments of every cms_shell and cms_note_paths call. */
		args: [] as Record<string, unknown>[],
	};
	// a call with the other API's names finds no function, as PostgREST answers it
	const wrongNames = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
	const client = {
		auth: {
			getSession: async () => {
				state.sessionCalls++;
				return { data: { session: state.token === null ? null : { access_token: state.token, expires_at: state.expires, refresh_token: 'never-read' } }, error: null };
			},
		},
		rpc: async (fn: string, args: Record<string, unknown>) => {
			if (fn === 'cms_api_version') {
				state.apiCalls++;
				expect(args).toEqual({});
				return state.api;
			}
			const names = JSON.stringify(args) === JSON.stringify(argsFor(state.api.data, instance.settings.vaultId));
			if (fn === 'cms_shell') {
				state.shellCalls++;
				state.args.push(args);
				return names ? state.shell : wrongNames;
			}
			state.rpcCalls++;
			expect(fn).toBe('cms_note_paths');
			state.args.push(args);
			if (!names) return wrongNames;
			return state.rpcError === null ? { data: state.rows, error: null } : { data: null, error: state.rpcError };
		},
	};
	const instance = {
		settings: { supabaseUrl: 'https://abc.supabase.co/', supabaseAnonKey: 'sb_publishable_k', vaultId: 'Crumb & Co' },
		connection: { client: o.signedIn === false ? null : client },
	};
	return { instance, state };
}

async function notes(app: MockApp): Promise<{ home: TFile; pretzels: TFile; bread: TFile; other: TFile }> {
	return {
		home: await app.note('pages/home.md'),
		pretzels: await app.note('content/posts/pretzels.md'),
		bread: await app.note('content/posts/bread.md'),
		other: await app.note('content/posts/unknown.md', { date: '2026-01-01' }),
	};
}

/** A note open in a tab (the leaf a click on the globe or a command acts on). */
async function openNote(app: MockApp, file: TFile): Promise<WorkspaceLeaf> {
	const leaf = app.workspace.getLeaf('tab');
	await leaf.openFile(file);
	app.workspace.setActiveLeaf(leaf);
	return leaf;
}

/** The plugin with a fake local server (no sockets) on the test's build. */
function fakeServer(plugin: OsbaseCmsPlugin): { started: string[]; config: () => unknown } {
	const started: string[] = [];
	let source: () => unknown = () => null;
	plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() }, async (root, ports, config) => {
		started.push(root);
		source = config;
		return { port: ports[0]!, root, close: async () => undefined };
	});
	return { started, config: () => source() };
}

function previews(app: MockApp): WebsiteView[] {
	return app.workspace.getLeavesOfType(WEBSITE_VIEW).map((l) => l.view as unknown as WebsiteView);
}

function frameOf(view: WebsiteView): El {
	const frame = (view.contentEl as unknown as El).find((e) => e.tag === 'iframe');
	if (frame === null) throw new Error('no frame');
	return frame;
}

/** Where the frame was sent last with location.replace (no history entry); its first src before that. */
function shown(frame: El): string {
	const replaced = (frame.contentWindow as { location: { replaced: string[] } }).location.replaced;
	return replaced.at(-1) ?? frame.src;
}

/** A probe that found the website runs in an opaque frame. */
async function probeOk(): Promise<{ isolated: boolean; reason: string }> {
	return { isolated: true, reason: 'the probe ran' };
}

/** A phone's build store with a build in place (the plugin's folder). */
function phoneStore(app: MockApp) {
	const stamp = JSON.stringify({ version: MANIFEST.version, sha256: '', repo: DEFAULT_RELEASE_REPO });
	return () => ({ ...vaultStore(app as never, MANIFEST.dir), folder: () => 'b', readText: async (f: string) => (f.endsWith('.release.json') ? stamp : '<head></head>'), hasIndex: async () => true, markUsed: async () => undefined, folderUrl: async () => 'app://b/' });
}

/** A message to the window, as the frame's window posts it (only source and data matter). */
function post(frame: El | null, data: unknown): void {
	window.dispatchEvent(Object.assign(new Event('message'), { source: frame?.contentWindow ?? {}, data }));
}

/** Every text of a preview's content (what is still in it: the mock keeps removed elements, flagged). */
function text(view: WebsiteView): string {
	const walk = (e: El): string[] => (e.removed ? [] : [e.text, ...e.children.flatMap(walk)].filter((t) => t !== ''));
	return walk(view.contentEl as unknown as El).join(' ');
}

/** A header button of a preview. */
function actionOf(view: WebsiteView, title: string): El {
	return (view as unknown as { actions: El[] }).actions.find((a) => a.attrs['title'] === title)!;
}

/** The fragment of a frame URL: address and configuration. */
function parse(url: string): { base: string; address: string; config: Record<string, unknown> } {
	const [base, fragment] = [url.slice(0, url.indexOf('#')), url.slice(url.indexOf('#'))];
	const m = /&cms=([\w-]+)$/.exec(fragment)!;
	return { base, address: fragment.slice(1, m.index), config: JSON.parse(fromBase64url(m[1]!)) as Record<string, unknown> };
}

// --- configuration and sign-in ------------------------------------------------------------------

describe('the configuration comes from SupaBase Jump', () => {
	test('URL, publishable key, vault id, the hash router and the access token; nothing of its own', async ({ app, plugin }) => {
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		expect(getJumpStatus(app as never).anonKey).toBe('sb_publishable_k');
		expect(await plugin.website.config()).toEqual({ supabaseUrl: 'https://abc.supabase.co', key: 'sb_publishable_k', vaultId: 'Crumb & Co', preview: true, router: 'hash', pluginVersion: MANIFEST.version, accessToken: 'tok-1' });
		expect(await jumpAccessToken(app as never)).toEqual({ accessToken: 'tok-1', expiresAt: 2_000_000_000 });
		await plugin.website.stop();
	});

	test('not signed in, or a client that is not what it was: no token', async ({ app, plugin }) => {
		app.enablePlugin('supabase-jump', '1.2.5', jump({ signedIn: false }).instance);
		expect((await plugin.website.config()).accessToken).toBeUndefined();
		for (const client of [{ auth: {} }, { auth: { getSession: async () => ({ data: { session: { access_token: '' } } }) }, rpc: () => null }, { auth: { getSession: async () => Promise.reject(new Error('torn down')) }, rpc: () => null }]) {
			app.enablePlugin('supabase-jump', '1.2.5', { settings: {}, connection: { client } });
			expect(await jumpAccessToken(app as never)).toBeNull();
		}
		app.enablePlugin('supabase-jump', '1.2.5', { settings: {}, connection: { client: { auth: { getSession: async () => ({ data: { session: { access_token: 't', expires_at: 'soon' } } }) }, rpc: () => null } } });
		expect(await jumpAccessToken(app as never)).toEqual({ accessToken: 't', expiresAt: null });
		app.enablePlugin('supabase-jump', '1.2.5', { settings: {}, connection: null });
		expect(await jumpAccessToken(app as never)).toBeNull();
		expect(await readNotePaths(app as never, 'Crumb & Co', 'site')).toBeNull();
		app.plugins.plugins['supabase-jump'] = undefined;
		expect(await jumpAccessToken(app as never)).toBeNull();
		await plugin.website.stop();
	});

	test('says what is missing in SupaBase Jump', async ({ app, plugin }) => {
		await expect(plugin.website.config()).rejects.toMatchObject({ code: 'website-supabase', message: 'SupaBase Jump has no Supabase URL.' });
		app.enablePlugin('supabase-jump', '1.2.5', { settings: { supabaseUrl: 'https://abc.supabase.co' } });
		await expect(plugin.website.config()).rejects.toMatchObject({ message: 'SupaBase Jump has no Anon key.' });
		app.enablePlugin('supabase-jump', '1.2.5', { settings: { supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'k' } });
		const err = await plugin.website.config().catch((e: unknown) => e);
		expect(err).toMatchObject({ message: 'SupaBase Jump has no vault ID.' });
		expect((err as { userMessage: string }).userMessage).toContain('Install SupaBase Jump and finish its setup');
	});

	test('the frames get a renewed token before it expires; /config.json never has it', async ({ app, plugin }) => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
		const now = Date.now();
		const j = jump({ expires: Math.floor(now / 1000) + 600 });
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const server = fakeServer(plugin);
		const got: unknown[] = [];
		const stop = plugin.website.onConfig((c) => got.push(c.accessToken));
		await plugin.website.source();
		await plugin.website.config();
		expect(server.config()).toEqual({ supabaseUrl: 'https://abc.supabase.co', key: 'sb_publishable_k', vaultId: 'Crumb & Co', preview: true, router: 'hash', pluginVersion: MANIFEST.version });
		// unchanged at the first try: nothing sent
		const asked = j.state.sessionCalls;
		await vi.advanceTimersByTimeAsync(540_000);
		expect(j.state.sessionCalls).toBe(asked + 1);
		expect(got).toEqual([]);
		j.state.token = 'tok-2';
		j.state.expires += 3600;
		await vi.advanceTimersByTimeAsync(30_000);
		expect(got).toEqual(['tok-2']);
		expect(JSON.stringify(server.config())).not.toContain('tok');
		stop();
		j.state.token = 'tok-3';
		await plugin.website.refreshToken();
		expect(got).toEqual(['tok-2']);
		// no preview open: Jump is not asked any more
		const after = j.state.sessionCalls;
		await vi.advanceTimersByTimeAsync(3_600_000);
		expect(j.state.sessionCalls).toBe(after);
		// Jump set up differently meanwhile: logged, the frames keep theirs
		app.plugins.plugins['supabase-jump'] = undefined;
		await plugin.website.refreshToken();
		await plugin.website.stop();
		await plugin.website.refreshToken();
	});
});

describe("the site is SupaBase Jump's vault id, named as the database's API version says", () => {
	test('API 2.5: the configuration has the vault id; cms_note_paths takes it as p_site; the version is asked once', async ({ app, plugin }) => {
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() });
		expect((await plugin.website.config()).vaultId).toBe('Crumb & Co');
		expect(await plugin.website.addressOf('content/posts/pretzels.md')).toBe('/en/posts/pretzels');
		expect(await plugin.website.addressOf('content/posts/bread.md')).toBe('/en/posts/bread');
		expect(j.state.args).toEqual([{ p_site: 'Crumb & Co' }]);
		expect(j.state.apiCalls).toBe(1);
		await plugin.website.stop();
	});

	test('API 3.0: cms_note_paths and cms_shell take the vault id as p_vault_id', async ({ app, plugin }) => {
		const j = jump({ api: { data: '3.0', error: null } });
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() });
		expect(await plugin.website.addressOf('content/posts/pretzels.md')).toBe('/en/posts/pretzels');
		await plugin.website.setup.check();
		expect(j.state.args).toEqual([{ p_vault_id: 'Crumb & Co' }, { p_vault_id: 'Crumb & Co' }]);
		expect(await readNotePaths(app as never, 'Crumb & Co', 'vault_id')).toEqual(ROWS);
		await plugin.website.stop();
	});

	test('reads at the same time share one request; fresh asks again', async ({ app, plugin }) => {
		const j = jump({ api: { data: '3.1', error: null } });
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() });
		expect(await Promise.all([plugin.website.apiNames.naming(), plugin.website.apiNames.naming()])).toEqual(['vault_id', 'vault_id']);
		expect(j.state.apiCalls).toBe(1);
		expect(await plugin.website.apiNames.naming()).toBe('vault_id');
		expect(j.state.apiCalls).toBe(1);
		expect(await plugin.website.apiNames.naming(true)).toBe('vault_id');
		expect(j.state.apiCalls).toBe(2);
		await plugin.website.stop();
	});

	test('no cms_api_version, offline, an odd answer or signed out: the names of API 2, asked again next time', async ({ app, plugin, fileLog }) => {
		plugin.settings.logging.debug = true;
		plugin.settings.logging.levels.file = 'debug';
		plugin.logs.apply(plugin.settings.logging);
		const j = jump({ api: { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.cms_api_version' } } });
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() });
		expect(await readApiVersion(app as never)).toEqual({ version: null });
		expect(await plugin.website.apiNames.naming()).toBe('site');
		expect(await plugin.website.apiNames.naming()).toBe('site');
		expect(j.state.apiCalls).toBe(3);
		expect((await fileLog()).some((r) => r.level === 'debug' && r.message.includes('The API version is not known'))).toBe(true);
		// a timeout, an answer that is no version, a call that throws: the names of API 2
		j.state.api = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
		expect(await plugin.website.apiNames.naming()).toBe('site');
		await expect(readApiVersion(app as never)).rejects.toMatchObject({ code: 'website-api-version' });
		j.state.api = { data: 42, error: null };
		expect(await plugin.website.apiNames.naming()).toBe('site');
		await expect(readApiVersion(app as never)).rejects.toMatchObject({ code: 'website-api-version' });
		const client = j.instance.connection.client!;
		app.enablePlugin('supabase-jump', '1.2.5', { ...j.instance, connection: { client: { ...client, rpc: () => Promise.reject(new Error('offline')) } } });
		expect(await plugin.website.apiNames.naming()).toBe('site');
		await expect(readApiVersion(app as never)).rejects.toMatchObject({ code: 'website-api-version' });
		expect((await fileLog()).some((r) => r.level === 'debug' && r.message.includes('Could not read the API version'))).toBe(true);
		// signed out: no request at all
		app.enablePlugin('supabase-jump', '1.2.5', jump({ signedIn: false }).instance);
		expect(await readApiVersion(app as never)).toBeNull();
		expect(await plugin.website.apiNames.naming()).toBe('site');
		// signed in again, and the database answers 3.0: kept from now on
		j.state.api = { data: '3.0', error: null };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		expect(await plugin.website.apiNames.naming()).toBe('vault_id');
		const calls = j.state.apiCalls;
		expect(await plugin.website.apiNames.naming()).toBe('vault_id');
		expect(j.state.apiCalls).toBe(calls);
		await plugin.website.stop();
	});

	test('the database updated from API 2.5 to 3.0 meanwhile: the failed read forgets the names, the next one uses the new', async ({ app, plugin }) => {
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		let clock = 0;
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() }, undefined, undefined, () => clock);
		expect(await plugin.website.addressOf('pages/home.md')).toBe('/en/');
		j.state.api = { data: '3.0', error: null };
		j.state.rows = [...ROWS, { file_path: 'content/posts/new.md', path: '/en/posts/new', lang: 'en' }];
		clock += 60_000;
		// the kept names of 2.5 find no function now
		expect(await plugin.website.addressOf('content/posts/new.md')).toBe(LOOKUP_FAILED);
		clock += 60_000;
		expect(await plugin.website.addressOf('content/posts/new.md')).toBe('/en/posts/new');
		expect(j.state.args).toEqual([{ p_site: 'Crumb & Co' }, { p_site: 'Crumb & Co' }, { p_vault_id: 'Crumb & Co' }]);
		await plugin.website.stop();
	});

	test("the frames get the configuration again when Jump's vault id changes with the same token; an open frame reloads for it", async ({ app, plugin }) => {
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		fakeServer(plugin);
		const got: unknown[] = [];
		const stop = plugin.website.onConfig((c) => got.push(c.vaultId));
		const leaf = app.workspace.getLeaf('tab');
		await leaf.setViewState({ type: WEBSITE_VIEW, state: { file: 'pages/home.md', address: null, beside: false } });
		await settle();
		const view = leaf.view as unknown as WebsiteView;
		expect(parse(frameOf(view).src).config['vaultId']).toBe('Crumb & Co');
		// nothing changed: nothing sent
		await plugin.website.refreshToken();
		expect(got).toEqual([]);
		// Jump syncs another vault now: the same token, another site
		j.instance.settings.vaultId = 'Other';
		await plugin.website.refreshToken();
		await settle();
		expect(got).toEqual(['Other']);
		// the open frame loaded the other site anew (not only a new fragment)
		expect(parse(frameOf(view).src).config).toMatchObject({ vaultId: 'Other', accessToken: 'tok-1' });
		stop();
		await plugin.website.stop();
	});

	test('a preview opened while signed out gets the sign-in after it', async ({ app, plugin }) => {
		const j = jump();
		// signed out: Jump has no client
		const client = j.instance.connection.client;
		j.instance.connection.client = null;
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		fakeServer(plugin);
		const leaf = app.workspace.getLeaf('tab');
		await leaf.setViewState({ type: WEBSITE_VIEW, state: { file: 'pages/home.md', address: null, beside: false } });
		await settle();
		const view = leaf.view as unknown as WebsiteView;
		expect(text(view)).toContain('Sign in to SupaBase Jump.');
		// while signed out the configuration has the vault id too
		expect((await plugin.website.config()).vaultId).toBe('Crumb & Co');
		// Jump signs in: the next check of the token reaches the open preview
		j.instance.connection.client = client;
		await plugin.website.refreshToken();
		await settle();
		expect(parse(frameOf(view).src).config).toMatchObject({ vaultId: 'Crumb & Co', accessToken: 'tok-1' });
		await plugin.website.stop();
	});
});

describe('note ↔ address', () => {
	test('is read once, refreshed on a miss at most every 15 s; unknown notes have none', async ({ app, plugin }) => {
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		let clock = 1_000_000;
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() }, undefined, undefined, () => clock);
		expect(await plugin.website.addressOf('content/posts/pretzels.md')).toBe('/en/posts/pretzels');
		expect(await plugin.website.noteAt('/en/posts/bread/')).toBe('content/posts/bread.md');
		expect(j.state.rpcCalls).toBe(1);
		// a miss within 15 s: no second request
		expect(await plugin.website.addressOf('content/posts/new.md')).toBeNull();
		expect(j.state.rpcCalls).toBe(1);
		clock += 15_000;
		j.state.rows = [...ROWS, { file_path: 'content/posts/new.md', path: '/en/posts/new', lang: 'en' }];
		expect(await plugin.website.addressOf('content/posts/new.md')).toBe('/en/posts/new');
		expect(j.state.rpcCalls).toBe(2);
		expect(await plugin.website.noteAt('/en/posts/new')).toBe('content/posts/new.md');
		expect(j.state.rpcCalls).toBe(2);
	});

	test('an error keeps what was known; not signed in or no Jump: no address', async ({ app, plugin, fileLog }) => {
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		let clock = 0;
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() }, undefined, undefined, () => clock);
		expect(await plugin.website.addressOf('pages/home.md')).toBe('/en/');
		j.state.rpcError = { message: 'permission denied' };
		clock += 60_000;
		expect(await plugin.website.noteAt('/en/posts/bread')).toBe('content/posts/bread.md');
		expect(await plugin.website.noteAt('/en/none')).toBeNull();
		await expect(readNotePaths(app as never, 'Crumb & Co', 'site')).rejects.toMatchObject({ code: 'website-lookup' });
		expect((await fileLog()).some((r) => r.level === 'warning' && r.message.includes('Could not read the addresses'))).toBe(true);
		app.enablePlugin('supabase-jump', '1.2.5', { ...j.instance, connection: { client: { ...j.instance.connection.client, rpc: () => Promise.reject(new Error('offline')) } } });
		await expect(readNotePaths(app as never, 'Crumb & Co', 'site')).rejects.toMatchObject({ code: 'website-lookup' });
		app.enablePlugin('supabase-jump', '1.2.5', jump({ signedIn: false }).instance);
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() });
		expect(await plugin.website.addressOf('content/posts/pretzels.md')).toBeNull();
		app.plugins.plugins['supabase-jump'] = undefined;
		expect(await plugin.website.addressOf('content/posts/pretzels.md')).toBeNull();
		expect(await plugin.website.noteAt('/en/')).toBeNull();
	});
});

// --- where the build is kept on mobile --------------------------------------------------------

const VERSION = MANIFEST.version;
const zip = () => zipSync({ 'index.html': new TextEncoder().encode('<html><head><base href="/" /><title>Zipped</title></head></html>'), 'assets/a.js': new TextEncoder().encode('a') });

async function sha(bytes: Uint8Array): Promise<string> {
	return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Capacitor's Filesystem plugin over a folder of the test (directory CACHE). */
function fakeCapacitor(o: { failWrite?: boolean } = {}) {
	const root = path.join(tmp, 'cap-cache');
	const at = (p: string) => path.join(root, p);
	const calls: string[] = [];
	const Filesystem = {
		writeFile: async (x: { path: string; data: string; directory: string; recursive?: boolean; encoding?: string }) => {
			calls.push(`write ${x.path}`);
			expect(x.directory).toBe('CACHE');
			if (o.failWrite === true) throw new Error('disk full');
			fs.mkdirSync(path.dirname(at(x.path)), { recursive: true });
			fs.writeFileSync(at(x.path), x.encoding === 'utf8' ? x.data : Buffer.from(x.data, 'base64'));
		},
		readFile: async (x: { path: string }) => ({ data: fs.readFileSync(at(x.path), 'utf8') }),
		stat: async (x: { path: string }) => {
			if (!fs.existsSync(at(x.path))) throw new Error('not found');
			return {};
		},
		readdir: async (x: { path: string }) => ({ files: fs.readdirSync(at(x.path)).map((name, i) => (i % 2 === 0 ? { name, type: 'directory' } : name)) }),
		rmdir: async (x: { path: string }) => fs.rmSync(at(x.path), { recursive: true, force: true }),
		rename: async (x: { from: string; to: string }) => fs.renameSync(at(x.from), at(x.to)),
		getUri: async (x: { path: string }) => ({ uri: `file://${at(x.path)}` }),
	};
	(globalThis as { Capacitor?: unknown }).Capacitor = { Plugins: { Filesystem }, convertFileSrc: (uri: string) => uri.replace('file://', 'capacitor://localhost/_capacitor_file_') };
	return { root, calls };
}

function mobile(): void {
	Platform.isDesktopApp = false;
	Platform.isDesktop = false;
	Platform.isMobile = true;
}

async function blobText(url: string): Promise<string> {
	return (await resolveObjectURL(url)!.text());
}

describe('the build on a phone or tablet', () => {
	test("is kept in the app's cache through Capacitor; the frame loads a blob: page based there", async ({ app, plugin }) => {
		mobile();
		const cap = fakeCapacitor();
		const bytes = zip();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip(VERSION)), { status: 200, body: bytes });
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: await sha(bytes), devDist: '' }, undefined, undefined, undefined, probeOk);
		expect(buildStore(app as never, MANIFEST.dir).where).toBe('cache');
		// an old version in the cache is removed
		fs.mkdirSync(path.join(cap.root, 'osbase-cms/website/knifflig__osbase-cms/0.9.0'), { recursive: true });
		const source = (await plugin.website.source())!;
		expect(source.opaque).toBe(true);
		expect(source.base.startsWith('blob:')).toBe(true);
		const folder = `capacitor://localhost/_capacitor_file_${cap.root}/osbase-cms/website/knifflig__osbase-cms/${VERSION}/`;
		expect(await blobText(source.base)).toBe(`<html><head><base href="${folder}" /><title>Zipped</title></head></html>`);
		expect(fs.readFileSync(path.join(cap.root, `osbase-cms/website/knifflig__osbase-cms/${VERSION}/assets/a.js`), 'utf8')).toBe('a');
		expect(fs.readdirSync(path.join(cap.root, 'osbase-cms/website/knifflig__osbase-cms'))).toEqual([VERSION]);
		// nothing in the synced plugin folder
		expect([...app.vault.adapter.files.keys()].some((p) => p.includes('/website/'))).toBe(false);
		source.release();
		expect(resolveObjectURL(source.base)).toBeUndefined();
		// the second time: no download; only its use is noted
		const writes = cap.calls.length;
		(await plugin.website.source())!.release();
		expect(cap.calls.slice(writes)).toEqual([`write osbase-cms/website/knifflig__osbase-cms/${VERSION}/.last-used`]);
	});

	test('a development build takes the website from website-dev/ into the cache, again only when it changed', async ({ app, plugin }) => {
		mobile();
		const cap = fakeCapacitor();
		const a = app.vault.adapter;
		const dev = `${MANIFEST.dir}/website-dev`;
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: 'a'.repeat(64), devDist: '/home/dev/app/dist' }, undefined, undefined, undefined, probeOk);
		// not synced yet: the pinned web app (here: not reachable), never a build command
		const missing = await plugin.website.source().catch((e: unknown) => e);
		expect(missing).toMatchObject({ code: 'website-download' });
		expect(requested.length).toBeGreaterThan(0);
		requested.length = 0;
		for (const f of [dev, `${dev}/assets`]) await a.mkdir(f);
		await a.write(`${dev}/index.html`, '<html><head><title>Dev</title></head></html>');
		await a.writeBinary(`${dev}/assets/a.js`, new TextEncoder().encode('a1').buffer);
		const source = (await plugin.website.source())!;
		expect(source.opaque).toBe(true);
		const folder = `capacitor://localhost/_capacitor_file_${cap.root}/osbase-cms/website/knifflig__osbase-cms/dev/`;
		expect(await blobText(source.base)).toBe(`<html><head><base href="${folder}" /><title>Dev</title></head></html>`);
		const cached = path.join(cap.root, 'osbase-cms/website/knifflig__osbase-cms/dev');
		expect(fs.readFileSync(path.join(cached, 'assets/a.js'), 'utf8')).toBe('a1');
		expect(JSON.parse(fs.readFileSync(path.join(cached, '.release.json'), 'utf8'))).toMatchObject({ version: 'dev', repo: DEFAULT_RELEASE_REPO });
		// the same build: no copy
		const writes = cap.calls.length;
		(await plugin.website.source())!.release();
		expect(cap.calls.slice(writes)).toEqual(['write osbase-cms/website/knifflig__osbase-cms/dev/.last-used']);
		// a new build (same size, other content): copied again, the old file gone
		await a.writeBinary(`${dev}/assets/a.js`, new TextEncoder().encode('a2').buffer);
		(await plugin.website.source())!.release();
		expect(fs.readFileSync(path.join(cached, 'assets/a.js'), 'utf8')).toBe('a2');
		// no network for a development build
		expect(requested).toEqual([]);
		// without Capacitor: website-dev/ itself
		(globalThis as { Capacitor?: unknown }).Capacitor = undefined;
		const plain = (await plugin.website.source())!;
		expect(await blobText(plain.base)).toContain(`<base href="app://local/vault/${dev}/" />`);
		await a.rmdir(dev, true);
		await expect(plugin.website.source()).rejects.toMatchObject({ code: 'website-download' });
		// a folder that can't be read: a typed error
		(globalThis as { Capacitor?: unknown }).Capacitor = undefined;
		await a.mkdir(dev);
		await a.write(`${dev}/index.html`, 'x');
		vi.spyOn(a, 'readBinary').mockRejectedValue(new Error('EIO'));
		await expect(readVaultFolder(app as never, dev)).rejects.toMatchObject({ code: 'website-host' });
	});

	test('a release build never reads website-dev/', async ({ app, plugin }) => {
		mobile();
		fakeCapacitor();
		const a = app.vault.adapter;
		const dev = `${MANIFEST.dir}/website-dev`;
		await a.mkdir(dev);
		await a.write(`${dev}/index.html`, 'dev');
		const read = vi.spyOn(a, 'readBinary');
		const exists = vi.spyOn(a, 'exists');
		const bytes = zip();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip(VERSION)), { status: 200, body: bytes });
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: await sha(bytes), devDist: '' }, undefined, undefined, undefined, probeOk);
		expect(await blobText((await plugin.website.source())!.base)).toContain('<title>Zipped</title>');
		expect(read).not.toHaveBeenCalled();
		expect(exists.mock.calls.some(([p]) => p.includes('website-dev'))).toBe(false);
	});

	test('a cache that fails to write: a typed error, nothing half written', async ({ plugin }) => {
		mobile();
		const cap = fakeCapacitor({ failWrite: true });
		const bytes = zip();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip(VERSION)), { status: 200, body: bytes });
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: await sha(bytes), devDist: '' }, undefined, undefined, undefined, probeOk);
		const err = await plugin.website.source().catch((e: unknown) => e);
		expect(err).toMatchObject({ code: 'website-unpack' });
		expect((err as { cause: unknown }).cause).toMatchObject({ code: 'website-host', context: { where: 'cache' } });
		expect(fs.existsSync(path.join(cap.root, 'osbase-cms/website/knifflig__osbase-cms', VERSION))).toBe(false);
		expect(capacitorStore()).not.toBeNull();
		await expect(capacitorStore()!.prune('osbase-cms/website/none/1')).rejects.toMatchObject({ code: 'website-host' });
		await expect(capacitorStore()!.folderUrl('x')).resolves.toBe(`capacitor://localhost/_capacitor_file_${cap.root}/x/`);
		expect(await capacitorStore()!.readText('missing.txt')).toBeNull();
	});

	test("without Capacitor's Filesystem: the plugin's folder through the vault adapter", async ({ app, plugin }) => {
		mobile();
		(globalThis as { Capacitor?: unknown }).Capacitor = { Plugins: {} };
		expect(capacitorStore()).toBeNull();
		const bytes = zip();
		responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip(VERSION)), { status: 200, body: bytes });
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: await sha(bytes), devDist: '' }, undefined, undefined, undefined, probeOk);
		const dir = `${MANIFEST.dir}/website/knifflig__osbase-cms`;
		await app.vault.adapter.mkdir(`${dir}/0.9.0`);
		await app.vault.adapter.write(`${dir}/0.9.0/index.html`, 'old');
		const source = (await plugin.website.source())!;
		expect(await blobText(source.base)).toContain(`<base href="app://local/vault/${dir}/${VERSION}/" />`);
		expect(app.vault.adapter.binaries.get(`${dir}/${VERSION}/assets/a.js`)).toEqual(new TextEncoder().encode('a'));
		expect(await app.vault.adapter.exists(`${dir}/0.9.0/index.html`)).toBe(false);
		// a vault that refuses writes: a typed error
		app.vault.adapter.failing.add(MANIFEST.dir);
		const store = vaultStore(app as never, MANIFEST.dir);
		await expect(store.write(`${dir}/2`, new Map([['index.html', new Uint8Array([1])]]), { name: 's', text: '' })).rejects.toMatchObject({ code: 'website-host', context: { where: 'vault' } });
		expect(await store.readText(`${dir}/none`)).toBeNull();
	});

	test('the build store by platform; the computer has no folder URL; base64 in chunks', async ({ app }) => {
		expect(buildStore(app as never, MANIFEST.dir).where).toBe('disk');
		await expect(diskStore().folderUrl('x')).rejects.toMatchObject({ code: 'website-host' });
		const big = new Uint8Array(0x8000 * 2 + 3).map((_, i) => i % 251);
		expect(Buffer.from(toBase64(big), 'base64')).toEqual(Buffer.from(big));
		mobile();
		expect(buildStore(app as never, MANIFEST.dir).where).toBe('vault');
	});

	test('a development build on desktop is never pruned nor marked', async () => {
		const dir = dist();
		const store = { ...diskStore(), prune: vi.fn(async () => []), markUsed: vi.fn(async () => undefined) };
		expect(await prepareBuild({ store, version: '1', repo: DEFAULT_RELEASE_REPO, info: { webapp: MANIFEST.version, sha256: '', devDist: dir } })).toBe(dir);
		expect(store.prune).not.toHaveBeenCalled();
		expect(store.markUsed).not.toHaveBeenCalled();
	});

	test("the computer's cache keeps what another vault used in 30 days and what a server serves; notes each use", async ({ plugin }) => {
		const cache = path.join(tmp, 'cache', 'knifflig__osbase-cms');
		const day = 24 * 60 * 60 * 1000;
		const folder = (name: string, lastUsed: number | null) => {
			fs.mkdirSync(path.join(cache, name), { recursive: true });
			fs.writeFileSync(path.join(cache, name, 'index.html'), name);
			if (lastUsed !== null) fs.writeFileSync(path.join(cache, name, '.last-used'), String(lastUsed));
		};
		folder('0.8.0', null);
		folder('0.9.0', Date.now() - 31 * day);
		folder('0.9.5', Date.now() - 2 * day);
		folder('0.9.9', null);
		const served = await startWebsiteServer(path.join(cache, '0.9.9'), [47999, 47998, 47997]);
		try {
			const bytes = zip();
			responses.set(zipUrl(DEFAULT_RELEASE_REPO, webappZip(VERSION)), { status: 200, body: bytes });
			const store = { ...diskStore(), folder: (_repo: string, version: string) => path.join(cache, version) };
			plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: await sha(bytes), devDist: '' }, undefined, () => store);
			const dir = await plugin.website.prepare();
			expect(fs.readdirSync(cache).sort()).toEqual(['0.9.5', '0.9.9', VERSION].sort());
			const first = Number(fs.readFileSync(path.join(dir, '.last-used'), 'utf8'));
			expect(first).toBeGreaterThan(Date.now() - 60_000);
			// every use notes it again
			fs.writeFileSync(path.join(dir, '.last-used'), '1');
			await plugin.website.prepare();
			expect(Number(fs.readFileSync(path.join(dir, '.last-used'), 'utf8'))).toBeGreaterThan(1);
			// a use that can't be noted is no failure
			await expect(prepareBuild({ store: { ...store, markUsed: async () => Promise.reject(new Error('read-only')) }, version: VERSION, repo: DEFAULT_RELEASE_REPO, info: { webapp: MANIFEST.version, sha256: await sha(bytes), devDist: '' } })).resolves.toBe(dir);
		} finally {
			await served.close();
		}
	});

	test("a phone's page that can't be read: a typed error that says what to do", async ({ app, plugin }) => {
		app.enablePlugin('supabase-jump', '1.2.5', jump().instance);
		mobile();
		const stamp = JSON.stringify({ version: MANIFEST.version, sha256: '', repo: DEFAULT_RELEASE_REPO });
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: '' }, undefined, () => ({ ...vaultStore(app as never, MANIFEST.dir), folder: () => 'b', readText: async (f: string) => (f.endsWith('.release.json') ? stamp : null), hasIndex: async () => true, markUsed: async () => undefined }));
		const err = await plugin.website.source().catch((e: unknown) => e);
		expect(err).toMatchObject({ code: 'website-host', context: { op: 'read the page', where: 'vault' } });
		expect((err as { userMessage: string }).userMessage).toContain('Could not prepare the website on this device');
	});
});

// --- the view and its places ----------------------------------------------------------------

async function ready(app: MockApp, plugin: OsbaseCmsPlugin, o: Parameters<typeof jump>[0] = {}) {
	const j = jump(o);
	app.enablePlugin('supabase-jump', '1.2.5', j.instance);
	const server = fakeServer(plugin);
	const files = await notes(app);
	return { j, server, files };
}

describe('Show on website', () => {
	test('commands and a globe in every note header; none in the ribbon', async ({ app, plugin }) => {
		const p = plugin as unknown as { ribbon: Array<{ icon: string; title: string }>; commands: Map<string, { name: string }> };
		expect(p.ribbon).toEqual([]);
		expect(['show-on-website', 'switch-website-tab', 'show-website-beside', 'open-website'].map((id) => p.commands.get(id)?.name)).toEqual([
			'Show on website',
			'Switch this tab between note and website',
			'Show on website beside the note',
			'Open website',
		]);
		const { files } = await ready(app, plugin);
		const leaf = await openNote(app, files.pretzels);
		app.workspace.trigger('layout-change');
		app.workspace.trigger('layout-change');
		const view = leaf.view as MarkdownView;
		expect(view.actions.map((a) => a.attrs['icon'])).toEqual(['globe']);
		plugin.unload();
		expect(view.actions[0]!.removed).toBe(true);
	});

	test('beside: one split to the right shows the note\'s page; the note keeps the focus; it follows other notes', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		const note = await openNote(app, files.pretzels);
		app.workspace.trigger('layout-change');
		(note.view as MarkdownView).actions[0]!.click();
		await settle();
		expect(app.workspace.made).toEqual(['tab', 'split:vertical']);
		const [view] = previews(app);
		expect(view).toBeDefined();
		expect(view!.beside).toBe(true);
		expect(view!.getIcon()).toBe('globe');
		expect(app.workspace.active).toBe(note);
		const frame = frameOf(view!);
		expect(frame.attrs['sandbox']).toBe(FRAME_SANDBOX);
		const first = parse(frame.src);
		expect(first.base).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
		expect(first.address).toBe('/en/posts/pretzels');
		expect(first.config).toEqual({ supabaseUrl: 'https://abc.supabase.co', key: 'sb_publishable_k', vaultId: 'Crumb & Co', preview: true, router: 'hash', pluginVersion: MANIFEST.version, accessToken: 'tok-1' });
		expect(view!.getDisplayText()).toBe('pretzels');
		expect(view!.getState()).toEqual({ file: 'content/posts/pretzels.md', address: '/en/posts/pretzels', beside: true });

		// another note opened: the same preview follows, through the frame's location (cross-origin)
		await note.openFile(files.bread);
		await settle();
		expect(previews(app)).toHaveLength(1);
		expect(shown(frame)).toBe(`${first.base}#/en/posts/bread`);
		expect(frame.src).toMatch(/#\/en\/posts\/pretzels&cms=/);
		expect(view!.getDisplayText()).toBe('bread');
		// a note without an address: a page that says why, the frame kept behind it
		await note.openFile(files.other);
		await settle();
		expect(frame.isShown()).toBe(false);
		// signed in, a synced draft has its address: one without is not synced yet, its draft only a clause
		expect(text(view!)).toContain("This note hasn't reached the website yet. SupaBase Jump may still be syncing it. It's a draft, so only you and the people you share it with see it.");
		expect(view!.getDisplayText()).toBe('unknown');
		expect(view!.getState()).toEqual({ file: 'content/posts/unknown.md', address: null, beside: true });
		// the command again: the same split, revealed, the frame shown again
		await note.openFile(files.pretzels);
		await run('show-website-beside');
		expect(app.workspace.made).toEqual(['tab', 'split:vertical']);
		expect(app.workspace.revealed).toContain(view!.leaf);
		expect(frameOf(view!)).toBe(frame);
		expect(frame.isShown()).toBe(true);
		expect(text(view!)).not.toContain('draft');
		expect(shown(frame)).toBe(`${first.base}#/en/posts/pretzels`);
	});

	test('Edit note opens the note of the page shown in the notes\' tab', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = previews(app)[0]!;
		// the page shown changed in the frame
		view.address = '/en/posts/bread';
		actionOf(view, 'Edit note').click();
		await settle();
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(app.workspace.active).toBe(note);
		// a page without a note: says so
		view.address = '/en/elsewhere';
		view.file = null;
		actionOf(view, 'Edit note').click();
		await settle();
		expect(Notice.shown.at(-1)).toContain('This page has no note in this vault');
	});

	test('the same tab: the note becomes its page and back, in source mode', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		plugin.settings.website.place = 'tab';
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		expect(app.workspace.made).toEqual(['tab']);
		expect(note.view).toBeInstanceOf(WebsiteView);
		const view = note.view as unknown as WebsiteView;
		expect(view.beside).toBe(false);
		expect(parse(frameOf(view).src).address).toBe('/en/posts/pretzels');
		// file-open of other notes does not move a preview in a tab
		app.workspace.trigger('file-open', files.bread);
		await settle();
		expect(view.address).toBe('/en/posts/pretzels');
		await run('switch-website-tab');
		expect(note.view).toBeInstanceOf(MarkdownView);
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		// the switch command works the same in either place setting
		plugin.settings.website.place = 'beside';
		await run('switch-website-tab');
		expect(note.view).toBeInstanceOf(WebsiteView);
		// the globe on a preview tab goes back to the note
		await run('show-on-website');
		expect(note.view).toBeInstanceOf(MarkdownView);
	});

	test('on a phone: always the tab; the page moves by its fragment and titles the tab', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		mobile();
		(globalThis as { Capacitor?: unknown }).Capacitor = undefined;
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: '' }, undefined, () => ({ ...vaultStore(app as never, MANIFEST.dir), folder: () => 'b', readText: async (f: string) => (f.endsWith('.release.json') ? JSON.stringify({ version: MANIFEST.version, sha256: '', repo: DEFAULT_RELEASE_REPO }) : '<head><title>W</title></head>'), hasIndex: async () => true, folderUrl: async () => 'app://b/' }), undefined, probeOk);
		const p = plugin as unknown as { commands: Map<string, { checkCallback?: (c: boolean) => boolean }> };
		expect(p.commands.get('show-website-beside')!.checkCallback!(true)).toBe(false);
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		expect(note.view).toBeInstanceOf(WebsiteView);
		const view = note.view as unknown as WebsiteView;
		const frame = frameOf(view);
		expect(frame.src.startsWith('blob:')).toBe(true);
		// an opaque origin: the blob: page can't reach Obsidian
		expect(frame.attrs['sandbox']).toBe(OPAQUE_SANDBOX);
		const w = frame.contentWindow as { location: { hash: string; replaced: string[] } };
		// the app tells its route and title
		post(frame, { type: 'osbase-cms:route', path: '/en/posts/pretzels', title: 'Pretzels – Crumb & Co' });
		expect(view.getDisplayText()).toBe('Pretzels');
		expect(note.headerUpdates).toBeGreaterThan(0);
		post(frame, { type: 'osbase-cms:route', path: '/en/posts/bread', title: 'Bread – Crumb & Co' });
		expect(view.address).toBe('/en/posts/bread');
		expect(view.getDisplayText()).toBe('Bread');
		await view.show('/en/');
		expect(w.location.hash).toBe('#/en/');
		expect(w.location.replaced).toEqual([`${frame.src.slice(0, frame.src.indexOf('#'))}#/en/`]);
		// the same address again: left as it is
		await view.show('/en/');
		expect(w.location.replaced).toHaveLength(1);
		// a renewed sign-in: a fragment with the configuration alone, which keeps the page's route
		app.enablePlugin('supabase-jump', '1.2.5', jump({ token: 'tok-9' }).instance);
		await plugin.website.refreshToken();
		expect(w.location.hash.startsWith('#cms=')).toBe(true);
		expect(JSON.parse(fromBase64url(w.location.hash.slice('#cms='.length)))).toMatchObject({ accessToken: 'tok-9', vaultId: 'Crumb & Co' });
		expect(frameOf(view)).toBe(frame);
		// closing frees the blob: page
		const leafView = note.view as unknown as { onClose: () => Promise<void> };
		await leafView.onClose();
	});

	test('SupaBase Jump signs in or out while the preview is open: it reloads, as the app reads the token at start', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin, { token: null });
		await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = previews(app)[0]!;
		// signed out: the setup helper asks for the sign-in
		expect(text(view)).toContain('Sign in to SupaBase Jump.');
		app.enablePlugin('supabase-jump', '1.2.5', jump().instance);
		await plugin.website.refreshToken();
		await settle();
		const second = frameOf(view);
		expect(parse(second.src)).toMatchObject({ address: '/en/posts/pretzels', config: { accessToken: 'tok-1' } });
		// a renewed token on desktop: the frame's src with the same origin and path, the configuration alone
		app.enablePlugin('supabase-jump', '1.2.5', jump({ token: 'tok-2' }).instance);
		await plugin.website.refreshToken();
		expect(frameOf(view)).toBe(second);
		expect(shown(second)).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#cms=[\w-]+$/);
		// signed out: reloaded, which shows the setup helper again
		app.enablePlugin('supabase-jump', '1.2.5', jump({ token: null }).instance);
		await plugin.website.refreshToken();
		await settle();
		expect(text(view)).toContain('Sign in to SupaBase Jump.');
	});

	test('Open website: the home page in a preview tab, reused', async ({ app, plugin, run }) => {
		await ready(app, plugin);
		await run('open-website');
		const [view] = previews(app);
		expect(parse(frameOf(view!).src).address).toBe('/en/');
		expect(view!.getDisplayText()).toBe('Website');
		await view!.show('/en/posts/bread');
		await run('open-website');
		expect(previews(app)).toHaveLength(1);
		expect(shown(frameOf(view!)).endsWith('#/en/')).toBe(true);
		expect(app.workspace.revealed).toContain(view!.leaf);
	});

	test('two loads at once: one frame, showing the latest address; Reload starts again', async ({ app, plugin }) => {
		const { server } = await ready(app, plugin);
		const leaf = app.workspace.getLeaf('tab');
		await leaf.setViewState({ type: WEBSITE_VIEW, state: { file: null, address: null, beside: false } });
		const view = leaf.view as unknown as WebsiteView;
		await view.reload();
		const loads = [view.reload(), view.show('/en/posts/bread'), view.show('/en/posts/pretzels')];
		await Promise.all(loads);
		expect((view.contentEl as unknown as El).children.filter((c) => c.tag === 'iframe')).toHaveLength(1);
		expect(parse(frameOf(view).src).address).toBe('/en/posts/pretzels');
		expect(server.started).toHaveLength(1);
		actionOf(view, 'Reload').click();
		await settle();
		expect(parse(frameOf(view).src).address).toBe('/en/posts/pretzels');
		// the plugin unloaded while a load was under way: the view says the website can't load
		await plugin.website.stop();
		await view.reload();
		expect(text(view)).toContain("The website can't load");
	});

	test('without SupaBase Jump: the setup helper, no notice', async ({ app, plugin, run }) => {
		fakeServer(plugin);
		const files = await notes(app);
		await openNote(app, files.home);
		await run('show-on-website');
		expect(Notice.shown).toEqual([]);
		expect(text(previews(app)[0]!)).toContain('Install SupaBase Jump');
		expect(app.workspace.leaves.length).toBeGreaterThan(0);
		// no note open at all: the preview beside, at home
		app.workspace.leaves = [];
		app.workspace.active = null;
		await run('show-on-website');
		expect(previews(app)).toHaveLength(1);
	});

	test('the real server answers /config.json without the token', async ({ app, plugin }) => {
		app.enablePlugin('supabase-jump', '1.2.5', jump().instance);
		const servers: WebsiteServer[] = [];
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() }, async (root, ports, config) => {
			const s = await startWebsiteServer(root, ports, config);
			servers.push(s);
			return s;
		});
		const source = (await plugin.website.source())!;
		await plugin.website.config();
		const body = (await (await fetch(`${source.base}config.json`)).json()) as Record<string, unknown>;
		expect(body).toEqual({ supabaseUrl: 'https://abc.supabase.co', key: 'sb_publishable_k', vaultId: 'Crumb & Co', preview: true, router: 'hash', pluginVersion: MANIFEST.version });
		expect(plugin.settings.website.port).toBe(servers[0]!.port);
		await plugin.website.stop();
	});
});

describe('the preview beside stays a preview', () => {
	/** A note on the left, the preview beside it, and the preview clicked (the active leaf). */
	async function besideActive(app: MockApp, plugin: OsbaseCmsPlugin, run: (id: string) => Promise<void>) {
		const { files, server } = await ready(app, plugin);
		const note = await openNote(app, files.pretzels);
		await run('show-website-beside');
		await settle();
		const view = previews(app)[0]!;
		expect(view.beside).toBe(true);
		app.workspace.trigger('layout-change');
		app.workspace.setActiveLeaf(view.leaf as unknown as WorkspaceLeaf);
		return { files, server, note, view, frame: frameOf(view) };
	}

	test('a click in the file explorer while the preview is active opens the note on the left; the preview shows it', async ({ app, plugin, run }) => {
		const { files, note, view, frame } = await besideActive(app, plugin, run);
		const leaves = app.workspace.leaves.length;
		// Obsidian opens no file into a view without navigation (Workspace.getUnpinnedLeaf)
		expect(view.navigation).toBe(false);
		await app.workspace.clickInExplorer(files.bread);
		await settle();
		expect(view.leaf.view).toBe(view);
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(app.workspace.active).toBe(note);
		expect(app.workspace.leaves).toHaveLength(leaves);
		expect(view.getState()).toEqual({ file: 'content/posts/bread.md', address: '/en/posts/bread', beside: true });
		expect(shown(frame)).toMatch(/#\/en\/posts\/bread$/);
	});

	test('a note opened into the preview\'s own leaf goes left; the leaf is the preview again and shows it; no loop', async ({ app, plugin, run }) => {
		const { files, note, view } = await besideActive(app, plugin, run);
		const leaf = view.leaf as unknown as WorkspaceLeaf;
		const before = app.workspace.opened.length;
		// what another plugin's openFile on the active leaf does
		await leaf.openFile(files.bread);
		await settle();
		expect(leaf.view).toBeInstanceOf(WebsiteView);
		const back = leaf.view as unknown as WebsiteView;
		expect(back.beside).toBe(true);
		expect(back.navigation).toBe(false);
		expect(back.getState()).toEqual({ file: 'content/posts/bread.md', address: '/en/posts/bread', beside: true });
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(app.workspace.active).toBe(note);
		// one open into the preview's leaf, one on the left; nothing more
		expect(app.workspace.opened.slice(before)).toEqual(['content/posts/bread.md', 'content/posts/bread.md']);
		expect(previews(app)).toHaveLength(1);
		// the redirect's own events changed nothing more
		app.workspace.trigger('file-open', files.bread);
		await settle();
		expect(app.workspace.opened.slice(before)).toHaveLength(2);
		expect(leaf.view).toBe(back);
	});

	test('a pinned note on the left: the note opens in a new tab beside it, not in the preview\'s split', async ({ app, plugin, run }) => {
		const { files, note, view } = await besideActive(app, plugin, run);
		note.setPinned(true);
		const told: Array<string | null> = [];
		app.workspace.on('file-open', (f) => told.push((f as TFile | null)?.path ?? null));
		await app.workspace.clickInExplorer(files.bread);
		await settle();
		// the new tab is made beside the pinned note without selecting it: no file-open for the pinned note
		expect(app.workspace.made).toContain('in-parent:1');
		expect(told).not.toContain('content/posts/pretzels.md');
		// Obsidian put a tab into the preview's group: it is gone again, the preview is shown
		expect(app.workspace.made).toContain('unpinned');
		const group = (view.leaf as unknown as WorkspaceLeaf).parent;
		expect(group.children).toEqual([view.leaf]);
		expect(app.workspace.revealed.at(-1)).toBe(view.leaf);
		const tab = app.workspace.active!;
		expect(tab).not.toBe(note);
		expect(tab.parent).toBe(note.parent);
		expect((tab.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		expect(view.leaf.view).toBe(view);
		expect(view.getState()).toMatchObject({ file: 'content/posts/bread.md', address: '/en/posts/bread' });
		// the next file goes into that new tab, which is not pinned
		await app.workspace.clickInExplorer(files.home);
		await settle();
		expect((tab.view as MarkdownView).file?.path).toBe('pages/home.md');
		expect(view.getState()).toMatchObject({ file: 'pages/home.md', address: '/en/' });
	});

	test('a tab the user put into the preview\'s tab group stays when it is selected; the preview follows it', async ({ app, plugin, run }) => {
		const { files, note, view } = await besideActive(app, plugin, run);
		const group = (view.leaf as unknown as WorkspaceLeaf).parent;
		// a note tab in the preview's group, there at the last layout change (dragged there, say)
		app.workspace.setActiveLeaf(note);
		const mine = await openNote(app, files.bread);
		mine.moveTo(group);
		app.workspace.setActiveLeaf(note);
		app.workspace.trigger('layout-change');
		const before = app.workspace.opened.length;
		// a plain tab switch: file-open fires for it
		app.workspace.setActiveLeaf(mine);
		await settle();
		expect(mine.detached).toBe(false);
		expect(group.children).toEqual([view.leaf, mine]);
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		expect(app.workspace.opened).toHaveLength(before);
		expect(view.getState()).toMatchObject({ file: 'content/posts/bread.md', address: '/en/posts/bread' });
	});

	test('the preview dragged into the notes\' tab group: no redirects, the preview follows', async ({ app, plugin, run }) => {
		const { files, note, view } = await besideActive(app, plugin, run);
		const leaf = view.leaf as unknown as WorkspaceLeaf;
		leaf.moveTo(note.parent);
		app.workspace.trigger('layout-change');
		const leaves = app.workspace.leaves.length;
		// a Cmd/Ctrl-click while the preview is active: a new tab in the group the preview and the note share
		await app.workspace.clickInExplorer(files.bread, { newTab: true });
		await settle();
		const tab = app.workspace.leaves.at(-1)!;
		expect(app.workspace.leaves).toHaveLength(leaves + 1);
		expect(tab.detached).toBe(false);
		expect(tab.parent).toBe(note.parent);
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		// tab switches between them: nothing moves
		app.workspace.setActiveLeaf(note);
		app.workspace.setActiveLeaf(tab);
		await settle();
		expect(app.workspace.leaves).toHaveLength(leaves + 1);
		expect(leaf.view).toBe(view);
		expect(view.getState()).toMatchObject({ file: 'content/posts/bread.md', address: '/en/posts/bread' });
	});

	test('Cmd/Ctrl-click with the preview active: the note opens in a new tab beside the note\'s, which keeps its note', async ({ app, plugin, run }) => {
		const { files, note, view } = await besideActive(app, plugin, run);
		await app.workspace.clickInExplorer(files.bread, { newTab: true });
		await settle();
		const group = (view.leaf as unknown as WorkspaceLeaf).parent;
		expect(group.children).toEqual([view.leaf]);
		const tab = app.workspace.active!;
		expect(tab).not.toBe(note);
		// right after the note's tab, made there directly
		expect(tab.parent.children).toEqual([note, tab]);
		expect(app.workspace.made.at(-1)).toBe('in-parent:1');
		expect((tab.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		expect(view.getState()).toMatchObject({ file: 'content/posts/bread.md', address: '/en/posts/bread' });
	});

	test('a note opened while a redirect still looks up its page is followed', async ({ app, plugin, run }) => {
		const { files, view } = await besideActive(app, plugin, run);
		const pending = new Map<string, (a: string) => void>();
		vi.spyOn(plugin.website, 'addressOf').mockImplementation((file: string) => new Promise((r) => pending.set(file, r)));
		await app.workspace.clickInExplorer(files.bread, { newTab: true });
		await settle();
		// the redirect waits for bread's address; the user opens home meanwhile
		expect(pending.has(files.bread.path)).toBe(true);
		app.workspace.trigger('file-open', files.home);
		await settle();
		expect(view.file).toBe('pages/home.md');
		pending.get(files.home.path)!('/en/');
		pending.get(files.bread.path)!('/en/posts/bread');
		await settle();
		expect(view.getState()).toMatchObject({ file: 'pages/home.md', address: '/en/' });
	});

	test('in a pop-out window: a note opened into the preview\'s leaf goes to the note there, not to the main window\'s', async ({ app, plugin }) => {
		const { files } = await ready(app, plugin);
		const main = await openNote(app, files.pretzels);
		// a pop-out window with a note and the preview beside it
		const note = app.workspace.openPopoutLeaf();
		await note.openFile(files.home);
		app.workspace.setActiveLeaf(note);
		await plugin.places!.showBeside(note as never);
		await settle();
		const view = previews(app)[0]!;
		const leaf = view.leaf as unknown as WorkspaceLeaf;
		expect(leaf.getContainer()).toBe(note.getContainer());
		expect(leaf.getContainer()).not.toBe(app.workspace.rootSplit);
		app.workspace.setActiveLeaf(main);
		app.workspace.trigger('layout-change');
		app.workspace.setActiveLeaf(leaf);
		await leaf.openFile(files.bread);
		await settle();
		expect(leaf.view).toBeInstanceOf(WebsiteView);
		expect((leaf.view as unknown as WebsiteView).getState()).toMatchObject({ file: 'content/posts/bread.md', beside: true });
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect((main.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		expect(app.workspace.active).toBe(note);
	});

	test('"In the same tab" is unchanged: the preview tab navigates like any tab', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		plugin.settings.website.place = 'tab';
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = note.view as unknown as WebsiteView;
		expect(view.beside).toBe(false);
		expect(view.navigation).toBe(true);
		// its header keeps back and forward (back to the note)
		expect((view.containerEl as unknown as El).hasClass(BESIDE_CLASS)).toBe(false);
		const leaves = app.workspace.leaves.length;
		await app.workspace.clickInExplorer(files.bread);
		await settle();
		expect(note.view).toBeInstanceOf(MarkdownView);
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(app.workspace.leaves).toHaveLength(leaves);
		expect(previews(app)).toHaveLength(0);
	});

	test('the header: "osBase CMS Preview", the tab keeps the page\'s title; Open in browser left of Edit note and Reload', async ({ app, plugin, run }) => {
		const { view, server } = await besideActive(app, plugin, run);
		expect((view as unknown as { titleEl: El }).titleEl.text).toBe('osBase CMS Preview');
		expect(view.getDisplayText()).toBe('pretzels');
		// Obsidian puts each new header button first: the last one added is the leftmost
		expect((view as unknown as { actions: El[] }).actions.map((a) => a.attrs['icon'])).toEqual(['refresh-ccw', 'pencil-line', 'external-link']);
		expect(server.started).toHaveLength(1);
		const port = plugin.website.port!;
		actionOf(view, 'Open in browser').click();
		await settle();
		// the local server's page in the hash router's form, no configuration, no token; to the default browser, not the Web viewer
		expect(opened).toEqual([`http://127.0.0.1:${port}/#/en/posts/pretzels`]);
		expect(openTargets).toEqual(['_external']);
		// beside: the header's back and forward buttons are hidden (styles.css)
		expect((view.containerEl as unknown as El).hasClass(BESIDE_CLASS)).toBe(true);
		// a status page: the home page
		await view.follow('content/posts/unknown.md');
		await settle();
		actionOf(view, 'Open in browser').click();
		await settle();
		expect(opened.at(-1)).toBe(`http://127.0.0.1:${port}/#/en/`);
		expect(opened.join(' ')).not.toContain('tok-1');
		// no local server (Previews off, or the plugin unloading): a notice says what to do, nothing opens
		await plugin.website.stop();
		actionOf(view, 'Open in browser').click();
		await settle();
		expect(opened).toHaveLength(2);
		expect(Notice.shown.at(-1)).toBe('Turn Previews on to open the page in your browser.');
	});

	test('on a phone: no Open in browser', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		mobile();
		(globalThis as { Capacitor?: unknown }).Capacitor = undefined;
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: '' }, undefined, () => ({ ...vaultStore(app as never, MANIFEST.dir), folder: () => 'b', readText: async (f: string) => (f.endsWith('.release.json') ? JSON.stringify({ version: MANIFEST.version, sha256: '', repo: DEFAULT_RELEASE_REPO }) : '<head><title>W</title></head>'), hasIndex: async () => true, folderUrl: async () => 'app://b/' }), undefined, probeOk);
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = note.view as unknown as WebsiteView;
		expect((view as unknown as { actions: El[] }).actions.map((a) => a.attrs['icon'])).toEqual(['refresh-ccw', 'pencil-line']);
		expect((view as unknown as { titleEl: El }).titleEl.text).toBe('osBase CMS Preview');
		expect(await plugin.website.localOrigin()).toBeNull();
		await (note.view as unknown as { onClose: () => Promise<void> }).onClose();
	});
});

describe('the edges of the places and the server', () => {
	test('nothing open, a tab of another kind, a note opened again or not markdown', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		await run('switch-website-tab');
		expect(previews(app)).toEqual([]);
		const empty = app.workspace.getLeaf('tab');
		await empty.setViewState({ type: 'graph' });
		app.workspace.setActiveLeaf(empty);
		await run('switch-website-tab');
		expect((empty.view as unknown as WebsiteView).file).toBeNull();
		expect(parse(frameOf(empty.view as unknown as WebsiteView).src).address).toBe('/en/');
		// beside, from a tab without a note
		await empty.setViewState({ type: 'graph' });
		await run('show-website-beside');
		const beside = previews(app).find((v) => v.beside)!;
		expect(beside.file).toBeNull();
		const src = shown(frameOf(beside));
		app.workspace.trigger('file-open', null);
		app.workspace.trigger('file-open', { ...files.bread, extension: 'png' });
		await settle();
		expect(shown(frameOf(beside))).toBe(src);
		app.workspace.trigger('file-open', files.bread);
		await settle();
		const moved = shown(frameOf(beside));
		app.workspace.trigger('file-open', files.bread);
		await settle();
		expect(shown(frameOf(beside))).toBe(moved);
	});

	test('Edit note beside with no note tab open: a new split left of the preview, not a tab beside it', async ({ app, plugin }) => {
		const { files } = await ready(app, plugin);
		const leaf = app.workspace.getLeaf('split', 'vertical');
		await leaf.setViewState({ type: WEBSITE_VIEW, state: { file: files.bread.path, address: null, beside: true } });
		app.workspace.setActiveLeaf(leaf);
		actionOf(leaf.view as unknown as WebsiteView, 'Edit note').click();
		await settle();
		expect(app.workspace.made.at(-1)).toBe('split:vertical:before');
		expect(app.workspace.opened).toEqual(['content/posts/bread.md']);
		expect(leaf.view).toBeInstanceOf(WebsiteView);
		expect(app.workspace.active?.parent).not.toBe(leaf.parent);
	});

	test('a new build folder restarts the server on the same port; unload while it starts closes it', async ({ app, plugin }) => {
		app.enablePlugin('supabase-jump', '1.2.5', jump().instance);
		const started: Array<{ root: string; ports: readonly number[] }> = [];
		const closed: string[] = [];
		let hold: (() => void) | null = null;
		const start = async (root: string, ports: readonly number[]): Promise<WebsiteServer> => {
			started.push({ root, ports });
			if (started.length === 3) await new Promise<void>((r) => (hold = r));
			return { port: ports[0]!, root, close: async () => void closed.push(root) };
		};
		const a = dist();
		const b = path.join(tmp, 'b');
		fs.cpSync(a, b, { recursive: true });
		const info = { webapp: MANIFEST.version, sha256: '', devDist: a };
		plugin.website = new WebsitePreview(plugin, info, start);
		await plugin.website.source();
		info.devDist = b;
		await plugin.website.source();
		expect(started.map((s) => s.root)).toEqual([a, b]);
		expect(closed).toEqual([a]);
		expect(started[1]!.ports[0]).toBe(started[0]!.ports[0]);
		await plugin.website.stop();
		expect(closed).toEqual([a, b]);
		expect(await plugin.website.source()).toBeNull();
		// stopped while a server starts
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: a }, start);
		const starting = plugin.website.source();
		await settle();
		await plugin.website.stop();
		hold!();
		expect(await starting).toBeNull();
		expect(closed.at(-1)).toBe(a);
		expect(plugin.website.port).toBeNull();
	});

	test('a tab title is redrawn only where Obsidian can', async ({ app }) => {
		const { updateLeafHeader } = await import('../../src/adapters/internals');
		const leaf = app.workspace.getLeaf('tab');
		updateLeafHeader(leaf as never);
		expect(leaf.headerUpdates).toBe(1);
		expect(() => updateLeafHeader({} as never)).not.toThrow();
	});
});

describe('the frame tells its route; the plugin never reads it', () => {
	test('desktop: route messages of this frame only, in exactly that shape, title the tab and drive Edit note', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = previews(app)[0]!;
		const frame = frameOf(view);
		expect(frame.attrs['sandbox']).toBe(FRAME_SANDBOX);
		// another window, or the wrong shape: ignored
		post(null, { type: 'osbase-cms:route', path: '/en/posts/bread', title: 'Bread' });
		post(frame, { type: 'osbase-cms:route', path: 'en/posts/bread', title: 'Bread' });
		post(frame, 'osbase-cms:route');
		expect(view.address).toBe('/en/posts/pretzels');
		expect(view.getDisplayText()).toBe('pretzels');
		// the reader followed a link inside the page
		post(frame, { type: 'osbase-cms:route', path: '/en/posts/bread', title: 'Bread – Crumb & Co' });
		expect(view.address).toBe('/en/posts/bread');
		expect(view.getDisplayText()).toBe('Bread');
		// no move back to where the page already is
		const replaced = (frame.contentWindow as { location: { replaced: string[] } }).location.replaced;
		await view.show('/en/posts/bread');
		expect(replaced).toEqual([]);
		actionOf(view, 'Edit note').click();
		await settle();
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/bread.md');
		// closed: messages go nowhere
		await (view as unknown as { onClose: () => Promise<void> }).onClose();
		post(frame, { type: 'osbase-cms:route', path: '/en/', title: 'Home' });
		expect(view.address).toBe('/en/posts/bread');
	});

	test('mobile: the probe ran, so every preview is opaque; a slow or silent page never changes that', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		mobile();
		const probe = vi.fn(probeOk);
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: '' }, undefined, phoneStore(app), undefined, probe);
		await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = previews(app)[0]!;
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const silent = frameOf(view);
		expect(silent.attrs['sandbox']).toBe(OPAQUE_SANDBOX);
		silent.dispatch('load');
		await vi.advanceTimersByTimeAsync(60_000);
		vi.useRealTimers();
		await settle();
		expect(frameOf(view)).toBe(silent);
		expect(silent.attrs['sandbox']).toBe(OPAQUE_SANDBOX);
		// a second preview and a reload: the same answer, asked once
		await view.reload();
		await run('open-website');
		for (const v of previews(app)) expect(frameOf(v).attrs['sandbox']).toBe(OPAQUE_SANDBOX);
		expect(probe).toHaveBeenCalledTimes(1);
	});

	test("mobile: the probe didn't run, so previews keep Obsidian's origin for this plugin load, with a warning that says why", async ({ app, plugin, run, fileLog }) => {
		const { files } = await ready(app, plugin);
		mobile();
		// debug mode, as on the iPhone when the reason is wanted
		(plugin as unknown as { data: unknown }).data = { ...structuredClone(plugin.settings), logging: { debug: true, levels: { console: 'off' } } };
		await plugin.onExternalSettingsChange();
		const probe = vi.fn(async () => ({ isolated: false, reason: 'the probe sent no message within 3000 ms' }));
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: '' }, undefined, phoneStore(app), undefined, probe);
		await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = previews(app)[0]!;
		expect(frameOf(view).attrs['sandbox']).toBe(FRAME_SANDBOX);
		await view.reload();
		expect(frameOf(view).attrs['sandbox']).toBe(FRAME_SANDBOX);
		expect(probe).toHaveBeenCalledTimes(1);
		const log = await fileLog();
		expect(log.some((r) => r.level === 'warning' && r.message.includes("run with Obsidian's origin"))).toBe(true);
		expect(log.some((r) => r.level === 'debug' && r.message.includes('the probe sent no message within 3000 ms'))).toBe(true);
	});

	test('a note opened while the last one\'s address is looked up wins', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		const note = await openNote(app, files.pretzels);
		await run('show-on-website');
		const view = previews(app)[0]!;
		const pending = new Map<string, (a: string) => void>();
		vi.spyOn(plugin.website, 'addressOf').mockImplementation((file: string) => new Promise((r) => pending.set(file, r)));
		const slow = view.follow(files.bread.path);
		const fast = view.follow(files.home.path);
		pending.get(files.home.path)!('/en/');
		await fast;
		pending.get(files.bread.path)!('/en/posts/bread');
		await slow;
		expect(view.address).toBe('/en/');
		expect(view.file).toBe('pages/home.md');
		expect(note).toBeDefined();
	});

	test('a failed token check looks again later', async ({ app, plugin }) => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
		const j = jump({ expires: Math.floor(Date.now() / 1000) + 600 });
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const stop = plugin.website.onConfig(() => undefined);
		await plugin.website.config();
		app.plugins.plugins['supabase-jump'] = undefined;
		await vi.advanceTimersByTimeAsync(540_000);
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const asked = j.state.sessionCalls;
		await vi.advanceTimersByTimeAsync(30_000);
		expect(j.state.sessionCalls).toBe(asked + 1);
		stop();
		await plugin.website.stop();
	});

	test('Previews off: no globes, no commands, open previews close, the server stops; on again: all back without a reload', async ({ app, plugin, run }) => {
		const { files } = await ready(app, plugin);
		const closed: string[] = [];
		plugin.website = new WebsitePreview(plugin, { webapp: MANIFEST.version, sha256: '', devDist: dist() }, async (root, ports) => ({ port: ports[0]!, root, close: async () => void closed.push(root) }));
		const p = plugin as unknown as { commands: Map<string, { checkCallback?: (checking: boolean) => boolean }> };
		const tabNote = await openNote(app, files.bread);
		const note = await openNote(app, files.pretzels);
		app.workspace.trigger('layout-change');
		await run('show-on-website');
		await run('switch-website-tab');
		await settle();
		expect(previews(app).map((v) => v.beside).sort()).toEqual([false, true]);
		expect(plugin.website.port).not.toBeNull();
		expect(note.view).toBeInstanceOf(WebsiteView);
		const view = tabNote.view as MarkdownView;
		expect(view.actions.filter((a) => !a.removed).map((a) => a.attrs['icon'])).toEqual(['globe']);

		const tab = (plugin as unknown as { settingTabs: Array<{ setControlValue: (k: string, v: unknown) => Promise<void> }> }).settingTabs[0]!;
		await tab.setControlValue('website.previews', false);
		await settle();
		expect(plugin.settings.website.previews).toBe(false);
		expect(view.actions.every((a) => a.removed)).toBe(true);
		for (const id of ['show-on-website', 'switch-website-tab', 'show-website-beside', 'open-website']) expect(p.commands.get(id)?.checkCallback?.(true)).toBe(false);
		// the preview that took a note's tab is the note again; the one beside is gone
		expect(previews(app)).toHaveLength(0);
		expect((note.view as MarkdownView).file?.path).toBe('content/posts/pretzels.md');
		expect(closed).toHaveLength(1);
		expect(plugin.website.port).toBeNull();
		// a new layout does not bring the globe back, nor does a frame get a source
		app.workspace.trigger('layout-change');
		expect((note.view as MarkdownView).actions.filter((a) => !a.removed)).toHaveLength(0);
		expect(view.actions.filter((a) => !a.removed)).toHaveLength(0);
		expect(await plugin.website.source()).toBeNull();
		expect(plugin.website.port).toBeNull();

		await tab.setControlValue('website.previews', true);
		await settle();
		expect((note.view as MarkdownView).actions.filter((a) => !a.removed).map((a) => a.attrs['icon'])).toEqual(['globe']);
		expect((tabNote.view as MarkdownView).actions.filter((a) => !a.removed)).toHaveLength(1);
		for (const id of ['show-on-website', 'switch-website-tab', 'show-website-beside', 'open-website']) expect(p.commands.get(id)?.checkCallback?.(true)).toBe(true);
		await run('show-on-website');
		await settle();
		expect(previews(app)).toHaveLength(1);
		expect(plugin.website.port).not.toBeNull();
	});

	test('Previews turned off on another device: the synced settings take the globe away here too', async ({ app, plugin }) => {
		const note = await openNote(app, await app.note('content/posts/bread.md'));
		app.workspace.trigger('layout-change');
		const globes = () => (note.view as MarkdownView).actions.filter((a) => !a.removed).map((a) => a.attrs['icon']);
		expect(globes()).toEqual(['globe']);
		(plugin as unknown as { data: { website: { previews: boolean } } }).data.website.previews = false;
		await plugin.onExternalSettingsChange();
		expect(globes()).toEqual([]);
		(plugin as unknown as { data: { website: { previews: boolean } } }).data.website.previews = true;
		await plugin.onExternalSettingsChange();
		expect(globes()).toEqual(['globe']);
	});

	test('Previews off when Obsidian starts: a preview restored from the layout closes', async ({ app }) => {
		const stored = structuredClone(DEFAULT_SETTINGS);
		stored.website.previews = false;
		const restored = app.workspace.getLeaf('tab');
		const plugin = new OsbaseCmsPlugin(app as never, MANIFEST as never);
		(plugin as unknown as { data: unknown }).data = stored;
		// the layout's preview leaf, as Obsidian restores it once the view is registered
		const origReady = app.workspace.onLayoutReady.bind(app.workspace);
		app.workspace.onLayoutReady = (cb: () => void) => origReady(async () => {
			if (restored.view?.getViewType() !== WEBSITE_VIEW) await restored.setViewState({ type: WEBSITE_VIEW, state: { file: null, address: '/en/', beside: true } });
			cb();
		});
		await plugin.onload();
		await settle();
		expect((plugin as unknown as { ribbon: unknown[] }).ribbon).toEqual([]);
		expect(restored.detached).toBe(true);
		expect(previews(app)).toHaveLength(0);
		plugin.unload();
	});

	test('Previews off when Obsidian starts: tabs Obsidian has not loaded yet (deferred views) turn back into their note or close', async ({ app }) => {
		await app.note('content/posts/bread.md', { title: 'Bread' });
		const stored = structuredClone(DEFAULT_SETTINGS);
		stored.website.previews = false;
		const inTab = app.workspace.getLeaf('tab');
		inTab.view = new DeferredView(inTab, WEBSITE_VIEW, { file: 'content/posts/bread.md', address: null, beside: false });
		const beside = app.workspace.getLeaf('split', 'vertical');
		beside.view = new DeferredView(beside, WEBSITE_VIEW, { file: 'content/posts/bread.md', address: null, beside: true });
		const plugin = new OsbaseCmsPlugin(app as never, MANIFEST as never);
		(plugin as unknown as { data: unknown }).data = stored;
		await plugin.onload();
		await settle();
		expect(inTab.view).toBeInstanceOf(MarkdownView);
		expect((inTab.view as unknown as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(beside.detached).toBe(true);
		expect(app.workspace.getLeavesOfType(WEBSITE_VIEW)).toHaveLength(0);
		plugin.unload();
	});

	test('Previews turned off: tabs Obsidian has not loaded yet close too', async ({ app, plugin }) => {
		await app.note('content/posts/bread.md', { title: 'Bread' });
		const inTab = app.workspace.getLeaf('tab');
		inTab.view = new DeferredView(inTab, WEBSITE_VIEW, { file: 'content/posts/bread.md', address: '/en/posts/bread', beside: false });
		const gone = app.workspace.getLeaf('tab');
		gone.view = new DeferredView(gone, WEBSITE_VIEW, { file: 'content/posts/deleted.md', address: null, beside: false });
		const tab = (plugin as unknown as { settingTabs: Array<{ setControlValue: (k: string, v: unknown) => Promise<void> }> }).settingTabs[0]!;
		await tab.setControlValue('website.previews', false);
		await settle();
		expect((inTab.view as unknown as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(gone.detached).toBe(true);
		expect(app.workspace.getLeavesOfType(WEBSITE_VIEW)).toHaveLength(0);
	});

	test('Previews off: a preview opened later (history, a deferred tab loading) reverts to its note or closes', async ({ app, plugin }) => {
		await app.note('content/posts/bread.md', { title: 'Bread' });
		plugin.settings.website.previews = false;
		const back = app.workspace.getLeaf('tab');
		await back.setViewState({ type: WEBSITE_VIEW, state: { file: 'content/posts/bread.md', address: null, beside: false } });
		const beside = app.workspace.getLeaf('split', 'vertical');
		await beside.setViewState({ type: WEBSITE_VIEW, state: { file: 'content/posts/bread.md', address: null, beside: true } });
		await settle();
		expect((back.view as unknown as MarkdownView).file?.path).toBe('content/posts/bread.md');
		expect(beside.detached).toBe(true);
		// nothing was loaded for them
		expect(plugin.website.port).toBeNull();
	});

	test('closed note views lose their globe entry', async ({ app, plugin }) => {
		const { files } = await ready(app, plugin);
		const a = await openNote(app, files.pretzels);
		await openNote(app, files.bread);
		const places = new WebsitePlaces(plugin);
		places.decorate();
		expect(places.decorated).toBe(2);
		a.detach();
		places.decorate();
		expect(places.decorated).toBe(1);
	});
});

describe('the isolation probe', () => {
	/** A window with a body that keeps the probe's frame; `answer` is what the frame's script does. */
	function host(answer: (frame: { contentWindow: object }, h: EventTarget) => void) {
		const events = new EventTarget();
		const frames: Array<{ attrs: Record<string, string>; src: string; removed: boolean; contentWindow: object }> = [];
		const h = {
			addEventListener: events.addEventListener.bind(events),
			removeEventListener: events.removeEventListener.bind(events),
			document: {
				createElement: () => {
					const frame = {
						attrs: {} as Record<string, string>,
						style: {} as Record<string, string>,
						src: '',
						removed: false,
						contentWindow: {},
						setAttribute(k: string, v: string) {
							this.attrs[k] = v;
						},
						remove() {
							this.removed = true;
						},
					};
					frames.push(frame);
					return frame;
				},
				body: { appendChild: (f: { contentWindow: object }) => queueMicrotask(() => answer(f, events)) },
			},
		};
		return { h: h as unknown as ProbeHost, frames };
	}
	const say = (target: EventTarget, source: object, data: unknown) => target.dispatchEvent(Object.assign(new Event('message'), { source, data }));

	test('its module script ran in an opaque frame from the build folder: isolated', async ({ app }) => {
		const store = { ...vaultStore(app as never, MANIFEST.dir), folderUrl: async () => 'app://local/b/' };
		const { h, frames } = host((f, t) => {
			say(t, {}, { type: 'osbase-cms:probe' });
			say(t, f.contentWindow, { type: 'other' });
			say(t, f.contentWindow, { type: 'osbase-cms:probe' });
		});
		await expect(probeIsolation(store, 'b', h, 1000)).resolves.toEqual({ isolated: true, reason: 'the probe ran' });
		expect(await app.vault.adapter.read('b/osbase-cms-probe.js')).toContain("type: 'osbase-cms:probe'");
		expect(frames[0]!.attrs['sandbox']).toBe(OPAQUE_SANDBOX);
		expect((frames[0] as unknown as { className: string }).className).toBe('osbase-cms-website-probe');
		expect(frames[0]!.src.startsWith('blob:')).toBe(true);
		expect(frames[0]!.removed).toBe(true);
		expect(resolveObjectURL(frames[0]!.src)).toBeUndefined();
	});

	test('no message in time, a failed write or no DOM: not isolated, with the reason', async ({ app }) => {
		const store = { ...vaultStore(app as never, MANIFEST.dir), folderUrl: async () => 'app://local/b/' };
		const silent = host(() => undefined);
		await expect(probeIsolation(store, 'b', silent.h, 20)).resolves.toEqual({ isolated: false, reason: 'the probe sent no message within 20 ms' });
		expect(silent.frames[0]!.removed).toBe(true);
		const broken = { ...store, writeText: async () => Promise.reject(new Error('read-only')) };
		await expect(probeIsolation(broken, 'b', silent.h, 20)).resolves.toEqual({ isolated: false, reason: 'read-only' });
		const noDom = { addEventListener: () => undefined, removeEventListener: () => undefined, document: {} } as unknown as ProbeHost;
		const r = await probeIsolation(store, 'b', noDom, 20);
		expect(r.isolated).toBe(false);
		expect(r.reason).not.toBe('');
	});
});
