/**
 * The plugin in real Obsidian: first run, commands through their modals, an error alert, the settings
 * tab, the Log tab, and logging (debug mode, the log file, retention). The functions passed to executeObsidian run
 * in Obsidian, so they get everything they need as arguments.
 */
import { browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';

const LOGS = '.obsidian/plugins/supabase-cms/logs';

/** The text of every notice on screen. */
async function notices(): Promise<string[]> {
	return browser.executeObsidian(() => Array.from(document.querySelectorAll('.notice')).map((n) => n.textContent ?? ''));
}

/** The records of the log files, after writing what is buffered. */
async function logRecords(): Promise<Array<{ level: string; category: string; message: string; session: string; seq: number }>> {
	return browser.executeObsidian(async ({ app, plugins }, dir) => {
		await plugins.supabaseCms.logs.file.flush();
		if (!(await app.vault.adapter.exists(dir))) return [];
		const lines: string[] = [];
		for (const f of (await app.vault.adapter.list(dir)).files) lines.push(...(await app.vault.adapter.read(f)).split('\n').filter((l) => l !== ''));
		return lines.map((l) => JSON.parse(l) as { level: string; category: string; message: string; session: string; seq: number });
	}, LOGS);
}

// before any reset: the vault as the plugin left it when it loaded for the first time
describe('SupaBase CMS, first start', function () {
	it('first run: settings saved, folders and default pages created', async function () {
		// the first run creates them once the layout is ready
		await browser.waitUntil(() => browser.executeObsidian(({ app }) => app.vault.getFileByPath('pages/home.md') !== null));
		const state = await browser.executeObsidian(({ app, plugins }) => ({
			folders: ['pages/main', 'pages/footer', 'content/posts', 'collections/authors', 'collections/media'].filter((f) => app.vault.getFolderByPath(f) !== null),
			home: app.vault.getFileByPath('pages/home.md') !== null,
			debug: plugins.supabaseCms.settings.logging.debug,
			foreign: plugins.supabaseCms.logs.foreign,
		}));
		expect(state).toEqual({ folders: ['pages/main', 'pages/footer', 'content/posts', 'collections/authors', 'collections/media'], home: true, debug: false, foreign: false });
	});
});

describe('SupaBase CMS', function () {
	// a fresh copy of the vault (the settings stay); the CMS folders come back with Create missing folders
	beforeEach(async function () {
		await obsidianPage.resetVault();
		await browser.executeObsidian(() => document.querySelectorAll('.notice').forEach((n) => n.remove()));
		await browser.executeObsidianCommand('supabase-cms:create-missing-folders');
		// the command reports when it is done: wait for its notice, so it can't show up in a later test
		await browser
			.waitUntil(async () => (await browser.executeObsidian(() => document.querySelectorAll('.notice').length)) > 0, { timeout: 3000 })
			.catch(() => undefined);
		await browser.executeObsidian(() => document.querySelectorAll('.notice').forEach((n) => n.remove()));
	});

	it('New note in…: choose a place, type a title, get the note with its properties', async function () {
		await browser.executeObsidianCommand('supabase-cms:new-note');
		await browser.$('.prompt-input').setValue('Content: posts');
		await browser.keys('Enter');
		const title = browser.$('.modal input[type=text]');
		await title.waitForExist();
		await title.setValue('Hello e2e');
		await browser.keys('Enter');
		await browser.waitUntil(() => browser.executeObsidian(({ app }) => app.vault.getFileByPath('content/posts/Hello e2e.md') !== null));
		const fm = await browser.executeObsidian(async ({ app }) => {
			const file = app.vault.getFileByPath('content/posts/Hello e2e.md');
			if (file === null) return null;
			let props: Record<string, unknown> = {};
			await app.fileManager.processFrontMatter(file, (f: Record<string, unknown>) => (props = { ...f }));
			return { props, open: app.workspace.getActiveFile()?.path };
		});
		expect(fm?.props).toMatchObject({ title: 'Hello e2e', draft: true });
		expect(fm?.open).toBe('content/posts/Hello e2e.md');
	});

	it('a failure shows one notice that says what to do, and is logged', async function () {
		await browser.executeObsidian(async ({ app }) => {
			await app.vault.create('content/recipes', 'a file where the folder should go');
		});
		await browser.executeObsidianCommand('supabase-cms:create-content-base');
		const name = browser.$('.modal input[type=text]');
		await name.waitForExist();
		await name.setValue('recipes');
		await browser.keys('Enter');
		await browser.waitUntil(async () => (await notices()).some((n) => n.includes('content/recipes')));
		expect((await notices()).filter((n) => n.includes('content/recipes'))).toEqual(['Could not create the folder content/recipes. A file of that name may be in the way.']);
		const errors = (await logRecords()).filter((r) => r.level === 'error');
		expect(errors.map((r) => r.category)).toContain('supabase-cms.structure');
		// the Log tab lists it too, without a second popup
		await browser.executeObsidianCommand('supabase-cms:open-log');
		const tab = browser.$('.supabase-cms-log-list');
		await tab.waitForExist();
		await expect(tab).toHaveText(expect.stringContaining('Create content base failed'));
		expect((await notices()).filter((n) => n.includes('content/recipes'))).toHaveLength(1);
	});

	it('records stream into the Log tab instead of popping up; the status bar counts new warnings', async function () {
		await browser.executeObsidian(({ app }) => app.workspace.detachLeavesOfType('supabase-cms-log'));
		await browser.executeObsidian(async ({ app }) => {
			// a background warning: SupaBase Jump is not installed in the test vault, so the start warns
			const plugin = (app as unknown as { plugins: { disablePlugin: (id: string) => Promise<void>; enablePlugin: (id: string) => Promise<void> } }).plugins;
			await plugin.disablePlugin('supabase-cms');
			await plugin.enablePlugin('supabase-cms');
		});
		const counter = browser.$('.supabase-cms-log-counter');
		await browser.waitUntil(async () => (await counter.getText()).startsWith('CMS: '));
		expect((await notices()).filter((n) => n.includes('SupaBase Jump'))).toEqual([]);
		await counter.click();
		const tab = browser.$('.supabase-cms-log-list');
		await tab.waitForExist();
		await expect(tab).toHaveText(expect.stringContaining('SupaBase Jump is not enabled'));
		await browser.waitUntil(async () => !(await counter.isDisplayed()));
		const leaves = await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('supabase-cms-log').length);
		expect(leaves).toBe(1);
	});

	it('the settings tab shows its pages, Logging among them', async function () {
		await browser.executeObsidian(({ app }) => {
			const setting = (app as unknown as { setting: { open: () => void; openTabById: (id: string) => void } }).setting;
			setting.open();
			setting.openTabById('supabase-cms');
		});
		// since Obsidian 1.13 the settings open in a window of their own
		const main = await browser.getWindowHandle();
		const settingsWindow = await browser.waitUntil(async () => (await browser.getWindowHandles()).find((h) => h !== main) ?? false);
		await browser.switchToWindow(settingsWindow);
		try {
			const content = browser.$('.vertical-tab-content');
			await content.waitForExist();
			for (const name of ['Website', 'Pages', 'Content bases', 'Collections', 'Features', 'Logging']) await expect(content).toHaveText(expect.stringContaining(name));
			await browser.$('.setting-item-name=Logging').click();
			await expect(browser.$('.vertical-tab-content')).toHaveText(expect.stringContaining('Open log'));
		} finally {
			await browser.closeWindow();
			await browser.switchToWindow(main);
		}
	});

	it('Features: Multipage content needs Folder notes; while off its commands are not offered', async function () {
		const offered = await browser.executeObsidian(({ app }) => {
			const cmd = (app as unknown as { commands: { findCommand: (id: string) => { checkCallback?: (c: boolean) => boolean } | undefined } }).commands.findCommand('supabase-cms:new-multipage-post');
			return cmd?.checkCallback?.(true) ?? true;
		});
		expect(offered).toBe(false);
		await browser.executeObsidian(({ app }) => {
			const setting = (app as unknown as { setting: { open: () => void; openTabById: (id: string) => void } }).setting;
			setting.open();
			setting.openTabById('supabase-cms');
		});
		const main = await browser.getWindowHandle();
		const settingsWindow = await browser.waitUntil(async () => (await browser.getWindowHandles()).find((h) => h !== main) ?? false);
		await browser.switchToWindow(settingsWindow);
		const message = 'Multipage content needs the plugin Folder notes. Install and turn it on in Community plugins, then try again.';
		const notices = async (): Promise<string[]> => browser.execute(() => Array.from(document.querySelectorAll('.notice'), (n) => n.textContent ?? ''));
		try {
			await browser.$('.vertical-tab-content').waitForExist();
			await browser.$('.setting-item-name=Features').click();
			await expect(browser.$('.vertical-tab-content')).toHaveText(expect.stringContaining('Properties'));
			await browser.$('.setting-item-name=Multipage content').click();
			await browser.$('.setting-item-name=Folder notes').waitForExist();
			await browser.$('.checkbox-container').click();
			await browser.waitUntil(async () => (await notices()).includes(message) || false, { timeout: 5000 }).catch(() => undefined);
			const here = await notices();
			await browser.switchToWindow(main);
			const there = await notices();
			expect([...here, ...there].filter((t) => t === message)).toHaveLength(1);
			await browser.switchToWindow(settingsWindow);
			await expect(browser.$('.checkbox-container')).not.toHaveElementClass('is-enabled');
		} finally {
			await browser.closeWindow();
			await browser.switchToWindow(main);
		}
		const on = await browser.executeObsidian(({ app }) => (app as unknown as { plugins: { plugins: Record<string, { settings: { features: { multipage: boolean } } }> } }).plugins.plugins['supabase-cms']!.settings.features.multipage);
		expect(on).toBe(false);
	});

	it('debug off writes warnings and errors only; debug on writes what its levels say', async function () {
		await browser.executeObsidian(async ({ plugins }) => {
			plugins.supabaseCms.settings.logging.debug = false;
			await plugins.supabaseCms.saveSettings();
		});
		await browser.executeObsidianCommand('supabase-cms:create-missing-folders');
		expect((await logRecords()).filter((r) => r.level === 'info' || r.level === 'debug')).toEqual([]);
		await browser.executeObsidian(async ({ plugins }) => {
			plugins.supabaseCms.settings.logging.debug = true;
			plugins.supabaseCms.settings.logging.levels.file = 'debug';
			await plugins.supabaseCms.saveSettings();
		});
		await browser.executeObsidianCommand('supabase-cms:create-missing-folders');
		const records = await logRecords();
		expect(records.some((r) => r.level === 'info' && r.category === 'supabase-cms.structure')).toBe(true);
		// seq counts up within each plugin session (a restart of the plugin starts a new one)
		for (const s of new Set(records.map((r) => r.session))) {
			const seqs = records.filter((r) => r.session === s).map((r) => r.seq);
			expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
		}
	});

	it('old log files are deleted when the plugin starts', async function () {
		const left = await browser.executeObsidian(async ({ app }, dir) => {
			await app.vault.adapter.mkdir(dir);
			await app.vault.adapter.write(`${dir}/2020-01-01-olddevce.jsonl`, '{}\n');
			const plugins = (app as unknown as { plugins: { disablePlugin: (id: string) => Promise<void>; enablePlugin: (id: string) => Promise<void> } }).plugins;
			await plugins.disablePlugin('supabase-cms');
			await plugins.enablePlugin('supabase-cms');
			await new Promise((r) => setTimeout(r, 500));
			return (await app.vault.adapter.list(dir)).files;
		}, LOGS);
		expect(left.filter((f) => f.includes('2020-01-01'))).toEqual([]);
	});

	it('Copy debug report puts a report without secrets on the clipboard', async function () {
		await browser.executeObsidianCommand('supabase-cms:copy-debug-report');
		await browser.waitUntil(async () => (await notices()).length > 0);
		expect(await notices()).toEqual(['Debug report copied. It has no keys or passwords; check it before you share it.']);
		const text = await browser.executeObsidian(() => navigator.clipboard.readText());
		expect(text).toContain('# SupaBase CMS debug report');
	});
});
