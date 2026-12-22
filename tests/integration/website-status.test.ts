/**
 * The website preview's status pages (src/ui/views/status.ts in src/ui/views/website.ts): the setup
 * helper step by step with its fixes and its live checks, "not on the website" for each reason, and
 * "can't load". The places and the frame itself: ./website-preview.test.ts.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, vi } from 'vitest';
import { enablePluginAndSave, openSettingsTab } from '../../src/adapters/internals';
import { readShell } from '../../src/adapters/jump';
import { WebsiteServerError } from '../../src/core/errors';
import { SETUP_SQL } from '../../src/core/sql/bundle';
import { WebsitePreview } from '../../src/features/website/preview';
import { REQUIRED_API } from '../../src/features/website/setup-steps';
import { FindingsModal } from '../../src/features/check/findings-modal';
import type OsbaseCmsPlugin from '../../src/main';
import { CopyModal } from '../../src/ui/modals/copy';
import { formatDay } from '../../src/ui/views/status';
import { SETUP_RECHECK_MS, SETUP_WATCH_MS, WEBSITE_VIEW, WebsiteView } from '../../src/ui/views/website';
import { opened } from '../setup';
import { expect, settle, test } from '../fixtures';
import { type El, type MockApp, Modal, Notice, type TFile, type WorkspaceLeaf } from '../mocks/obsidian';

let tmp: string;
beforeEach(() => {
	tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osbase-status-'));
});
afterEach(() => {
	fs.rmSync(tmp, { recursive: true, force: true });
	vi.useRealTimers();
});

const ROWS = [
	{ file_path: 'pages/home.md', path: '/en/', lang: 'en' },
	{ file_path: 'content/posts/pretzels.md', path: '/en/posts/pretzels', lang: 'en' },
];
const SHELL = { sites: [{ site: 'crumb-co', lang: 'en', main: true, home_path: '/en/' }], menus: [], theme_css: '', live: false, api_version: REQUIRED_API };

/** A stand-in for SupaBase Jump whose settings, sign-in and cms_shell answer a test changes. */
function jump() {
	const state = {
		settings: { supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'sb_publishable_k', vaultId: 'Crumb & Co' } as Record<string, unknown>,
		token: 'tok-1' as string | null,
		shell: { data: SHELL as unknown, error: null as unknown },
		shellCalls: 0,
	};
	const client = {
		auth: { getSession: async () => ({ data: { session: state.token === null ? null : { access_token: state.token, expires_at: 2_000_000_000 } }, error: null }) },
		rpc: async (fn: string) => {
			if (fn === 'cms_shell') {
				state.shellCalls++;
				return state.shell;
			}
			return { data: ROWS, error: null };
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

function fakeServer(plugin: OsbaseCmsPlugin, fail: { now: boolean } = { now: false }): void {
	const dir = path.join(tmp, 'dist');
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, 'index.html'), '<html><head><title>Website</title></head></html>');
	plugin.website = new WebsitePreview(plugin, { sha256: '', devDist: dir }, async (root, ports) => {
		if (fail.now) throw new WebsiteServerError('listen', new Error('EADDRINUSE'));
		return { port: ports[0]!, root, close: async () => undefined };
	});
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
		expect(button(view, 'Install')?.cls).toBe('mod-cta');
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
			[{ supabaseUrl: 'https://abc.supabase.co' }, "Add your project's publishable key"],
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
		expect(currentStep(view)).toContain("Set up the database Copy the setup SQL, run it in your project's SQL editor, then check again.");
		await click(view, 'Copy setup SQL');
		const setupModal = Modal.opened.at(-1) as unknown as CopyModal;
		expect(setupModal).toBeInstanceOf(CopyModal);
		expect(setupModal.text).toBe(SETUP_SQL);
		j.state.shell = { data: { ...SHELL, api_version: '0.1' }, error: null };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain('set up for an older version of osBase CMS');
		j.state.shell = { data: null, error: new TypeError('Failed to fetch') };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain("Your Supabase project didn't answer.");
		// no fix of its own: Check again is the main button
		expect(button(view, 'Check again')?.cls).toBe('mod-cta');

		// the site: not registered, no home page
		j.state.shell = { data: { ...SHELL, sites: [] }, error: null };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain('Run the registration SQL');
		await click(view, 'Copy registration SQL');
		expect((Modal.opened.at(-1) as unknown as CopyModal).text).toBe("select cms.register_site('Crumb & Co');\n");
		j.state.shell = { data: { ...SHELL, sites: [{ main: true, home_path: null }] }, error: null };
		await click(view, 'Check again');
		expect(currentStep(view)).toContain('Your website needs a home page.');
		expect(text(view)).toContain('4 of 5 done');
		await click(view, 'Run Autosetup');
		expect(Notice.shown.at(-1)).toMatch(/^(Created|Everything is set up)/);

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
		const view = await openPreview(app, await app.note('pages/home.md'));
		expect(frame(view)).not.toBeNull();
		const cases: Array<[string, Record<string, unknown>, string, string | null]> = [
			['content/recipes/bread.md', {}, "This note's folder isn't a content base or collection yet", 'Open CMS settings'],
			['collections/media/photo.md', {}, 'The entries of this collection have no page of their own.', 'Open CMS settings'],
			['pages/about.md', {}, "This note is a draft and hasn't reached the website yet.", 'Show the draft'],
			['pages/later.md', { draft: false, date: '2999-01-05' }, `This note goes online on ${formatDay('2999-01-05')}.`, null],
			['pages/gone.md', { draft: false, expires: '2001-01-05 10:00' }, `This note went offline on ${formatDay('2001-01-05 10:00')}.`, null],
			['content/posts/undated.md', { draft: false }, 'Something in this note keeps it off the website.', 'Show issues'],
			['content/posts/fresh.md', { draft: false, date: '2020-01-01' }, "This note hasn't reached the website yet. SupaBase Jump may still be syncing it.", 'Check again'],
		];
		for (const [p, fm, says, act] of cases) {
			const note = await app.note(p, fm);
			await view.follow(note.path);
			await settle();
			expect(text(view)).toContain(says);
			expect(frame(view)?.isShown()).toBe(false);
			if (act !== null) expect(button(view, act)?.cls).toBe('mod-cta');
			else expect(button(view, 'Home page')?.cls).toBe('mod-cta');
		}
		await click(view, 'Check again');
		expect(text(view)).toContain("hasn't reached the website yet");
		await view.follow('content/posts/undated.md');
		await click(view, 'Show issues');
		expect(Modal.opened.at(-1)).toBeInstanceOf(FindingsModal);
		// signed out meanwhile: a draft needs the sign-in
		const tabs = settingsWindow(app);
		j.instance.connection.client = null;
		await view.follow('pages/about.md');
		expect(text(view)).toContain("Drafts show here while you're signed in to SupaBase Jump.");
		await click(view, 'Open SupaBase Jump settings');
		expect(tabs).toEqual(['open', 'supabase-jump']);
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
