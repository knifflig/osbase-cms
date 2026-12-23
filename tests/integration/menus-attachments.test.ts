/** Autodiscover on a menu item, new attachments of CMS notes, and the Autosetup of the plugins that have one. */
import { describe } from 'vitest';
import { routeAttachments } from '../../src/adapters/attachments';
import { DASHBOARD, dashboardNeedsRepair } from '../../src/features/dashboard/commands';
import { chooseDiscovery } from '../../src/ui/modals/discover';
import { expect, settle, test } from '../fixtures';
import { ConfirmationModal, El, type MockApp, Modal, Notice, Setting, TFile } from '../mocks/obsidian';
import type { SettingDefinitionItem } from 'obsidian';

type Item = SettingDefinitionItem & Record<string, unknown>;
type Tab = { getSettingDefinitions: () => SettingDefinitionItem[]; update: () => void };
const tabOf = (plugin: unknown): Tab => (plugin as { settingTabs: unknown[] }).settingTabs[0] as Tab;
function all(items: readonly SettingDefinitionItem[]): Item[] {
	return items.flatMap((i) => [i as Item, ...(Array.isArray((i as Item)['items']) ? all((i as Item)['items'] as SettingDefinitionItem[]) : [])]);
}
/** The Autodiscover button of the first header item, drawn as Obsidian draws it. */
function discoverButton(plugin: unknown) {
	const row = new Setting(new El('div'));
	const def = all(tabOf(plugin).getSettingDefinitions()).find((i) => i['name'] === 'Autodiscover')!;
	(def['render'] as (s: Setting) => void)(row);
	return row.buttons[0]!;
}
/** Clicks it and waits for the turning icon's minimum time. */
async function discover(plugin: unknown): Promise<void> {
	const b = discoverButton(plugin);
	b.click();
	expect(b.buttonEl.hasClass('is-busy')).toBe(true);
	await new Promise((r) => setTimeout(r, 750));
	await settle();
	expect(b.buttonEl.hasClass('is-busy')).toBe(false);
}

async function guide(app: MockApp): Promise<void> {
	await app.note('pages/Guide/Guide.md', { title: 'Guide' });
	await app.note('pages/Guide/Install.md', { title: 'Install', order: 1 });
	await app.note('pages/Guide/Configure.md', { title: 'Configure', order: 2 });
	await app.note('pages/Guide/Appendix.md', { title: 'Appendix' });
	await app.note('pages/Guide/Deep/Deep.md', { title: 'Deep', order: 3 });
	await app.note('pages/Guide/NoNote/x.md', { title: 'x' });
	await app.note('pages/Guide/_attachments/_attachments.md', {});
}

describe('Autodiscover', () => {
	test('fills an empty item from its folder: notes and subfolders\' folder notes by order, then title', async ({ app, plugin }) => {
		await guide(app);
		// the pages' attachments folder is pages/_attachments; this one is a plain folder without a folder note
		plugin.settings.menus[0]!.items.unshift({ label: '', target: 'pages/Guide/Guide.md', lang: '', items: [] });
		await discover(plugin);
		expect(plugin.settings.menus[0]!.items[0]!.items.map((i) => i.target)).toEqual([
			'pages/Guide/Install.md', 'pages/Guide/Configure.md', 'pages/Guide/Deep/Deep.md', 'pages/Guide/_attachments/_attachments.md', 'pages/Guide/Appendix.md',
		]);
		expect(Modal.opened.some((m) => m instanceof ConfirmationModal)).toBe(false);
		// a second run finds nothing new
		await discover(plugin);
		expect(Notice.shown.at(-1)).toBe('The sub-items are up to date.');
	});

	test('asks before it removes or overwrites, and does what was chosen; cancel changes nothing', async ({ app, plugin }) => {
		await guide(app);
		plugin.settings.menus[0]!.items.unshift({ label: '', target: '[[Guide]]', lang: '', items: [
			{ label: 'Setup', target: 'pages/Guide/Configure.md' }, { label: '', target: 'pages/Guide/Gone.md' }, { label: 'Web', target: 'https://x.example' },
		] });
		const before = structuredClone(plugin.settings.menus[0]!.items[0]!.items);
		const b = discoverButton(plugin);
		b.click();
		await settle();
		let modal = Modal.opened.at(-1) as ConfirmationModal;
		expect(modal.title).toBe('Autodiscover');
		expect(modal.checkboxes.map((c) => c.label)).toEqual(['Remove entries that no longer exist', 'Overwrite changed entries']);
		Notice.shown.length = 0;
		modal.close();
		await new Promise((r) => setTimeout(r, 750));
		await settle();
		expect(plugin.settings.menus[0]!.items[0]!.items).toEqual(before);
		// cancelled: no notice that claims the sub-items are up to date
		expect(Notice.shown).toEqual([]);

		discoverButton(plugin).click();
		await settle();
		modal = Modal.opened.at(-1) as ConfirmationModal;
		modal.checkboxes[0]!.set(true);
		modal.buttons[0]!.click();
		await new Promise((r) => setTimeout(r, 750));
		await settle();
		const items = plugin.settings.menus[0]!.items[0]!.items;
		expect(items.slice(0, 2)).toEqual([{ label: 'Setup', target: 'pages/Guide/Configure.md' }, { label: 'Web', target: 'https://x.example' }]);
		expect(items.map((i) => i.target)).toContain('pages/Guide/Install.md');
		expect(items.map((i) => i.target)).not.toContain('pages/Guide/Gone.md');
	});

	test('a target that is no note in a folder: a notice that says what to do', async ({ plugin }) => {
		plugin.settings.menus[0]!.items.unshift({ label: '', target: 'posts', lang: '', items: [] });
		await discover(plugin);
		expect(Notice.shown.at(-1)).toContain('Autodiscover needs a target that is a note in a folder');
	});
});

describe('a rename in the vault', () => {
	test('menu targets and other settings paths follow it and are saved', async ({ app, plugin }) => {
		const file = await app.note('pages/Guide/Install.md', {});
		plugin.settings.menus[0]!.items.unshift({ label: '', target: 'pages/Guide/Install.md', lang: '', items: [] });
		app.vault.rename(file, 'pages/Guide/Setup.md');
		app.vault.trigger('rename', file, 'pages/Guide/Install.md');
		await settle();
		expect(plugin.settings.menus[0]!.items[0]!.target).toBe('pages/Guide/Setup.md');
		app.vault.trigger('rename', file, 'pages/Other.md');
		await settle();
		expect(plugin.settings.menus[0]!.items[0]!.target).toBe('pages/Guide/Setup.md');
	});
});

describe('the Autodiscover question', () => {
	const sub = (target: string, label = '') => ({ label, target });
	test('names what it would add, remove and overwrite, and asks only what applies', async ({ app }) => {
		void chooseDiscovery(app as never, { added: [sub('a')], missing: [], changed: [{ item: sub('b', 'B'), found: sub('b') }] });
		let modal = Modal.opened.at(-1) as ConfirmationModal;
		expect(modal.content).toContain('It adds 1 new entry.');
		expect(modal.checkboxes.map((c) => c.label)).toEqual(['Overwrite changed entries']);
		void chooseDiscovery(app as never, { added: [], missing: [sub('pages/x.md')], changed: [] });
		modal = Modal.opened.at(-1) as ConfirmationModal;
		expect(modal.content).toContain('Nothing new was found.');
		expect(modal.checkboxes.map((c) => c.label)).toEqual(['Remove entries that no longer exist']);
		const answer = chooseDiscovery(app as never, { added: [sub('a'), sub('c')], missing: [sub('d')], changed: [{ item: sub('b', 'B'), found: sub('b') }] });
		modal = Modal.opened.at(-1) as ConfirmationModal;
		expect(modal.content).toContain('It adds 2 new entries.');
		modal.checkboxes[1]!.set(true);
		modal.buttons[0]!.click();
		modal.close();
		expect(await answer).toEqual({ remove: false, overwrite: true });
	});
});

describe('the dashboard follows its file', () => {
	test('created, changed, renamed and deleted: the repair warning knows', async ({ app, plugin, run }) => {
		app.enablePlugin('bases-cms', '0.5.15');
		await run('create-dashboard');
		await settle();
		expect(dashboardNeedsRepair(plugin)).toBe(false);
		app.plugins.enabledPlugins.delete('bases-cms');
		expect(dashboardNeedsRepair(plugin)).toBe(true);
		const file = app.vault.getFileByPath(DASHBOARD)!;
		app.vault.rename(file, 'Old.base');
		app.vault.trigger('rename', file, DASHBOARD);
		await settle();
		expect(dashboardNeedsRepair(plugin)).toBe(false);
		app.vault.rename(file, DASHBOARD);
		app.vault.trigger('rename', file, 'Old.base');
		await settle();
		expect(dashboardNeedsRepair(plugin)).toBe(true);
		app.vault.entries.delete(DASHBOARD);
		app.vault.trigger('delete', file);
		await settle();
		expect(dashboardNeedsRepair(plugin)).toBe(false);
	});
});

describe('attachments', () => {
	const path = (app: MockApp, note: string | null, name = 'image') =>
		(app.vault as unknown as { getAvailablePathForAttachments: (n: string, e: string, f: TFile | null) => Promise<string> }).getAvailablePathForAttachments(name, 'png', note === null ? null : app.vault.getFileByPath(note));

	test('a CMS note\'s new attachments go to its area\'s folder, created when needed; other notes keep Obsidian\'s', async ({ app, plugin }) => {
		await app.note('pages/About.md', {});
		await app.note('content/posts/Hello.md', {});
		await app.note('notes/Private.md', {});
		expect(await path(app, 'pages/About.md')).toBe('pages/_attachments/image.png');
		expect(app.vault.getFolderByPath('pages/_attachments')).not.toBeNull();
		await app.vault.create('pages/_attachments/image.png', '');
		expect(await path(app, 'pages/About.md')).toBe('pages/_attachments/image 1.png');
		expect(await path(app, 'content/posts/Hello.md')).toBe('content/posts/_attachments/image.png');
		expect(await path(app, 'notes/Private.md')).toBe('image.png');
		expect(await path(app, null)).toBe('image.png');
		plugin.unload();
		// unloaded: Obsidian's own path again
		expect(await path(app, 'pages/About.md')).toBe('image.png');
	});

	test('a multipage post with Store attachments in folder: the post\'s own folder', async ({ app, plugin }) => {
		await app.note('content/posts/Book/Part.md', {});
		plugin.settings.features.multipage = true;
		plugin.settings.content.postAttachments = { on: true, folder: 'files' };
		expect(await path(app, 'content/posts/Book/Part.md')).toBe('content/posts/Book/files/image.png');
	});

	test('an Obsidian without the method: nothing is wrapped', ({ app, plugin }) => {
		const bare = { vault: {} } as never;
		expect(routeAttachments(bare, () => plugin.settings)).toBeNull();
		void app;
	});
});

describe('plugin autosetup', () => {
	const pluginRow = (plugin: unknown, id: string) => {
		const row = new Setting(new El('div'));
		const def = all(tabOf(plugin).getSettingDefinitions()).find((i) => (i['aliases'] as string[] | undefined)?.includes(id))!;
		(def['render'] as (s: Setting) => void)(row);
		return row.buttons[0]!;
	};

	test('Folder notes: names folder notes like their folder; once set up, it says so', async ({ app, plugin }) => {
		let stored: Record<string, unknown> = { folderNoteName: 'index', storageLocation: 'parentFolder', other: true };
		const instance = { settings: stored, loadData: async () => stored, saveData: async (d: Record<string, unknown>) => void ((stored = d), (instance.settings = d)) };
		app.enablePlugin('folder-notes', '1.8.29', instance);
		pluginRow(plugin, 'folder-notes').click();
		await settle();
		expect(stored).toEqual({ folderNoteName: '{{folder_name}}', newFolderNoteName: '{{folder_name}}', storageLocation: 'insideFolder', other: true });
		expect(Notice.shown.at(-1)).toBe('Folder notes now names folder notes like their folder.');
		pluginRow(plugin, 'folder-notes').click();
		await settle();
		expect(Notice.shown.at(-1)).toBe('Folder notes is already set up.');
	});

	test('Bases CMS: the dashboard\'s views become cards and back to tables when it is off; the user\'s lines stay', async ({ app, plugin, run }) => {
		await run('create-dashboard');
		const file = app.vault.getFileByPath(DASHBOARD)!;
		await app.vault.modify(file, (await app.vault.read(file)) + '  - type: table\n    name: Mine\n');
		await settle();
		app.enablePlugin('bases-cms', '0.5.15');
		const tabDesc = () => String(all(tabOf(plugin).getSettingDefinitions()).find((i) => i['name'] === 'Autosetup' && String(i['desc']).includes('CMS.base'))?.['desc']);
		expect(tabDesc()).toContain('has views that need Bases CMS');
		pluginRow(plugin, 'bases-cms').click();
		await settle();
		const text = await app.vault.read(file);
		expect(text).not.toContain('type: table');
		expect(text).toContain('    name: Mine');
		expect(Notice.shown.at(-1)).toMatch(/CMS\.base/);
		app.plugins.enabledPlugins.delete('bases-cms');
		await run('repair-dashboard');
		await settle();
		expect(await app.vault.read(file)).not.toContain('type: cms');
		await run('repair-dashboard');
		await settle();
		expect(Notice.shown.at(-1)).toMatch(/CMS\.base/);
	});

	test('Repair dashboard without CMS.base creates it', async ({ app, run }) => {
		await run('repair-dashboard');
		await settle();
		expect(app.vault.getFileByPath(DASHBOARD)).toBeInstanceOf(TFile);
		expect(Notice.shown.at(-1)).toBe('Created CMS.base.');
	});
});
