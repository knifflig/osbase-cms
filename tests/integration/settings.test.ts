/** The settings tab: every definition renders, values round-trip, and the edits with side effects. */
import type { SettingDefinitionItem } from 'obsidian';
import { describe } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/core/settings/defaults';
import type { OsbaseCmsSettingTab } from '../../src/ui/settings/tab';
import { NameModal } from '../../src/ui/modals/name';
import { expect, settle, test } from '../fixtures';
import { AbstractInputSuggest, ConfirmationModal, El, MockApp, Modal, Notice, Setting } from '../mocks/obsidian';

type Item = SettingDefinitionItem & Record<string, unknown>;

/** The tab with the mock's test access: redraw count, pending folder moves, its element. */
type Tab = Pick<OsbaseCmsSettingTab, 'getSettingDefinitions' | 'getControlValue' | 'setControlValue' | 'move' | 'removeAt' | 'refreshPlugins'> & { updates: number; flushMoves: { run: () => void }; containerEl: El };

function tabOf(plugin: unknown): Tab {
	return (plugin as { settingTabs: unknown[] }).settingTabs[0] as Tab;
}

function value<T>(v: T | (() => T)): T {
	return typeof v === 'function' ? (v as () => T)() : v;
}

/** Every definition below `items`, depth first, sub-pages and list entries included. */
function all(items: readonly SettingDefinitionItem[]): Item[] {
	return items.flatMap((i) => {
		const item = i as Item;
		const children = Array.isArray(item['items']) ? all(item['items'] as SettingDefinitionItem[]) : [];
		return [item, ...children];
	});
}

function keys(tab: Tab): string[] {
	return all(tab.getSettingDefinitions())
		.map((i) => (i['control'] as { key?: string } | undefined)?.key)
		.filter((k): k is string => k !== undefined);
}

function find(tab: Tab, name: string): Item {
	const hit = all(tab.getSettingDefinitions()).find((i) => (i as { name?: string }).name === name || i['heading'] === name);
	if (hit === undefined) throw new Error(`no setting ${name}`);
	return hit;
}

/** Settings with something in every list: two languages, menu items of each kind, extra bases and collections. */
async function rich(app: MockApp, plugin: { settings: typeof DEFAULT_SETTINGS }): Promise<void> {
	const s = plugin.settings;
	s.features.multipage = true;
	s.site.languages.push({ code: 'de', name: 'Deutsch', title: '', description: '', home: 'pages/home.de.md' }, { code: 'fr', name: '', title: '', description: '', home: '' });
	s.content.bases.push({ ...structuredClone(DEFAULT_SETTINGS.content.bases[0]!), name: 'news', folder: '', route: 'news' });
	s.collections.items.push({ ...structuredClone(DEFAULT_SETTINGS.collections.items[0]!), name: 'places', folder: '', public: true, nested: true, properties: [{ name: 'opened', type: 'date' }] });
	s.pages.properties.push({ name: 'team', collection: 'gone', type: 'list' });
	await app.note('pages/About.md', { title: 'About us' });
	await app.note('pages/Plain.md', {});
	s.menus[0]!.items.unshift(
		{ label: '', target: 'pages/About.md', lang: '', items: [{ label: '', target: 'pages/Plain.md' }, { label: 'Same', target: '' }, { label: 'Same', target: '' }] },
		{ label: '', target: '[[Plain]]', lang: 'de', items: [] },
		{ label: '', target: '[[Missing|Shown#h]]', lang: '', items: [] },
		{ label: '', target: 'https://x.example', lang: '', items: [] },
		{ label: '', target: 'posts', lang: '', items: [] },
		{ label: 'Same', target: '', lang: '', items: [] },
		{ label: 'Same', target: '', lang: '', items: [] },
		{ label: '', target: '', lang: '', items: [] },
	);
	s.site.logo = { name: 'Acme', alt: 'Acme logo', path: 'pages/_attachments/logo.svg', wordmark: true };
	app.enablePlugin('folder-notes', '1.8.29', { settings: { folderNoteName: 'index', storageLocation: 'parentFolder' } });
	app.enablePlugin('supabase-jump', '1.2.5', { settings: { vaultId: 'v1', syncConfigFolder: true } });
}

describe('definitions', () => {
	test('with every list filled: rows render, actions, deletes and reorders run, suggestions work', async ({ app, plugin }) => {
		await rich(app, plugin);
		const tab = tabOf(plugin);
		AbstractInputSuggest.created = [];
		const items = all(tab.getSettingDefinitions());
		for (const item of items) {
			for (const f of ['visible', 'displayValue', 'status', 'desc', 'name', 'disabled']) value(item[f]);
			const control = item['control'] as { validate?: (v: string) => unknown; options?: unknown; disabled?: unknown } | undefined;
			for (const v of ['', '5', 'x y', 'about']) await control?.validate?.(v);
			if (typeof item['render'] === 'function') (item['render'] as (s: Setting) => void)(new Setting(new El('div')));
		}
		expect(items.map((i) => (i as { name?: string }).name)).toEqual(expect.arrayContaining(['About us', 'Plain', 'Missing', 'https://x.example', 'posts', 'Same', 'Same (2)', 'New item']));
		expect(items.find((i) => (i as { name?: string }).name === 'Folder notes settings')?.['desc']).toContain('Change its settings');
		// menu target suggestions: bases, public collections and notes (as vault paths); the first menu item's
		type Suggest = { suggest: (q: string) => Array<{ kind: string; what?: string; file?: { path: string } }>; renderSuggestion: (t: unknown, el: El) => void; selectSuggestion: (t: unknown) => void; inputEl: El };
		const suggests = AbstractInputSuggest.created as unknown as Suggest[];
		const suggest = suggests.find((x) => x.suggest('').some((h) => h.kind === 'named'))!;
		const hits = suggest.suggest('');
		expect([...new Set(hits.map((h) => h.what ?? h.kind))]).toEqual(expect.arrayContaining(['content base', 'collection', 'file']));
		expect(hits.filter((h) => h.kind === 'file').map((h) => h.file?.path)).toEqual(expect.arrayContaining(['pages/About.md']));
		// files outside the CMS folders are never offered: the suggester walks only those folders
		await app.note('Private/Diary.md', { title: 'Diary' });
		expect(suggest.suggest('diary')).toEqual([]);
		for (const h of hits) suggest.renderSuggestion(h, new El('div'));
		suggest.selectSuggestion(hits.find((h) => h.kind === 'file'));
		suggest.selectSuggestion(hits[0]);
		await settle();
		expect(plugin.settings.menus[0]!.items[0]!.target).toBe('posts');
		// actions
		for (const item of items) if (typeof item['action'] === 'function' && !/Show/.test(String((item as { name?: string }).name))) (item['action'] as () => void)();
		await settle();
		for (const item of all(tab.getSettingDefinitions()).filter((i) => i['type'] === 'list')) {
			(item['onReorder'] as ((a: number, b: number) => void) | undefined)?.(0, 0);
			if ((item['items'] as unknown[]).length > 0) (item['onDelete'] as ((i: number) => void) | undefined)?.(0);
		}
		await settle();
		for (const m of Modal.opened) if (m instanceof ConfirmationModal) m.buttons[0]!.click();
		await settle();
		// the Sign in item is one of them, still last: Add item puts a new item before it
		expect(plugin.settings.menus[0]!.items).toHaveLength(8);
		expect(plugin.settings.menus[0]!.items.at(-1)?.target).toBe('@sign-in');
		expect(plugin.settings.pages.properties.map((p) => p.name)).not.toContain('team');
	});

	test('every page, row and list renders without error, with the default settings', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const items = all(tab.getSettingDefinitions());
		expect(items.length).toBeGreaterThan(100);
		for (const item of items) {
			for (const f of ['visible', 'displayValue', 'status', 'desc', 'name']) value(item[f]);
			const control = item['control'] as { validate?: (v: string) => unknown; options?: unknown; disabled?: unknown } | undefined;
			if (control !== undefined) {
				for (const v of ['', '5', 'x y', '-1']) await control.validate?.(v);
				value(control.options);
				value(control.disabled);
			}
			if (typeof item['render'] === 'function') (item['render'] as (s: Setting) => void)(new Setting(new El('div')));
		}
	});

	test('every control key reads a value, and writing it back changes nothing', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const before = structuredClone(plugin.settings);
		for (const key of keys(tab)) {
			const v = tab.getControlValue(key);
			if (v === undefined && !/\.names\./.test(key)) throw new Error(`no value for ${key}`);
			if (v !== undefined) await tab.setControlValue(key, v);
		}
		tab.flushMoves.run();
		await settle();
		expect(plugin.settings).toEqual(before);
		expect(Notice.shown).toEqual([]);
	});

	test('add-item actions open their modal; each modal adds its entry', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const lists = all(tab.getSettingDefinitions()).filter((i) => i['addItem'] !== undefined);
		expect(lists.length).toBeGreaterThan(5);
		for (const list of lists) (list['addItem'] as { action: () => void }).action();
		const names = (Modal.opened as unknown[]).filter((m): m is NameModal => m instanceof NameModal);
		expect(names.length).toBeGreaterThan(3);
		const before = JSON.stringify(plugin.settings).length;
		for (const [i, m] of names.entries()) m.submit(i === 0 ? 'xx' : `added${i}`);
		await settle();
		expect(JSON.stringify(plugin.settings).length).toBeGreaterThan(before);
	});

	test('the logging page shows the target rows only with debug mode on', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const file = find(tab, 'Log file');
		expect(value(file['visible'])).toBe(false);
		expect(value(find(tab, 'Logging')['displayValue'])).toBe('Debug mode off');
		const updates = tab.updates;
		await tab.setControlValue('logging.debug', true);
		expect(tab.updates).toBe(updates + 1);
		expect(value(file['visible'])).toBe(true);
		expect(plugin.logs.settings.debug).toBe(true);
		expect(value(find(tab, 'Logging is shared')['visible'])).toBe(false);
	});

	test('the Log tab is a target, and Open log opens it', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		expect(find(tab, 'Log tab')['desc']).toBe('A tab in the right sidebar; open it with Open log. Failed actions still show an alert.');
		expect(find(tab, 'Debug mode')['desc']).toContain('Off: only warnings and errors are recorded, in the log file and the Log tab (Warning and up)');
		await tab.setControlValue('logging.levels.view', 'off');
		expect(plugin.settings.logging.levels.view).toBe('off');
		(find(tab, 'Open log')['action'] as () => void)();
		await settle();
		expect(app.workspace.getLeavesOfType('osbase-cms-log')).toHaveLength(1);
	});

	test('the debug report row names the log folder and a write error', async ({ plugin }) => {
		expect(find(tabOf(plugin), 'Show debug report')['desc']).toContain('Log folder: .obsidian/plugins/osbase-cms/logs.');
		plugin.logs.file.lastError = 'Error: ENOSPC';
		expect(find(tabOf(plugin), 'Show debug report')['desc']).toContain("The log file can't be written: Error: ENOSPC");
	});
});

describe('vault and database rows', () => {
	test.each([
		[null, 'You can use the CMS in this vault right away.'],
		[{ vaultId: '' }, 'SupaBase Jump is on, but not set up yet.'],
		[{ vaultId: 'v1', syncConfigFolder: false }, 'Connected vault: v1. Turn on'],
		[{ vaultId: 'v1', syncConfigFolder: true }, 'Connected vault: v1'],
	])('the sync row with Jump settings %o', async (jump, text) => {
		const app = new MockApp();
		if (jump !== null) app.enablePlugin('supabase-jump', '1.2.5', { settings: jump });
		const { default: Plugin } = await import('../../src/main');
		const { MANIFEST } = await import('../fixtures');
		const plugin = new Plugin(app as never, MANIFEST as never);
		(plugin as unknown as { data: unknown }).data = structuredClone(DEFAULT_SETTINGS);
		await plugin.onload();
		expect(String(find(tabOf(plugin), 'Status')['desc'])).toContain(text);
		const reg = find(tabOf(plugin), 'Show registration SQL');
		expect(value(reg['disabled'])).toBe(jump === null || jump.vaultId === '');
		(reg['action'] as () => void)();
		(find(tabOf(plugin), 'Autosetup')['action'] as () => void)();
		await settle();
		const { CopyModal } = await import('../../src/ui/modals/copy');
		const { Modal } = await import('../mocks/obsidian');
		expect(Modal.opened.some((m) => m instanceof CopyModal && m.title === 'Registration SQL')).toBe(!(jump === null || jump.vaultId === ''));
		expect(Notice.shown.at(-1)).toMatch(/^Created|^Everything/);
		plugin.unload();
	});

	test('the Sync plugin page: who SupaBase Jump syncs as, the plugin row, the database steps; never a secret', async () => {
		const app = new MockApp();
		app.enablePlugin('supabase-jump', '1.2.5', { settings: { vaultId: 'v1', syncConfigFolder: true, email: 'me@example.test', deviceName: 'Laptop', lastSyncTime: 0, passwordSecret: 'pw', accessTokenSecret: 'tok', supabaseAnonKey: 'key' } });
		const { default: Plugin } = await import('../../src/main');
		const { MANIFEST } = await import('../fixtures');
		const plugin = new Plugin(app as never, MANIFEST as never);
		(plugin as unknown as { data: unknown }).data = structuredClone(DEFAULT_SETTINGS);
		await plugin.onload();
		const tab = tabOf(plugin);
		const sync = find(tab, 'Sync plugin');
		// only the badge shows the state: no text value on the right
		expect(sync['displayValue']).toBeUndefined();
		const row = (sync['desc'] as unknown as El).children[0]!;
		expect(row.cls).toBe('osbase-cms-lamp-desc');
		expect(row.children[0]?.attrs['data-icon']).toBe('badge-check');
		expect(row.children[0]?.attrs['aria-label']).toBe('SupaBase Jump: connected');
		// the text in its own column, so it never wraps under the badge
		expect(row.children[1]?.text).toMatch(/^Use the SupaBase Jump plugin/);
		expect(find(tab, 'Signed in as')['desc']).toBe('me@example.test');
		expect(find(tab, 'This device')['desc']).toBe('Laptop');
		const page = JSON.stringify(all([sync as SettingDefinitionItem]).map((i) => [i['name'], typeof i['desc'] === 'string' ? i['desc'] : '']));
		for (const secret of ['pw', 'tok', '"key"']) expect(page).not.toContain(secret);
		expect(all([sync as SettingDefinitionItem]).map((i) => i['name'] ?? i['heading'])).toEqual(expect.arrayContaining(['Status', 'Plugin', 'SupaBase Jump', 'Database', 'Show setup SQL', 'Show registration SQL']));
		plugin.unload();
	});
});

describe('features', () => {
	test('the page redraws when a complementary plugin is installed, turned on or off, and only then', ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const updates = tab.updates;
		tab.refreshPlugins();
		expect(tab.updates).toBe(updates);
		app.plugins.manifests['bases-cms'] = { version: '1.0.0' };
		tab.refreshPlugins();
		expect(tab.updates).toBe(updates + 1);
		tab.refreshPlugins();
		expect(tab.updates).toBe(updates + 1);
		app.enablePlugin('bases-cms');
		tab.refreshPlugins();
		expect(tab.updates).toBe(updates + 2);
		expect(feature(tab, 'Dashboard')['desc']).toBeDefined();
	});

	const ON = /^(Always on|On|Off)$/;
	/** A feature's entry on the Other features page (names like Properties also head lists elsewhere). */
	const feature = (tab: Tab, name: string): Item => all([find(tab, 'Other features') as SettingDefinitionItem]).find((i) => i['type'] === 'page' && i['name'] === name)!;
	test('Other features comes after Collections, Publishing after it, Logging last; it lists every feature but publishing', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const top = tab.getSettingDefinitions().map((i) => (i as { name?: string; heading?: string }).name ?? (i as { heading?: string }).heading);
		expect(top).toEqual(['osBase CMS', 'Sync plugin', 'Website', 'Pages', 'Content bases', 'Collections', 'Other features', 'Publishing', 'Logging']);
		expect(() => find(tab, 'Features')).toThrow();
		const features = find(tab, 'Other features');
		expect(value(features['displayValue'])).toBe('6 of 7 on');
		const entries = all([features as SettingDefinitionItem]).filter((i) => i['type'] === 'page' && i !== features);
		expect(entries.map((e) => e['name'])).toEqual(['Properties', 'Templates', 'Media', 'Dashboard', 'Checks', 'Commands', 'Multipage content']);
		for (const e of entries) expect(value(e['displayValue'] as string)).toMatch(ON);
		expect(all(tab.getSettingDefinitions()).some((i) => /Breadcrumbs/.test(String(i['name'])))).toBe(false);
		expect(() => find(tab, 'Optional plugins')).toThrow();
		for (const page of ['Pages', 'Content bases', 'Collections']) expect(all([find(tab, page) as SettingDefinitionItem]).some((i) => i['name'] === 'Autosetup')).toBe(true);
		expect(all([feature(tab, 'Dashboard') as SettingDefinitionItem]).some((i) => i['name'] === 'Create dashboard')).toBe(true);
		expect(all([feature(tab, 'Properties') as SettingDefinitionItem]).some((i) => i['name'] === 'Set property types')).toBe(true);
	});

	test('the entry icon: one state for all plugins, badge-minus when they differ; plugin rows open their page', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const icon = (name: string) => (value(feature(tab, name)['desc']) as unknown as El).children[0]?.children[0]?.attrs['data-icon'];
		expect(icon('Properties')).toBe('badge-plus');
		expect(icon('Dashboard')).toBe('badge-plus');
		expect(typeof feature(tab, 'Templates')['desc']).toBe('string');
		app.enablePlugin('obsidian-front-matter-title-plugin', '4.5.0');
		expect(icon('Properties')).toBe('badge-minus');
		app.enablePlugin('pretty-properties', '2.3.8');
		expect(icon('Properties')).toBe('badge-check');
		app.plugins.enabledPlugins.delete('pretty-properties');
		app.plugins.enabledPlugins.delete('obsidian-front-matter-title-plugin');
		expect(icon('Properties')).toBe('badge');
		expect((value(feature(tab, 'Properties')['desc']) as unknown as El).children[0]?.children[0]?.attrs['aria-label']).toBe('Front Matter Title: installed, not enabled; Pretty Properties: installed, not enabled');
		// the plugin row: icon before the name, a button by state
		for (const [id, label] of [['bases-cms', 'Install'], ['pretty-properties', 'Enable']] as const) {
			const row = new Setting(new El('div'));
			const def = all(tab.getSettingDefinitions()).find((i) => (i['aliases'] as string[] | undefined)?.includes(id))!;
			(def['render'] as (s: Setting) => void)(row);
			expect(row.nameEl.children[0]?.attrs['data-icon']).toBe(id === 'bases-cms' ? 'badge-plus' : 'badge');
			expect(row.buttons.at(-1)?.text).toBe(label);
			// no script for Bases CMS's autosetup while it is not installed, nor for a plugin that is off
			expect([row.buttons[0]?.text, row.buttons[0]?.disabled]).toEqual(['Autosetup', true]);
			row.buttons.at(-1)?.click();
		}
		const { opened } = await import('../setup');
		expect(opened).toEqual(['obsidian://show-plugin?id=bases-cms', 'obsidian://show-plugin?id=pretty-properties']);
	});

	test('Autosetup of Front Matter Title: greyed out until it is enabled, then sets it up for the CMS and reloads it', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const draw = () => {
			const row = new Setting(new El('div'));
			const def = all(tab.getSettingDefinitions()).find((i) => (i['aliases'] as string[] | undefined)?.includes('obsidian-front-matter-title-plugin'))!;
			(def['render'] as (s: Setting) => void)(row);
			return row.buttons[0]!;
		};
		expect(draw().disabled).toBe(true);
		let stored: unknown = { templates: { common: { main: 'name', fallback: 'fallback_title' } }, features: { explorer: { enabled: false, mode: 'manage' }, alias: { enabled: false } }, keep: 1 };
		app.enablePlugin('obsidian-front-matter-title-plugin', '4.5.0', { loadData: async () => stored, saveData: async (d: unknown) => void (stored = d) });
		const button = draw();
		expect(button.disabled).toBe(false);
		button.click();
		await settle();
		expect(stored).toMatchObject({ templates: { common: { main: 'title', fallback: 'fallback_title' } }, features: { explorer: { enabled: true, mode: 'manage' }, tab: { enabled: true }, alias: { enabled: false } }, keep: 1 });
		expect(app.plugins.reloads).toEqual(['off:obsidian-front-matter-title-plugin', 'on:obsidian-front-matter-title-plugin']);
		expect(Notice.shown.at(-1)).toBe('Front Matter Title now shows the title property of your notes.');
	});

	test('Autosetup of a plugin that refuses: one notice that says what to do', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		app.enablePlugin('obsidian-front-matter-title-plugin', '4.5.0', {});
		const row = new Setting(new El('div'));
		const def = all(tab.getSettingDefinitions()).find((i) => (i['aliases'] as string[] | undefined)?.includes('obsidian-front-matter-title-plugin'))!;
		(def['render'] as (s: Setting) => void)(row);
		row.buttons[0]!.click();
		await settle();
		expect(Notice.shown).toHaveLength(1);
		expect(Notice.shown[0]).toMatch(/Front Matter Title/);
	});

	test('Multipage content: off by default; turning it on needs Folder notes enabled', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		expect(plugin.settings.features.multipage).toBe(false);
		expect(value(feature(tab, 'Multipage content')['displayValue'])).toBe('Off');
		// the toggle as the user sees it: drawn on the feature's page
		const draw = () => {
			const row = new Setting(new El('div'));
			(find(tab, 'Use multipage content')['render'] as (s: Setting) => void)(row);
			return row.toggles[0]!;
		};
		let toggle = draw();
		expect(toggle.value).toBe(false);
		toggle.click();
		await settle();
		expect(plugin.settings.features.multipage).toBe(false);
		expect(toggle.value).toBe(false);
		expect(Notice.shown.at(-1)).toBe('Multipage content needs the plugin Folder notes. Install and turn it on in Community plugins, then try again.');
		app.plugins.manifests['folder-notes'] = { version: '1.8.29' };
		// turned on, but not running (Obsidian's disablePlugin unloads it and leaves the id enabled)
		app.plugins.enabledPlugins.add('folder-notes');
		toggle.click();
		await settle();
		expect(toggle.value).toBe(false);
		expect(Notice.shown.at(-1)).toBe('Multipage content needs the plugin Folder notes. Turn it on in Community plugins, then try again.');
		expect(Notice.shown).toHaveLength(2);
		app.enablePlugin('folder-notes', '1.8.29', { settings: { folderNoteName: '{{folder_name}}', storageLocation: 'insideFolder' } });
		toggle.click();
		await settle();
		expect(toggle.value).toBe(true);
		expect(plugin.settings.features.multipage).toBe(true);
		expect(value(feature(tab, 'Multipage content')['displayValue'])).toBe('On');
		expect(value(feature(tab, 'Multipage content')['status'])).toBeNull();
		expect(String(find(tab, 'Folder notes settings')['desc'])).toContain('set up the way the CMS needs it');
		// the plugin goes away while the feature is on: a warning on the entry and the page
		app.plugins.enabledPlugins.delete('folder-notes');
		expect(value(feature(tab, 'Multipage content')['status'])).toBe('warning');
		expect(value(find(tab, 'Other features')['status'])).toBe('warning');
		toggle = draw();
		expect(toggle.value).toBe(true);
		toggle.click();
		await settle();
		expect(plugin.settings.features.multipage).toBe(false);
		expect(value(find(tab, 'Other features')['status'])).toBeNull();
	});

	test('a Folder notes layout the CMS does not read is a warning while the feature is on', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		app.enablePlugin('folder-notes', '1.8.29', { settings: { folderNoteName: 'index', storageLocation: 'parentFolder' } });
		expect(value(feature(tab, 'Multipage content')['status'])).toBeNull();
		plugin.settings.features.multipage = true;
		expect(value(feature(tab, 'Multipage content')['status'])).toBe('warning');
		expect(String(find(tab, 'Folder notes settings')['desc'])).toContain('Change its settings');
	});

	test('the Commands page lists the commands of the plugin', async ({ plugin }) => {
		const desc = String(find(tabOf(plugin), 'In the command palette')['desc']);
		expect(desc === 'Type CMS in the command palette.' || desc.includes('Open log')).toBe(true);
	});
});

describe('values', () => {
	test('logging days: whole numbers within range only; areas: empty removes the override', async ({ plugin }) => {
		const tab = tabOf(plugin);
		await tab.setControlValue('logging.fileDays', '0');
		await tab.setControlValue('logging.tableDays', '2.5');
		expect(plugin.settings.logging).toMatchObject({ fileDays: 7, tableDays: 90 });
		await tab.setControlValue('logging.fileDays', '3');
		await tab.setControlValue('logging.tableDays', '0');
		expect(plugin.settings.logging).toMatchObject({ fileDays: 3, tableDays: 0 });
		expect(tab.getControlValue('logging.fileDays')).toBe('3');
		await tab.setControlValue('logging.areas.notes', 'trace');
		expect(tab.getControlValue('logging.areas.notes')).toBe('trace');
		await tab.setControlValue('logging.areas.notes', '');
		expect(plugin.settings.logging.areas).toEqual({});
		expect(tab.getControlValue('logging.areas.notes')).toBe('');
	});

	test('site links are one per line; text is trimmed except in titles', async ({ plugin }) => {
		const tab = tabOf(plugin);
		await tab.setControlValue('site.links', ' https://a.example \n\n https://b.example');
		expect(plugin.settings.site.links).toEqual(['https://a.example', 'https://b.example']);
		expect(tab.getControlValue('site.links')).toBe('https://a.example\nhttps://b.example');
		await tab.setControlValue('site.url', ' https://x.example ');
		await tab.setControlValue('site.languages.0.title', ' Spaced ');
		expect(plugin.settings.site.url).toBe('https://x.example');
		expect(plugin.settings.site.languages[0]!.title).toBe(' Spaced ');
	});

	test('a sub-item round-trips through its keys', async ({ plugin }) => {
		const tab = tabOf(plugin);
		plugin.settings.menus[0]!.items.unshift({ label: '', target: 'pages/a.md', lang: '', items: [{ label: '', target: '' }] });
		await tab.setControlValue('menus.0.items.0.items.0.target', 'pages/a/b.md');
		await tab.setControlValue('menus.0.items.0.items.0.label', ' B ');
		// labels keep their spaces, like titles
		expect(plugin.settings.menus[0]!.items[0]!.items).toEqual([{ label: ' B ', target: 'pages/a/b.md' }]);
		expect(tab.getControlValue('menus.0.items.0.items.0.target')).toBe('pages/a/b.md');
	});

	test('the logo: name, alternative text, path and wordmark', async ({ plugin }) => {
		const tab = tabOf(plugin);
		await tab.setControlValue('site.logo.name', 'Acme');
		await tab.setControlValue('site.logo.alt', ' Acme logo ');
		await tab.setControlValue('site.logo.path', 'pages/_attachments/logo.svg');
		await tab.setControlValue('site.logo.wordmark', true);
		await tab.setControlValue('site.favicon', 'pages/_attachments/globe-check.svg');
		expect(plugin.settings.site).toMatchObject({ favicon: 'pages/_attachments/globe-check.svg', logo: { name: 'Acme', alt: ' Acme logo ', path: 'pages/_attachments/logo.svg', wordmark: true } });
		expect(find(tab, 'Wordmark')['desc']).toBe('Hides the site title next to the logo.');
		expect(value(find(tab, 'Logo')['displayValue'])).toBe('Acme');
	});

	test('a language code is stored in lower case and listing names follow it', async ({ plugin }) => {
		const tab = tabOf(plugin);
		plugin.settings.content.bases[0]!.names = { en: { title: 'Blog', description: '' } };
		await tab.setControlValue('site.languages.0.code', ' EN-gb ');
		expect(plugin.settings.site.languages[0]!.code).toBe('en-gb');
		expect(plugin.settings.content.bases[0]!.names).toEqual({ 'en-gb': { title: 'Blog', description: '' } });
	});

	test('a listing title in a language without names yet', async ({ plugin }) => {
		const tab = tabOf(plugin);
		await tab.setControlValue('content.bases.0.names.de.title', 'Beiträge');
		expect(plugin.settings.content.bases[0]!.names['de']).toEqual({ title: 'Beiträge', description: '' });
	});

	test('renaming a collection renames it in the link properties', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const i = plugin.settings.collections.items.findIndex((c) => c.name === 'authors');
		await tab.setControlValue(`collections.items.${i}.name`, ' people ');
		expect(plugin.settings.content.bases[0]!.properties.find((p) => p.name === 'authors')?.collection).toBe('people');
	});

	test('a key that leads nowhere does nothing', async ({ plugin }) => {
		const before = structuredClone(plugin.settings);
		await tabOf(plugin).setControlValue('nowhere.at.all', 'x');
		expect(plugin.settings).toEqual(before);
	});

	test('a setting that can not be saved: one notice', async ({ plugin }) => {
		(plugin as unknown as { failSave: boolean }).failSave = true;
		await tabOf(plugin).setControlValue('site.url', 'https://x.example');
		expect(Notice.shown).toEqual(['Could not save the osBase CMS settings. Check that the vault folder is writable, then change the setting again.']);
	});
});

describe('folders', () => {
	test('a changed folder is moved once typing stops, with its notes', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await app.note('content/posts/A.md', { title: 'A' });
		await tab.setControlValue('content.folder', 'cont');
		await tab.setControlValue('content.folder', 'blog/');
		expect(app.vault.getFileByPath('content/posts/A.md')).not.toBeNull();
		tab.flushMoves.run();
		await settle();
		expect(plugin.settings.content.folder).toBe('blog');
		expect(app.vault.getFileByPath('blog/posts/A.md')).not.toBeNull();
	});

	test('a move to a taken folder: notice, and the setting goes back', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await app.folder('pages');
		await app.folder('taken');
		await tab.setControlValue('pages.folder', 'taken');
		tab.flushMoves.run();
		await settle();
		expect(plugin.settings.pages.folder).toBe('pages');
		expect((plugin as unknown as { data: { pages: { folder: string } } }).data.pages.folder).toBe('pages');
		expect(Notice.shown).toEqual(['taken already exists; the folder pages and its setting stay as they were.']);
	});

	test('a base\'s attachments folder follows its setting; a folder that does not exist yet just changes the setting', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await app.note('content/posts/_attachments/a.md', {});
		await tab.setControlValue('content.bases.0.attachments', 'files');
		await tab.setControlValue('collections.items.0.attachments', 'img');
		tab.flushMoves.run();
		await settle();
		expect(app.vault.getFileByPath('content/posts/files/a.md')).not.toBeNull();
		expect(plugin.settings.collections.items[0]!.attachments).toBe('img');
		expect(Notice.shown).toEqual([]);
	});
});

describe('lists', () => {
	test('a default entry can not be deleted', async ({ plugin }) => {
		const list = all(tabOf(plugin).getSettingDefinitions()).find((i) => i['type'] === 'list' && i['heading'] === 'Content bases') as unknown as { onDelete: (i: number) => void };
		list.onDelete(0);
		await settle();
		expect(Notice.shown).toEqual(["Posts is a default and can't be deleted."]);
	});

	test('deleting asks first; confirming removes and goes back', async ({ plugin }) => {
		const tab = tabOf(plugin);
		plugin.settings.content.bases.push({ ...structuredClone(DEFAULT_SETTINGS.content.bases[0]!), name: 'extra', folder: '' });
		const back = new El('button');
		let clicked = false;
		back.addEventListener('click', () => (clicked = true));
		tab.containerEl.ownerDocument.querySelector = () => back;
		const page = all(tab.getSettingDefinitions()).find((i) => i['type'] === 'page' && (i as { name?: string }).name === 'extra' && typeof i['displayValue'] === 'function' && value(i['displayValue'] as () => string).startsWith('/'))!;
		const del = (page['items'] as Item[]).find((i) => (i as { name?: string }).name === 'Delete the content base extra')!;
		const row = new Setting(new El('div'));
		(del['render'] as (s: Setting) => void)(row);
		row.buttons[0]!.click();
		const confirm = Modal.opened.at(-1) as ConfirmationModal;
		expect(confirm.title).toBe('Delete the content base extra');
		confirm.buttons[0]!.click();
		await settle();
		expect(plugin.settings.content.bases.map((b) => b.name)).toEqual(['posts']);
		expect(clicked).toBe(true);
	});

	test('reorder and remove from a list save at once', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const list = [1, 2, 3];
		tab.move(list, 0, 2);
		tab.move(list, 9, 0);
		expect(list).toEqual([2, 3, 1]);
		tab.removeAt(list, 0);
		expect(list).toEqual([3, 1]);
		await settle();
	});
});
