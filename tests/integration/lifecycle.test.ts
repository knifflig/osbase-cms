/** The plugin's lifecycle: load, first run, settings that can't be read or saved, reload from disk, unload. */
import { configureSync, getConsoleSink, getLogger } from '@logtape/logtape';
import { describe } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/core/settings/defaults';
import OsbaseCmsPlugin from '../../src/main';
import { expect, MANIFEST, settle, test } from '../fixtures';
import { MockApp, Notice } from '../mocks/obsidian';

const COMMANDS = [
	'show-setup-sql',
	'open-website',
	'show-on-website',
	'switch-website-tab',
	'show-website-beside',
	'show-removal-sql',
	'set-property-types',
	'show-debug-report',
	'open-log',
	'repair-dashboard',
	'new-note',
	'new-multipage-post',
	'new-child-page',
	'new-next-chapter',
	'new-media-note',
	'create-content-base',
	'create-collection',
	'autosetup',
	'check-note',
	'check-all',
	'create-dashboard',
];

async function load(app: MockApp, data: unknown, setup: (p: OsbaseCmsPlugin) => void = () => {}): Promise<OsbaseCmsPlugin> {
	const plugin = new OsbaseCmsPlugin(app as never, MANIFEST as never);
	(plugin as unknown as { data: unknown }).data = data;
	setup(plugin);
	await plugin.onload();
	await settle();
	return plugin;
}

describe('onload', () => {
	test('registers every command and the settings tab', ({ plugin }) => {
		const p = plugin as unknown as { commands: Map<string, unknown>; settingTabs: unknown[] };
		expect([...p.commands.keys()].sort()).toEqual([...COMMANDS].sort());
		expect(p.settingTabs).toHaveLength(1);
	});

	test('first run: saves the defaults and creates the folders and default pages', async ({ app }) => {
		const plugin = await load(app, null);
		// the starter pages go before each menu's Sign in item
		const footer = [...['Contact', 'Imprint', 'Privacy policy'].map((t) => ({ label: '', target: `pages/footer/${t}.md`, lang: '', items: [] })), { label: '', target: '@sign-in', lang: '', items: [], hidden: true }];
		const header = [{ label: '', target: 'pages/About us.md', lang: '', items: [] }, { label: '', target: '@sign-in', lang: '', items: [], hidden: false }];
		expect((plugin as unknown as { data: unknown }).data).toEqual({ ...DEFAULT_SETTINGS, menus: [{ key: 'header', orientation: 'middle', items: header }, { key: 'footer', orientation: 'middle', hideReference: false, items: footer }] });
		for (const f of ['pages', 'pages/_attachments', 'content/posts', 'content/posts/_attachments', 'collections/authors', 'collections/media/_attachments']) expect(app.vault.getFolderByPath(f)).not.toBeNull();
		expect(app.vault.getFolderByPath('pages/main')).toBeNull();
		expect(app.vault.getFileByPath('pages/home.md')).not.toBeNull();
		expect(app.vault.getFileByPath('pages/footer/Imprint.md')).not.toBeNull();
		expect(app.vault.getFileByPath('pages/About us.md')).not.toBeNull();
		// what Autosetup made, said as the Autosetup command says it
		expect(Notice.shown.filter((n) => n.startsWith('Created '))).toHaveLength(1);
		expect(Notice.shown).toContainEqual(expect.stringMatching(/^Created \d+ folders and the pages .*pages\/home\.md/));
		plugin.unload();
	});

	test('first run in a vault that has every folder and page: no notice', async ({ app }) => {
		(await load(app, null)).unload();
		expect(Notice.shown.filter((n) => n.startsWith('Created '))).toHaveLength(1);
		Notice.shown.length = 0;
		// the settings are gone (a new device, a reinstall), the vault's folders and pages are there
		const plugin = await load(app, null);
		expect(Notice.shown).toEqual([]);
		plugin.unload();
	});

	test('older settings are normalized and saved back', async ({ app }) => {
		const plugin = await load(app, { contentRoot: 'content' });
		expect((plugin as unknown as { data: unknown }).data).toEqual(DEFAULT_SETTINGS);
		expect(app.vault.getFolderByPath('pages')).toBeNull();
		plugin.unload();
	});

	test('unreadable settings: defaults, a notice and an error in the log, data.json untouched', async ({ app }) => {
		const plugin = await load(app, { site: { url: 'https://kept.example' } }, (p) => {
			(p as unknown as { failLoad: boolean }).failLoad = true;
		});
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
		expect((plugin as unknown as { data: { site: { url: string } } }).data.site.url).toBe('https://kept.example');
		expect(Notice.shown).toContain('Could not read the osBase CMS settings; the defaults are used until you change a setting. Details are in the log.');
		expect(plugin.logs.recent().some((r) => r.level === 'error' && r.props['code'] === 'settings-load')).toBe(true);
		plugin.unload();
	});

	test('settings that can not be saved: the action reports it once', async ({ app }) => {
		const plugin = await load(app, { contentRoot: 'content' }, (p) => {
			(p as unknown as { failSave: boolean }).failSave = true;
		});
		expect(Notice.shown).toEqual(['Could not save the osBase CMS settings. Check that the vault folder is writable, then change the setting again.']);
		plugin.unload();
	});

	test('a failure while registering features is logged as fatal and shown once', async ({ app }) => {
		const plugin = await load(app, structuredClone(DEFAULT_SETTINGS), (p) => {
			(p as unknown as { addSettingTab: () => void }).addSettingTab = () => {
				throw new Error('boom');
			};
		});
		expect(Notice.shown).toEqual(['osBase CMS could not start. Details are in the log; try reloading the plugin.']);
		expect(plugin.logs.recent().find((r) => r.level === 'fatal')?.message).toBe('osBase CMS could not start: boom');
		plugin.unload();
	});
});

describe('settings changed on disk', () => {
	test('are reloaded, normalized and applied to logging', async ({ plugin }) => {
		(plugin as unknown as { data: unknown }).data = { ...structuredClone(DEFAULT_SETTINGS), logging: { debug: true, levels: { console: 'off' } } };
		await plugin.onExternalSettingsChange();
		expect(plugin.settings.logging.debug).toBe(true);
		expect(plugin.settings.logging.levels).toEqual({ file: 'debug', view: 'debug', console: 'off' });
		expect(plugin.logs.settings.debug).toBe(true);
	});

	test('a failed reload keeps the settings and reports it', async ({ plugin }) => {
		(plugin as unknown as { failLoad: boolean }).failLoad = true;
		await plugin.onExternalSettingsChange();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
		expect(Notice.shown).toEqual(['Something went wrong: Reload settings. Details are in the log.']);
	});
});

describe('features', () => {
	test('an optional feature that is on without its required plugin: a warning at start, no popup', async () => {
		const app = new MockApp();
		const plugin = await load(app, { ...structuredClone(DEFAULT_SETTINGS), features: { multipage: true } });
		expect(plugin.logs.book.all().map((r) => r.message)).toContain('Multipage content is on, but the plugin it needs, Folder notes, is not enabled.');
		expect(Notice.shown).toEqual([]);
	});
});

describe('SupaBase Jump', () => {
	test('missing: the CMS works without it; an info, no warning, no popup, no counter', async ({ plugin, fileLog }) => {
		// an info: in the debug report's recent records, not in the log file or the Log tab while debug logging is off
		expect((await fileLog()).filter((r) => r.category === 'osbase-cms.jump')).toEqual([]);
		expect(plugin.logs.book.all()).toEqual([]);
		expect(plugin.logs.recent().filter((r) => r.category === 'osbase-cms.jump').map((r) => [r.level, r.message])).toEqual([
			['info', 'SupaBase Jump is not enabled; the CMS works in this vault only until you connect a database.'],
		]);
		expect(Notice.shown).toEqual([]);
		const counter = (plugin as unknown as { statusBar: Array<{ text: string; shown: boolean }> }).statusBar[0];
		expect(counter?.shown).toBe(false);
	});

	test.each([
		[{ vaultId: '' }, 'SupaBase Jump has no vault ID yet; finish its setup.'],
		[{ vaultId: 'v1', syncConfigFolder: false }, "SupaBase Jump does not sync settings and plugins; the database can't read the CMS settings."],
	])('set up partly (%o): warns', async (settings, message) => {
		const app = new MockApp();
		app.enablePlugin('supabase-jump', '1.2.5', { settings });
		const plugin = await load(app, structuredClone(DEFAULT_SETTINGS));
		await plugin.logs.file.flush();
		const text = [...app.vault.adapter.files.values()].join('');
		expect(text).toContain(JSON.stringify(message).slice(1, -1));
		plugin.unload();
	});

	test('set up: no warning', async () => {
		const app = new MockApp();
		app.enablePlugin('supabase-jump', '1.2.5', { settings: { vaultId: 'v1', syncConfigFolder: true } });
		const plugin = await load(app, structuredClone(DEFAULT_SETTINGS));
		await plugin.logs.file.flush();
		expect([...app.vault.adapter.files.values()].join('')).not.toContain('osbase-cms.jump');
		plugin.unload();
	});
});

describe('logging shared with another plugin', () => {
	test('a LogTape configuration made by someone else is left alone', async () => {
		const theirs = { sinks: { c: getConsoleSink() }, loggers: [{ category: ['other-plugin'], sinks: ['c' as const] }] };
		configureSync(theirs);
		const app = new MockApp();
		const plugin = await load(app, structuredClone(DEFAULT_SETTINGS));
		expect(plugin.logs.foreign).toBe(true);
		getLogger(['osbase-cms', 'notes']).error('lost');
		await plugin.logs.file.flush();
		expect(app.vault.adapter.files.size).toBe(0);
		plugin.unload();
		await settle();
		// unload did not reset their configuration
		const { getConfig } = await import('@logtape/logtape');
		expect(getConfig()).toBe(theirs);
	});
});

describe('onunload', () => {
	test('writes the buffered records and removes its configuration', async ({ app }) => {
		const plugin = await load(app, structuredClone(DEFAULT_SETTINGS));
		getLogger(['osbase-cms', 'notes']).error('last words');
		plugin.unload();
		await settle();
		expect([...app.vault.adapter.files.values()].join('')).toContain('last words');
		const { getConfig } = await import('@logtape/logtape');
		expect(getConfig()).toBeNull();
	});
});
