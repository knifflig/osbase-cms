/**
 * The website preview's status pages (src/ui/views/status.ts in src/ui/views/website.ts): the setup
 * helper step by step with its fixes and its live checks, "not on the website" for each reason, and
 * "can't load". The places and the frame itself: ./website-preview.test.ts.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import { enablePluginAndSave, openSettingsTab } from '../../src/adapters/internals';
import { readShell } from '../../src/adapters/jump';
import { WebsiteServerError } from '../../src/core/errors';
import { SETUP_SQL } from '../../src/core/sql/bundle';
import { checksumUrl, customAppZip, zipUrl } from '../../src/core/website/release';
import { fromBase64url } from '../../src/core/website/url';
import { LOOKUP_FAILED, WebsitePreview } from '../../src/features/website/preview';
import { autosetup } from '../../src/features/structure/manage';
import { REQUIRED_API } from '../../src/features/website/setup-steps';
import { FindingsModal } from '../../src/features/check/findings-modal';
import type OsbaseCmsPlugin from '../../src/main';
import { CopyModal } from '../../src/ui/modals/copy';
import { formatDay } from '../../src/ui/views/status';
import { SETUP_RECHECK_MS, SETUP_WATCH_MS, WEBSITE_VIEW, WebsiteView } from '../../src/ui/views/website';
import { FakeStyleSheet, opened } from '../setup';
import { expect, MANIFEST, settle, test } from '../fixtures';
import { type El, gates, type MockApp, Modal, Notice, requested, responses, type TFile, type WorkspaceLeaf } from '../mocks/obsidian';

let tmp: string;
beforeEach(() => {
	tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osbase-status-'));
});
afterEach(() => {
	fs.rmSync(tmp, { recursive: true, force: true });
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const ROWS = [
	{ file_path: 'pages/home.md', path: '/en/', lang: 'en' },
	{ file_path: 'content/posts/pretzels.md', path: '/en/posts/pretzels', lang: 'en' },
];
/** The class of a page's main button: the app's primary Button (pkg/webapp/status.css, from the pinned web app). */
const CTA = 'osbase-cms-status-button is-cta';
const SHELL = { sites: [{ site: 'crumb-co', lang: 'en', main: true, home_path: '/en/' }], menus: [], theme_css: '', live: false, api_version: REQUIRED_API };

/** A stand-in for SupaBase Jump whose settings, sign-in and cms_shell answer a test changes. */
function jump() {
	const state = {
		settings: { supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_publishable_k', vaultId: 'Crumb & Co' } as Record<string, unknown>,
		token: 'tok-1' as string | null,
		shell: { data: SHELL as unknown, error: null as unknown },
		shellCalls: 0,
		/** cms_shell rejects (offline). */
		shellThrows: false,
		/** cms_shell waits for this before it answers. */
		shellGate: null as Promise<void> | null,
		rows: ROWS as unknown[],
		/** cms_note_paths rejects (offline). */
		pathsThrow: false,
		/** What cms_site_key answers: by default the vault is registered under the key made from its vault id. */
		siteKey: { data: 'crumb-co' as unknown, error: null as unknown },
		/** The sites cms_shell and cms_note_paths were asked for. */
		sites: [] as unknown[],
	};
	const client = {
		auth: { getSession: async () => ({ data: { session: state.token === null ? null : { access_token: state.token, expires_at: 2_000_000_000 } }, error: null }) },
		rpc: async (fn: string, args: Record<string, unknown>) => {
			if (fn === 'cms_site_key') return state.siteKey;
			state.sites.push(args['p_vault_id']);
			if (fn === 'cms_shell') {
				state.shellCalls++;
				if (state.shellGate !== null) await state.shellGate;
				if (state.shellThrows) throw new TypeError('Failed to fetch https://abc.supabase.co/rest/v1/rpc/cms_shell');
				return state.shell;
			}
			if (state.pathsThrow) throw new TypeError('Failed to fetch');
			return { data: state.rows, error: null };
		},
	};
	const instance = { settings: state.settings, connection: { client: client as unknown } };
	return { state, instance };
}

/** Writes info records to the log file, as debug mode does. */
function logInfo(plugin: OsbaseCmsPlugin): void {
	plugin.settings.logging.debug = true;
	plugin.settings.logging.levels.file = 'info';
	plugin.logs.apply(plugin.settings.logging);
}

/** Obsidian's settings window, as far as the setup helper opens it. */
function settingsWindow(app: MockApp): string[] {
	const tabs: string[] = [];
	(app as unknown as { setting: unknown }).setting = { open: () => tabs.push('open'), openTabById: (id: string) => tabs.push(id) };
	return tabs;
}

function fakeServer(plugin: OsbaseCmsPlugin, fail: { now: boolean } = { now: false }, now?: () => number): void {
	const dir = path.join(tmp, 'dist');
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, 'index.html'), '<html><head><title>Website</title></head></html>');
	plugin.website = new WebsitePreview(plugin, { webapp: '', sha256: '', devDist: dir }, async (root, ports) => {
		if (fail.now) throw new WebsiteServerError('listen', new Error('EADDRINUSE'));
		return { port: ports[0]!, root, close: async () => undefined };
	}, undefined, now);
}

async function openPreview(app: MockApp, file: TFile | null): Promise<WebsiteView> {
	const leaf: WorkspaceLeaf = app.workspace.getLeaf('tab');
	await leaf.setViewState({ type: WEBSITE_VIEW, state: { file: file?.path ?? null, address: null, beside: false } });
	await settle();
	return leaf.view as unknown as WebsiteView;
}

function root(view: WebsiteView): El {
	return view.contentEl as unknown as El;
}

/** The text of what is in the view (the mock keeps removed elements, flagged). */
function text(view: WebsiteView): string {
	const walk = (e: El): string[] => (e.removed ? [] : [e.text, ...e.children.flatMap(walk)].filter((t) => t !== ''));
	return walk(root(view)).join(' ');
}

function find(view: WebsiteView, pred: (e: El) => boolean): El | null {
	return root(view).find((e) => !e.removed && pred(e));
}

function button(view: WebsiteView, label: string): El | null {
	return find(view, (e) => e.tag === 'button' && e.allText().join(' ') === label);
}

async function click(view: WebsiteView, label: string): Promise<void> {
	const b = button(view, label);
	if (b === null) throw new Error(`no button ${label} in: ${text(view)}`);
	b.click();
	await settle();
}

function frame(view: WebsiteView): El | null {
	return find(view, (e) => e.tag === 'iframe');
}

/** The step marked current in the checklist and its text. */
function currentStep(view: WebsiteView): string {
	const li = find(view, (e) => e.tag === 'li' && e.attrs['aria-current'] === 'step');
	return li === null ? '' : li.allText().join(' ');
}

describe('the setup helper', () => {
	test('walks through every step, each with its fix, and loads the website when all are done', async ({ app, plugin, fileLog }) => {
		logInfo(plugin);
		fakeServer(plugin);
		const tabs = settingsWindow(app);
		const home = await app.note('pages/home.md');
		const view = await openPreview(app, home);

		// nothing installed
		expect(frame(view)).toBeNull();
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe('Set up your website');
		expect(currentStep(view)).toBe('Next step:  Install SupaBase Jump It syncs your notes with your own Supabase project. Your website reads them from there. Install');
		expect(text(view)).toContain('0 of 5 done');
		expect(find(view, (e) => e.attrs['role'] === 'progressbar')?.attrs['aria-valuenow']).toBe('0');
		expect(find(view, (e) => e.tag === 'ol')?.children.map((li) => li.cls)).toEqual([
			'osbase-cms-status-step is-current',
			'osbase-cms-status-step is-waiting',
			'osbase-cms-status-step is-waiting',
			'osbase-cms-status-step is-waiting',
			'osbase-cms-status-step is-waiting',
		]);
		expect(button(view, 'Install')?.cls).toBe(CTA);
		// the foot holds the page's Check again: a rule over it, not is-bare
		expect(find(view, (e) => e.cls === 'osbase-cms-status-foot')?.find((e) => e.tag === 'button')).not.toBeNull();
		await click(view, 'Install');
		expect(opened).toEqual(['obsidian://show-plugin?id=supabase-jump']);

		// installed, turned off: Turn on turns it on and keeps it on
		const j = jump();
		app.plugins.manifests['supabase-jump'] = { version: '1.2.5' };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain("Turn on SupaBase Jump It's installed, but turned off.");
		// the live region says it a moment after the page is drawn, so screen readers announce it
		const region = find(view, (e) => e.attrs['aria-live'] === 'polite')!;
		expect(region.text).toBe('');
		await new Promise((r) => setTimeout(r, 60));
		expect(region.text).toBe('1 of 5 done. Next: Turn on SupaBase Jump.');
		expect(find(view, (e) => e.tag === 'li' && e.cls?.includes('is-fresh') === true)?.allText().join(' ')).toBe('Done:  SupaBase Jump is installed');
		const turnedOn: string[] = [];
		(app.plugins as unknown as { enablePluginAndSave: (id: string) => Promise<boolean> }).enablePluginAndSave = async (id) => {
			turnedOn.push(id);
			app.enablePlugin(id, '1.2.5', { settings: {}, connection: { client: null } });
			return true;
		};
		await click(view, 'Turn on');
		expect(turnedOn).toEqual(['supabase-jump']);

		// on, not set up: each missing setting says what to add; the fix opens Jump's settings
		expect(currentStep(view)).toContain("Connect your Supabase project Add your project's URL in SupaBase Jump's settings.");
		await click(view, 'Open SupaBase Jump settings');
		expect(tabs).toEqual(['open', 'supabase-jump']);
		const steps: Array<[Record<string, unknown>, string]> = [
			[{ supabaseUrl: 'https://abc.supabase.co' }, "Add your project's Anon key"],
			[{ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'k' }, 'so this vault gets its vault ID'],
			[{ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'k', vaultId: 'Crumb & Co', syncConfigFolder: false }, 'turn on Sync settings, themes and plugins'],
			[{ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'k', vaultId: 'Crumb & Co' }, 'Sign in to SupaBase Jump.'],
		];
		for (const [settings, says] of steps) {
			app.plugins.plugins['supabase-jump'] = { settings, connection: { client: null } };
			await click(view, 'Check again');
			expect(currentStep(view)).toContain(says);
		}
		// signed in, but the client has no session yet: still the sign-in
		j.state.token = null;
		app.plugins.plugins['supabase-jump'] = j.instance;
		await click(view, 'Check again');
		expect(currentStep(view)).toContain('Sign in to SupaBase Jump.');
		j.state.token = 'tok-1';

		// the database: not set up, older, not answering
		j.state.shell = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.cms_shell' } };
		await click(view, 'Check again');
		// one sentence for a database never set up and one set up before cms_shell (version 4)
		expect(currentStep(view)).toContain("Set up the database Run the setup SQL in your project's SQL editor: it sets up your database or brings it up to date.");
		// Copy copies, and says where to paste it
		const copied: string[] = [];
		vi.stubGlobal('navigator', { clipboard: { writeText: async (t: string) => void copied.push(t) } });
		const modals = Modal.opened.length;
		await click(view, 'Copy setup SQL');
		expect(copied).toEqual([SETUP_SQL]);
		expect(Notice.shown.at(-1)).toBe('Copied the setup SQL. Paste it into a new query in the SQL editor of your Supabase project and run it.');
		expect(Modal.opened).toHaveLength(modals);
		// a clipboard that refuses: the box with the SQL to copy by hand
		vi.stubGlobal('navigator', { clipboard: { writeText: async () => Promise.reject(new Error('NotAllowedError')) } });
		await click(view, 'Copy setup SQL');
		const setupModal = Modal.opened.at(-1) as unknown as CopyModal;
		expect(setupModal).toBeInstanceOf(CopyModal);
		expect(setupModal.text).toBe(SETUP_SQL);
		vi.stubGlobal('navigator', { clipboard: { writeText: async (t: string) => void copied.push(t) } });
		j.state.shell = { data: { ...SHELL, api_version: '0.1' }, error: null };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain('set up for an older version of osBase CMS');
		// not answering is no step to take: the website can't load, Try again checks again
		j.state.shell = { data: null, error: new TypeError('Failed to fetch') };
		await click(view, 'Check again');
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe("The website can't load");
		expect(text(view)).toContain("Your Supabase project didn't answer. Check your connection, then try again.");
		expect(text(view)).not.toContain('Set up your website');

		// the site: not registered, no home page
		j.state.shell = { data: { ...SHELL, sites: [] }, error: null };
		await click(view, 'Try again');
		expect(currentStep(view)).toContain('Run the registration SQL');
		await click(view, 'Copy registration SQL');
		expect(copied.at(-1)).toBe("select cms.register_site('Crumb & Co');\n");
		expect(Notice.shown.at(-1)).toBe('Copied the registration SQL. Paste it into a new query in the SQL editor of your Supabase project and run it.');
		// no home page in the database, and the vault's is a draft (a page without draft is one)
		j.state.shell = { data: { ...SHELL, sites: [{ main: true, home_path: null }] }, error: null };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain("Your home page is a draft, so your website can't show it yet. Publish it (untick draft in its properties)");
		expect(text(view)).toContain('4 of 5 done');
		await click(view, 'Publish home page');
		expect(app.metadataCache.getFileCache(home)?.frontmatter?.['draft']).toBe(false);

		// every step done: the website loads by itself, at the note's page
		j.state.shell = { data: SHELL, error: null };
		await click(view, 'Check again');
		expect(frame(view)?.src).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#\/en\/&cms=/);
		expect(text(view)).not.toContain('Set up your website');

		// each change of the current step is logged once, at info, without URLs or keys
		const logged = (await fileLog()).filter((r) => r.message.startsWith('The website is not set up'));
		expect(logged.every((r) => r.level === 'info')).toBe(true);
		expect(logged.map((r) => r.props['step'])).toContain('database');
		expect(JSON.stringify(logged)).not.toContain('abc.supabase.co');
		expect((await fileLog()).some((r) => r.message === 'The website is set up.')).toBe(true);
		await plugin.website.stop();
	});

	test('no home page, and a Home page setting Autosetup creates no page for (empty, or another note): the helper points to the setting', async ({ app, plugin }) => {
		fakeServer(plugin);
		const tabs = settingsWindow(app);
		const j = jump();
		j.state.shell = { data: { ...SHELL, sites: [{ main: true, home_path: null }] }, error: null };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		for (const home of ['', 'pages/start.md']) {
			plugin.settings.site.languages[0]!.home = home;
			// Autosetup would create nothing for it
			await autosetup(plugin);
			expect(app.vault.getFileByPath('pages/home.md')).toBeNull();
			expect(app.vault.getFileByPath('pages/start.md')).toBeNull();
			const view = await openPreview(app, null);
			expect(currentStep(view)).toContain('Your website needs a home page, and the Home page setting names no note in your vault. Choose your home page in the CMS settings: Website, then Home page.');
			expect(button(view, 'Run Autosetup')).toBeNull();
			expect(button(view, 'Open CMS settings')?.cls).toBe(CTA);
			tabs.length = 0;
			await click(view, 'Open CMS settings');
			expect(tabs).toEqual(['open', MANIFEST.id]);
			view.leaf.detach();
		}
		await plugin.website.stop();
	});

	test("no home page: Autosetup creates one as a draft, and the helper then asks to publish it, not to run Autosetup again", async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: { ...SHELL, sites: [{ main: true, home_path: null }] }, error: null };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain('Your website needs a home page. Autosetup creates it');
		await click(view, 'Run Autosetup');
		expect(Notice.shown.at(-1)).toMatch(/^Created .*pages\/home\.md/);
		const home = app.vault.getFileByPath('pages/home.md')!;
		expect(app.metadataCache.getFileCache(home)?.frontmatter?.['draft']).toBe(true);
		// Run Autosetup again would only say "Everything is set up": the step says to publish the page
		expect(currentStep(view)).toContain("Your home page is a draft, so your website can't show it yet. Publish it (untick draft in its properties), then give SupaBase Jump a moment to sync.");
		expect(button(view, 'Run Autosetup')).toBeNull();
		expect(button(view, 'Publish home page')?.cls).toBe(CTA);
		await click(view, 'Open home page');
		expect(app.workspace.opened.at(-1)).toBe('pages/home.md');
		// in a new tab: the setup helper stays
		expect(app.workspace.made.at(-1)).toBe('tab');
		// as in Obsidian, the metadataCache reads the note again only after processFrontMatter has returned:
		// the check after Publish home page waits for it
		app.metadataCache.lag = true;
		await click(view, 'Publish home page');
		expect(app.metadataCache.getFileCache(home)?.frontmatter?.['draft']).toBe(true);
		app.metadataCache.index();
		await settle();
		expect(app.metadataCache.getFileCache(home)?.frontmatter?.['draft']).toBe(false);
		expect(app.metadataCache.listeners('changed')).toBe(0);
		expect(Notice.shown.at(-1)).toBe('Published your home page pages/home.md. Give SupaBase Jump a moment to sync it.');
		// published in the vault, not in the database yet: wait for the sync
		expect(currentStep(view)).toContain("Your home page hasn't reached your website yet. Give SupaBase Jump a moment to sync.");
		expect(button(view, 'Open home page')).not.toBeNull();
		// synced: the website loads
		j.state.shell = { data: SHELL, error: null };
		await click(view, 'Check again');
		expect(frame(view)).not.toBeNull();
		await plugin.website.stop();
	});

	test('checks again when SupaBase Jump changes, when Obsidian gets the focus, and now and then', async ({ app, plugin }) => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: null, error: { code: 'PGRST202' } };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain('Set up the database');
		const calls = j.state.shellCalls;
		// nothing changed: no database call
		vi.advanceTimersByTime(SETUP_WATCH_MS);
		await settle();
		expect(j.state.shellCalls).toBe(calls);
		// now and then, the database too
		vi.advanceTimersByTime(SETUP_RECHECK_MS);
		await settle();
		expect(j.state.shellCalls).toBe(calls + 1);
		// the window gets the focus back (from the SQL editor)
		window.dispatchEvent(new Event('focus'));
		await settle();
		expect(j.state.shellCalls).toBe(calls + 2);
		// Jump's settings change: checked at once
		j.state.shell = { data: SHELL, error: null };
		j.state.settings['syncConfigFolder'] = true;
		vi.advanceTimersByTime(SETUP_WATCH_MS);
		await settle();
		expect(frame(view)?.src).toMatch(/#\/en\/&cms=/);
		// the page is gone: no more checks
		const after = j.state.shellCalls;
		vi.advanceTimersByTime(SETUP_RECHECK_MS * 2);
		window.dispatchEvent(new Event('focus'));
		await settle();
		expect(j.state.shellCalls).toBe(after);
		await plugin.website.stop();
	});

	test('a sign-in while the helper waits for it loads the website', async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.token = null;
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain('Sign in to SupaBase Jump.');
		j.state.token = 'tok-2';
		await plugin.website.refreshToken();
		await settle();
		expect(frame(view)).not.toBeNull();
		await plugin.website.stop();
	});

	test('a vault registered under its own key (dev): the setup helper checks that site and the website loads it', async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.siteKey = { data: 'dev', error: null };
		j.state.shell = { data: { ...SHELL, sites: [{ site: 'dev', lang: 'en', main: true, home_path: '/en/' }] }, error: null };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, await app.note('pages/home.md'));
		expect(frame(view)).not.toBeNull();
		expect(j.state.sites.length).toBeGreaterThan(0);
		expect(new Set(j.state.sites)).toEqual(new Set(['dev']));
		const config = JSON.parse(fromBase64url(/&cms=([\w-]+)$/.exec(frame(view)!.src)![1]!)) as { site: string };
		expect(config.site).toBe('dev');
		// a transient error of cms_site_key: the key found is kept, the setup helper still checks dev
		j.state.siteKey = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
		j.state.sites = [];
		expect((await plugin.website.setup.check()).steps.every((s) => s.status === 'done')).toBe(true);
		expect(j.state.sites).toEqual(['dev']);
		// unregistered meanwhile (the database answers null to the owner): the site step is to register
		j.state.siteKey = { data: null, error: null };
		j.state.sites = [];
		const progress = await plugin.website.setup.check();
		expect(progress.steps.find((s) => s.id === 'database')?.status).toBe('done');
		expect(progress.steps.find((s) => s.id === 'site')).toMatchObject({ status: 'current', hint: 'unregistered' });
		expect(j.state.sites).toEqual(['crumb-co']);
		await plugin.website.stop();
	});

	test("an unregistered vault whose key from the vault id is a stranger's site: the setup helper asks to register it, the preview shows no frame", async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		// cms_shell answers for the slug (a stranger's published site); cms_site_key answers null to this owner
		j.state.siteKey = { data: null, error: null };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const progress = await plugin.website.setup.check();
		expect(progress.ready).toBe(false);
		expect(progress.steps.find((s) => s.id === 'site')).toMatchObject({ status: 'current', hint: 'unregistered' });
		expect(j.state.sites).toEqual(['crumb-co']);
		const view = await openPreview(app, await app.note('pages/home.md'));
		expect(frame(view)).toBeNull();
		await expect(plugin.website.config()).rejects.toMatchObject({ code: 'website-unregistered' });
		expect(await plugin.website.addressOf('pages/home.md')).toBeNull();
		await plugin.website.stop();
	});

	test("fixes that can't run say what to do instead", async ({ app, plugin }) => {
		fakeServer(plugin);
		app.plugins.manifests['supabase-jump'] = { version: '1.2.5' };
		const view = await openPreview(app, null);
		// no enablePluginAndSave in this Obsidian
		await click(view, 'Turn on');
		expect(Notice.shown.at(-1)).toBe('Could not turn on SupaBase Jump. Turn it on yourself in Settings → Community plugins.');
		await expect(enablePluginAndSave(app as never, 'x')).rejects.toMatchObject({ code: 'plugin-enable', message: 'Could not turn on x.' });
		const registry = app.plugins as unknown as { enablePluginAndSave: (id: string) => Promise<boolean> };
		registry.enablePluginAndSave = async () => false;
		await expect(enablePluginAndSave(app as never, 'supabase-jump')).rejects.toMatchObject({ code: 'plugin-enable' });
		registry.enablePluginAndSave = async () => Promise.reject(new Error('broken'));
		await expect(enablePluginAndSave(app as never, 'supabase-jump', 'SupaBase Jump')).rejects.toMatchObject({ code: 'plugin-enable', message: 'Could not turn on SupaBase Jump.' });
		// no settings window to open
		expect(() => openSettingsTab(app as never, 'supabase-jump')).toThrow(expect.objectContaining({ code: 'internal-api' }));
		await plugin.website.stop();
	});

	test('a client that throws is an unreachable database; no client, no answer', async ({ app }) => {
		app.enablePlugin('supabase-jump', '1.2.5', { settings: {}, connection: { client: { auth: { getSession: async () => ({}) }, rpc: () => Promise.reject(new Error('offline')) } } });
		expect(await readShell(app as never, 'crumb-co')).toMatchObject({ data: null, error: expect.any(Error) });
		app.enablePlugin('supabase-jump', '1.2.5', { settings: {}, connection: { client: { auth: { getSession: async () => ({}) }, rpc: async () => ({}) } } });
		expect(await readShell(app as never, 'crumb-co')).toEqual({ data: null, error: null });
		app.enablePlugin('supabase-jump', '1.2.5', { settings: {}, connection: null });
		expect(await readShell(app as never, 'crumb-co')).toBeNull();
	});
});

describe('not on the website', () => {
	async function ready(app: MockApp, plugin: OsbaseCmsPlugin) {
		fakeServer(plugin);
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		return j;
	}

	test('a note outside the CMS: its name, the reason, Open CMS settings and Home page; logged at info', async ({ app, plugin, fileLog }) => {
		logInfo(plugin);
		await ready(app, plugin);
		const tabs = settingsWindow(app);
		const loose = await app.note('Loose idea.md');
		const view = await openPreview(app, loose);
		expect(frame(view)).toBeNull();
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe('Loose idea');
		expect(text(view)).toContain("This note isn't in one of your website's folders, so it isn't published.");
		expect(find(view, (e) => e.attrs['data-icon'] === 'folder-x')).not.toBeNull();
		expect(view.getDisplayText()).toBe('Loose idea');
		await click(view, 'Open CMS settings');
		expect(tabs).toEqual(['open', 'osbase-cms']);
		expect((await fileLog()).filter((r) => r.message.includes('is not on the website')).map((r) => [r.level, r.message])).toContainEqual(['info', 'Loose idea.md is not on the website: outside']);
		// Home page: the website at its home
		await click(view, 'Home page');
		expect(frame(view)?.src).toMatch(/#\/en\/&cms=/);
		expect(text(view)).not.toContain('Loose idea');
		await plugin.website.stop();
	});

	test('each reason has its sentence and its action', async ({ app, plugin }) => {
		const j = await ready(app, plugin);
		plugin.settings.collections.items.push({ ...plugin.settings.collections.items[0]!, name: 'tools', folder: 'tools', public: false });
		const view = await openPreview(app, await app.note('pages/home.md'));
		expect(frame(view)).not.toBeNull();
		const cases: Array<[string, Record<string, unknown>, string, string | null]> = [
			['content/recipes/bread.md', {}, "This note's folder isn't a content base or collection yet", 'Open CMS settings'],
			['collections/tools/oven.md', {}, 'The entries of this collection have no page of their own.', 'Open CMS settings'],
			['collections/media/photo.md', {}, 'The entries of this collection have no page of their own.', null],
			['pages/about.md', {}, "This note hasn't reached the website yet. SupaBase Jump may still be syncing it. It's a draft, so only you and the people you share it with see it.", 'Check again'],
			['pages/later.md', { draft: false, date: '2999-01-05' }, `SupaBase Jump may still be syncing it. Visitors see it from ${formatDay('2999-01-05')}.`, 'Check again'],
			['pages/gone.md', { draft: false, expires: '2001-01-05 10:00' }, `SupaBase Jump may still be syncing it. Visitors stopped seeing it on ${formatDay('2001-01-05 10:00')}.`, 'Check again'],
			['content/posts/undated.md', {}, 'Something in this note keeps it off the website.', 'Show issues'],
			['content/posts/fresh.md', { draft: false, date: '2020-01-01' }, "This note hasn't reached the website yet. SupaBase Jump may still be syncing it.", 'Check again'],
		];
		for (const [p, fm, says, act] of cases) {
			const note = await app.note(p, fm);
			await view.follow(note.path);
			await settle();
			expect(text(view)).toContain(says);
			expect(frame(view)?.isShown()).toBe(false);
			if (act !== null) expect(button(view, act)?.cls).toBe(CTA);
			// media entries never get a page: only Home page
			else expect(find(view, (e) => e.tag === 'button')?.allText().join(' ')).toBe('Home page');
			expect(button(view, 'Home page')).not.toBeNull();
			expect(button(view, 'Show the draft')).toBeNull();
		}
		await click(view, 'Check again');
		expect(text(view)).toContain("hasn't reached the website yet");
		await view.follow('content/posts/undated.md');
		await click(view, 'Show issues');
		expect(Modal.opened.at(-1)).toBeInstanceOf(FindingsModal);
		// signed out meanwhile: Reload looks the note up again and finds the sign-in missing
		j.instance.connection.client = null;
		// Reload looks the note up again
		await (view as unknown as { reload: () => Promise<void> }).reload();
		expect(text(view)).toContain('Set up your website');
		await plugin.website.stop();
	});

	test('a note that was deleted meanwhile: its name from the path', async ({ app, plugin }) => {
		await ready(app, plugin);
		const view = await openPreview(app, await app.note('pages/home.md'));
		await view.follow('notes/Gone.md');
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe('Gone');
		expect(formatDay('soon')).toBe('soon');
		await plugin.website.stop();
	});
});

describe("the website can't load", () => {
	test("says the error's own message, no notice; Try again loads it", async ({ app, plugin }) => {
		const fail = { now: true };
		fakeServer(plugin, fail);
		app.enablePlugin('supabase-jump', '1.2.5', jump().instance);
		const view = await openPreview(app, await app.note('pages/home.md'));
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe("The website can't load");
		expect(text(view)).toContain(new WebsiteServerError('listen').userMessage);
		expect(find(view, (e) => e.attrs['data-icon'] === 'cloud-off')).not.toBeNull();
		expect(Notice.shown).toEqual([]);
		fail.now = false;
		await click(view, 'Try again');
		expect(frame(view)?.src).toMatch(/#\/en\/&cms=/);
		await plugin.website.stop();
	});
});

describe('the status pages stay right when things go wrong', () => {
	function liveRegion(view: WebsiteView): El | null {
		return find(view, (e) => e.attrs['aria-live'] === 'polite');
	}

	test('signed in, a synced draft shows at its address; one not synced yet says so, and Check again finds it', async ({ app, plugin }) => {
		const clock = { now: 1_000_000 };
		fakeServer(plugin, undefined, () => clock.now);
		const j = jump();
		j.state.rows = [...ROWS, { file_path: 'pages/about.md', path: '/en/about', lang: 'en' }];
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		// a page without a draft property is a draft
		const view = await openPreview(app, await app.note('pages/about.md'));
		expect(frame(view)?.src).toMatch(/#\/en\/about&cms=/);
		await view.follow((await app.note('pages/new.md', { draft: true })).path);
		expect(frame(view)?.isShown()).toBe(false);
		expect(text(view)).toContain("This note hasn't reached the website yet. SupaBase Jump may still be syncing it. It's a draft, so only you and the people you share it with see it.");
		expect(button(view, 'Check again')?.cls).toBe(CTA);
		expect(button(view, 'Show the draft')).toBeNull();
		// synced meanwhile
		j.state.rows = [...j.state.rows, { file_path: 'pages/new.md', path: '/en/new', lang: 'en' }];
		clock.now += 10 * 60_000;
		await click(view, 'Check again');
		expect(frame(view)?.isShown()).toBe(true);
		expect((frame(view)!.contentWindow as { location: { href: string } }).location.href).toMatch(/#\/en\/new$/);
		await plugin.website.stop();
	});

	test("a database that fails to answer: the website can't load, not the setup helper; Try again checks again", async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.shellThrows = true;
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe("The website can't load");
		expect(text(view)).toContain("Your Supabase project didn't answer. Check your connection, then try again.");
		expect(text(view)).not.toContain('Set up your website');
		expect(button(view, 'Try again')?.cls).toBe(CTA);
		const calls = j.state.shellCalls;
		j.state.shellThrows = false;
		await click(view, 'Try again');
		expect(j.state.shellCalls).toBe(calls + 1);
		expect(frame(view)?.src).toMatch(/#\/en\/&cms=/);
		await plugin.website.stop();
	});

	test("addresses that can't be read: the website can't load, not \"not synced yet\"; Try again looks again", async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.pathsThrow = true;
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const pretzels = await app.note('content/posts/pretzels.md', { date: '2026-01-01', draft: false });
		const view = await openPreview(app, pretzels);
		expect(await plugin.website.addressOf(pretzels.path)).toBe(LOOKUP_FAILED);
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe("The website can't load");
		expect(text(view)).toContain("Your Supabase project didn't answer.");
		expect(text(view)).not.toContain("hasn't reached the website yet");
		j.state.pathsThrow = false;
		await click(view, 'Try again');
		expect(frame(view)?.src).toMatch(/#\/en\/posts\/pretzels&cms=/);
		// known addresses stay known when a later read fails; an unknown note then can't be told
		j.state.pathsThrow = true;
		expect(await plugin.website.addressOf(pretzels.path)).toBe('/en/posts/pretzels');
		await plugin.website.stop();
	});

	test('closed during a fix: nothing more happens when the fix ends', async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		app.plugins.manifests['supabase-jump'] = { version: '1.2.5' };
		let finish: (ok: boolean) => void = () => undefined;
		(app.plugins as unknown as { enablePluginAndSave: (id: string) => Promise<boolean> }).enablePluginAndSave = () => new Promise((r) => (finish = r));
		const view = await openPreview(app, null);
		const source = vi.spyOn(plugin.website, 'source');
		const check = vi.spyOn(plugin.website.setup, 'check');
		await click(view, 'Turn on');
		await (view as unknown as { onClose: () => Promise<void> }).onClose();
		// the fix ends: Jump is on and everything is set up
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		finish(true);
		await settle();
		expect(check).not.toHaveBeenCalled();
		expect(j.state.shellCalls).toBe(0);
		expect(source).not.toHaveBeenCalled();
		expect(frame(view)).toBeNull();
		expect((view as unknown as { source: unknown }).source).toBeNull();
		await plugin.website.stop();
	});

	test('closed while the helper is open: no more checks, by timer or focus', async ({ app, plugin }) => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: null, error: { code: 'PGRST202' } };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain('Set up the database');
		const removed = vi.spyOn(window, 'removeEventListener');
		const cleared = vi.spyOn(window, 'clearInterval');
		await (view as unknown as { onClose: () => Promise<void> }).onClose();
		expect(removed).toHaveBeenCalledWith('focus', expect.any(Function));
		expect(cleared).toHaveBeenCalled();
		const calls = j.state.shellCalls;
		j.state.settings['syncConfigFolder'] = true;
		vi.advanceTimersByTime(SETUP_RECHECK_MS * 2);
		window.dispatchEvent(new Event('focus'));
		await settle();
		expect(j.state.shellCalls).toBe(calls);
		await plugin.website.stop();
	});

	test("a check that throws (SupaBase Jump's state unreadable): can't load, logged at warning without URLs; nothing escapes", async ({ app, plugin, fileLog }) => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		logInfo(plugin);
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: null, error: { code: 'PGRST202' } };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain('Set up the database');
		// getJumpStatus reads Jump's settings: they throw now
		Object.defineProperty(j.instance, 'settings', {
			get: () => {
				throw new TypeError('Cannot read https://abc.supabase.co');
			},
		});
		vi.advanceTimersByTime(SETUP_WATCH_MS);
		await settle();
		expect(find(view, (e) => e.tag === 'h2')?.text).toBe("The website can't load");
		const warned = (await fileLog()).filter((r) => r.message === 'Could not check the website setup.');
		expect(warned.map((r) => r.level)).toEqual(['warning']);
		expect(JSON.stringify(warned)).not.toContain('abc.supabase.co');
		await plugin.website.stop();
	});

	test('Check again when the check itself fails: the button is not left busy, nothing escapes', async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: null, error: { code: 'PGRST202' } };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		vi.spyOn(plugin.website.setup, 'check').mockRejectedValueOnce(new Error('broken'));
		const again = button(view, 'Check again')!;
		await click(view, 'Check again');
		expect(again.attrs['aria-busy']).toBe('false');
		expect(again.hasClass('is-checking')).toBe(false);
		expect(currentStep(view)).toContain('Set up the database');
		await plugin.website.stop();
	});

	test("a note whose reason can't be told: not synced yet, with Check again", async ({ app, plugin, fileLog }) => {
		logInfo(plugin);
		fakeServer(plugin);
		app.enablePlugin('supabase-jump', '1.2.5', jump().instance);
		const view = await openPreview(app, await app.note('pages/home.md'));
		const note = await app.note('pages/about.md');
		vi.spyOn(app.metadataCache, 'getFileCache').mockImplementation(() => {
			throw new Error('cache gone');
		});
		await view.follow(note.path);
		expect(text(view)).toContain("This note hasn't reached the website yet.");
		expect(button(view, 'Check again')?.cls).toBe(CTA);
		expect((await fileLog()).some((r) => r.level === 'warning' && r.message.startsWith('Could not tell why'))).toBe(true);
		await plugin.website.stop();
	});

	test('Check again while a background check runs: its result is said and focused as a manual one', async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: null, error: { code: 'PGRST202' } };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		let open: () => void = () => undefined;
		j.state.shellGate = new Promise((r) => (open = r));
		// the window gets the focus: a background check starts and waits for the database
		window.dispatchEvent(new Event('focus'));
		await settle();
		const again = button(view, 'Check again')!;
		again.click();
		expect(again.hasClass('is-checking')).toBe(true);
		expect(again.attrs['aria-busy']).toBe('true');
		j.state.shellGate = null;
		open();
		await settle();
		await new Promise((r) => setTimeout(r, 60));
		expect(liveRegion(view)?.text).toBe('3 of 5 done. Next: Set up the database.');
		expect(button(view, 'Check again')?.focused).toBe(true);
		expect(button(view, 'Check again')?.attrs['aria-busy']).toBeUndefined();
		await plugin.website.stop();
	});

	test("the live region uses the timer of the view's own window (a pop-out has its own)", async ({ app, plugin }) => {
		fakeServer(plugin);
		const j = jump();
		j.state.shell = { data: null, error: { code: 'PGRST202' } };
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		const view = await openPreview(app, null);
		const timers: number[] = [];
		class PopoutSheet extends FakeStyleSheet {}
		const popout = {
			setTimeout: (fn: () => void, ms: number) => {
				timers.push(ms);
				fn();
				return 1;
			},
			setInterval: (fn: () => void, ms: number) => window.setInterval(fn, ms),
			clearInterval: (id: number) => window.clearInterval(id),
			CSSStyleSheet: PopoutSheet,
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
		};
		root(view).ownerDocument.defaultView = popout as unknown as Window;
		await click(view, 'Check again');
		expect(timers).toEqual([50]);
		expect(liveRegion(view)?.text).toBe('3 of 5 done. Next: Set up the database.');
		// the page's stylesheets are the pop-out window's own (a sheet can't be shared across documents)
		const host = find(view, (e) => e.cls === 'osbase-cms-website-status')!;
		const sheets = host.shadowRoot!.adoptedStyleSheets;
		expect(sheets).toHaveLength(2);
		for (const sheet of sheets) expect(sheet).toBeInstanceOf(PopoutSheet);
		expect((sheets[0] as FakeStyleSheet).text).toContain('.osbase-cms-status-step');
		await (view as unknown as { onClose: () => Promise<void> }).onClose();
		await plugin.website.stop();
	});
});

describe("the status pages in the website's design", () => {
	/** The host of the status page's shadow root and its stylesheets' text (the app's design, the theme). */
	function sheets(view: WebsiteView): { host: El; app: string; theme: string } {
		const host = find(view, (e) => e.cls === 'osbase-cms-website-status')!;
		const [app, theme] = host.shadowRoot!.adoptedStyleSheets as FakeStyleSheet[];
		return { host, app: app!.text, theme: theme!.text };
	}

	test("a shadow root with the website app's design and the theme of the settings", async ({ app, plugin }) => {
		fakeServer(plugin);
		plugin.settings.theme.preset = 'forest';
		const view = await openPreview(app, null);
		const { host, app: design, theme } = sheets(view);
		// the page itself is drawn inside the shadow root, in the app's classes
		expect(host.shadowRoot?.children[0]?.cls).toBe('osbase-cms-status-scope');
		expect(host.shadowRoot?.find((e) => e.tag === 'h2')?.text).toBe('Set up your website');
		// the app's stylesheet (pkg/webapp/status.css), its :root tokens on the shadow root's host
		expect(design).toContain('.osbase-cms-status-step');
		expect(design).toContain('Schibsted Grotesk Variable');
		expect(design).toMatch(/:host\{[^}]*--ground:/);
		expect(design).not.toMatch(/:root\b/);
		// the theme as the database makes it, on the host too
		expect(theme).toBe(':host{--ground:light-dark(#f7f8f3, #141c17);--ink:light-dark(#1b2a21, #eef2ea);--ink-muted:light-dark(#4f5e54, #a9b8ad);--signal:light-dark(#2f6b3a, #8fd19e);--rule:light-dark(#dfe5d8, #33443a);--raised:light-dark(#eef1e8, #1d2820)}');
		expect(host.attrs['data-theme']).toBe('light');
		await plugin.website.stop();
	});

	test('a saved theme restyles the open page; settings changed on disk too; a custom app changes nothing', async ({ app, plugin }) => {
		fakeServer(plugin);
		const view = await openPreview(app, null);
		expect(sheets(view).theme).toBe('');
		const host = sheets(view).host;
		plugin.settings.theme.colors.accent = '#a63d12';
		plugin.settings.theme.customCss = 'h2 { letter-spacing: 0 } :root { --radius: 0 }';
		await plugin.saveSettings();
		// the same page, restyled in place
		expect(sheets(view).host).toBe(host);
		expect(sheets(view).theme).toBe(':host{--signal:#a63d12}\nh2 { letter-spacing: 0 } :host { --radius: 0 }');
		// a custom app: the same design and theme
		plugin.settings.website.useCustomApp = true;
		plugin.settings.website.app = 'someone/app';
		await plugin.saveSettings();
		expect(sheets(view).theme).toBe(':host{--signal:#a63d12}\nh2 { letter-spacing: 0 } :host { --radius: 0 }');
		// data.json changed on disk (another device)
		await plugin.saveData({ ...plugin.settings, theme: { ...plugin.settings.theme, preset: 'plum', colors: { ...plugin.settings.theme.colors, accent: '' }, customCss: '' } });
		await plugin.onExternalSettingsChange();
		expect(sheets(view).theme).toContain(':host{--ground:light-dark(#fbf8fb, #1c1420)');
		// a closed view hears no more
		await (view as unknown as { onClose: () => Promise<void> }).onClose();
		plugin.settings.theme.preset = 'ocean';
		await plugin.saveSettings();
		expect(sheets(view).theme).toContain('#fbf8fb');
		await plugin.website.stop();
	});

	test("light or dark follows Obsidian's theme", async ({ app, plugin }) => {
		fakeServer(plugin);
		const view = await openPreview(app, null);
		const { host } = sheets(view);
		const scope = host.shadowRoot!.children[0]!;
		expect([host.attrs['data-theme'], scope.attrs['data-theme']]).toEqual(['light', 'light']);
		const body = { classList: { contains: (c: string) => c === 'theme-dark' } };
		(root(view).ownerDocument as unknown as { body: unknown }).body = body;
		app.workspace.trigger('css-change');
		expect([host.attrs['data-theme'], scope.attrs['data-theme']]).toEqual(['dark', 'dark']);
		// a page drawn later starts dark
		await click(view, 'Check again');
		expect(sheets(view).host.attrs['data-theme']).toBe('dark');
		await plugin.website.stop();
	});

	test('redraws keep the host, its shadow root and its sheets; the app sheet is made once per window', async ({ app, plugin }) => {
		fakeServer(plugin);
		const view = await openPreview(app, null);
		const host = sheets(view).host;
		const shadow = host.shadowRoot!;
		const [design, theme] = shadow.adoptedStyleSheets;
		const made = FakeStyleSheet.made;
		/** The status hosts in the view (the mock keeps removed elements, flagged). */
		const hosts = (): El[] => {
			const all = (e: El): El[] => [...(e.cls === 'osbase-cms-website-status' && !e.removed ? [e] : []), ...e.children.flatMap(all)];
			return all(root(view));
		};
		// the setup helper again, a theme change, light or dark, a reload
		await click(view, 'Check again');
		await click(view, 'Check again');
		plugin.settings.theme.preset = 'forest';
		await plugin.saveSettings();
		app.workspace.trigger('css-change');
		await view.reload();
		expect(text(view)).toContain('Set up your website');
		expect(hosts()).toHaveLength(1);
		expect(hosts()[0]).toBe(host);
		expect(host.shadowRoot).toBe(shadow);
		expect(shadow.adoptedStyleSheets[0]).toBe(design);
		expect(shadow.adoptedStyleSheets[1]).toBe(theme);
		expect((theme as FakeStyleSheet).text).toContain('--ground:light-dark(#f7f8f3');
		expect(FakeStyleSheet.made).toBe(made);
		// a second view in the same window: the same app sheet, a theme sheet of its own
		const other = await openPreview(app, null);
		const [design2, theme2] = sheets(other).host.shadowRoot!.adoptedStyleSheets;
		expect(design2).toBe(design);
		expect(theme2).not.toBe(theme);
		expect(FakeStyleSheet.made).toBe(made + 1);
		await plugin.website.stop();
	});
});

describe('the setup helper: a custom app that does not work', () => {
	const REPO = 'someone/app';
	const VERSION = MANIFEST.version;

	/**
	 * The custom app's release as its check (src/features/website/build.ts) downloads it: broken (no
	 * .sha256 file, a download error) or working (a zip with an index.html and its hash).
	 */
	async function release(working: boolean, repo = REPO): Promise<void> {
		responses.delete(checksumUrl(repo, customAppZip(VERSION)));
		responses.delete(zipUrl(repo, customAppZip(VERSION)));
		if (!working) return;
		const zip = zipSync({ 'index.html': new TextEncoder().encode('<html></html>') }, { level: 1 });
		const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', zip)), (b) => b.toString(16).padStart(2, '0')).join('');
		responses.set(checksumUrl(repo, customAppZip(VERSION)), { status: 200, body: `${hash}  website-${VERSION}.zip` });
		responses.set(zipUrl(repo, customAppZip(VERSION)), { status: 200, body: zip });
	}

	/** How often the release was checked: its .sha256 file asked for. */
	function checks(repo = REPO): number {
		return requested.filter((u) => u === checksumUrl(repo, customAppZip(VERSION))).length;
	}

	/** Every step done; a custom app (`repo`) in use, or none. */
	function setup(app: MockApp, plugin: OsbaseCmsPlugin, repo: string | null = REPO) {
		fakeServer(plugin);
		const j = jump();
		app.enablePlugin('supabase-jump', '1.2.5', j.instance);
		if (repo !== null) {
			plugin.settings.website.useCustomApp = true;
			plugin.settings.website.app = repo;
		}
		return j;
	}

	const STEP = 'Next step:  Custom app works';

	test('no step without a custom app, or with one that works', async ({ app, plugin }) => {
		setup(app, plugin, null);
		const view = await openPreview(app, null);
		expect(frame(view)).not.toBeNull();
		expect(checks()).toBe(0);
		await plugin.website.stop();

		await release(true);
		setup(app, plugin);
		const view2 = await openPreview(app, null);
		expect(frame(view2)).not.toBeNull();
		expect(checks()).toBe(1);
		await plugin.website.stop();
	});

	test("a broken custom app: an optional sixth step with the check's reason; Use the app osBase CMS delivers turns it off and loads the website", async ({ app, plugin }) => {
		await release(false);
		setup(app, plugin);
		const view = await openPreview(app, null);
		expect(frame(view)).toBeNull();
		expect(text(view)).toContain('5 of 6 done');
		expect(currentStep(view)).toMatch(/^Next step: {2}Custom app works .*Settings → osBase CMS → Publishing → Use custom app.* Check again Use the app osBase CMS delivers$/);
		// the step's own Check again is the page's: no second one below
		expect(button(view, 'Check again')?.cls).toBe(CTA);
		// and its foot is-bare: no rule over it (status.css, without :has)
		expect(find(view, (e) => e.cls === 'osbase-cms-status-foot is-bare')?.find((e) => e.tag === 'button')).toBeNull();
		await click(view, 'Use the app osBase CMS delivers');
		expect(plugin.settings.website.useCustomApp).toBe(false);
		expect(((await plugin.loadData()) as { website: { useCustomApp: boolean; app: string } }).website).toMatchObject({ useCustomApp: false, app: REPO });
		expect(frame(view)).not.toBeNull();
		await plugin.website.stop();
	});

	test('automatic rechecks take the last answer; Check again checks anew, and once it works the website loads', async ({ app, plugin }) => {
		await release(false);
		setup(app, plugin);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain(STEP);
		expect(checks()).toBe(1);
		// the window gets the focus, a setting is saved: checks again, the custom app from its last check
		window.dispatchEvent(new Event('focus'));
		await settle();
		await plugin.saveSettings();
		await settle();
		expect(checks()).toBe(1);
		expect(currentStep(view)).toContain(STEP);
		// Check again asks again
		await click(view, 'Check again');
		expect(checks()).toBe(2);
		expect(currentStep(view)).toContain(STEP);
		expect(find(view, (e) => e.tag === 'button' && e.focused)?.allText().join(' ')).toBe('Check again');
		await release(true);
		await click(view, 'Check again');
		expect(checks()).toBe(3);
		expect(frame(view)).not.toBeNull();
		expect(plugin.settings.website.useCustomApp).toBe(true);
		await plugin.website.stop();
	});

	test('Check again while an automatic check runs: a check of its own follows, which asks the custom app anew', async ({ app, plugin }) => {
		await release(false);
		const j = setup(app, plugin);
		const view = await openPreview(app, null);
		expect(checks()).toBe(1);
		let open: () => void = () => undefined;
		j.state.shellGate = new Promise((r) => (open = r));
		// an automatic check starts and waits for the database
		window.dispatchEvent(new Event('focus'));
		await settle();
		await release(true);
		const again = button(view, 'Check again')!;
		again.click();
		expect(again.hasClass('is-checking')).toBe(true);
		j.state.shellGate = null;
		open();
		await settle();
		// the automatic check took the last answer; Check again's own asked again: it works now
		expect(checks()).toBe(2);
		expect(frame(view)).not.toBeNull();
		await plugin.website.stop();
	});

	test('the repository changes while its check runs: the new repository is waited for, not taken as no step', async ({ app, plugin }) => {
		await release(false, 'someone/old');
		await release(false, 'someone/new');
		setup(app, plugin, 'someone/old');
		let openOld: (v?: unknown) => void = () => undefined;
		let openNew: (v?: unknown) => void = () => undefined;
		gates.set(checksumUrl('someone/old', customAppZip(VERSION)), new Promise((r) => (openOld = r)));
		gates.set(checksumUrl('someone/new', customAppZip(VERSION)), new Promise((r) => (openNew = r)));
		const leaf: WorkspaceLeaf = app.workspace.getLeaf('tab');
		const opening = leaf.setViewState({ type: WEBSITE_VIEW, state: { file: null, address: null, beside: false } });
		await settle();
		// the settings change the repository: Publishing checks the new one
		plugin.settings.website.app = 'someone/new';
		void plugin.website.checkCustomApp();
		await settle();
		// the old check ends first, while the new one still runs
		openOld();
		await settle();
		const view = leaf.view as unknown as WebsiteView;
		expect(frame(view)).toBeNull();
		openNew();
		await opening;
		await settle();
		expect(frame(view)).toBeNull();
		expect(currentStep(view)).toContain(STEP);
		expect(currentStep(view)).toContain('someone/new');
		await plugin.website.stop();
	});

	test('Use custom app turned off in the settings: the step goes at once and the website loads', async ({ app, plugin }) => {
		await release(false);
		setup(app, plugin);
		const view = await openPreview(app, null);
		expect(currentStep(view)).toContain(STEP);
		plugin.settings.website.useCustomApp = false;
		await plugin.saveSettings();
		await settle();
		expect(frame(view)).not.toBeNull();
		await plugin.website.stop();
	});
});
