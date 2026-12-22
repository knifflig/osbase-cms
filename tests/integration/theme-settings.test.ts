/**
 * Website → Preview in Obsidian: live updates beside the Theme entry, the Theme entry giving way to a
 * note while a custom app is set, the theme's Colours and Fonts sub-pages, and custom CSS read from a
 * file in the vault (src/features/website/custom-css.ts).
 */
import type { SettingDefinitionItem } from 'obsidian';
import { describe, vi } from 'vitest';
import { CSS_DEBOUNCE_MS, CSS_MAX_BYTES } from '../../src/features/website/custom-css';
import type { OsbaseCmsSettingTab } from '../../src/ui/settings/tab';
import { expect, settle, test } from '../fixtures';
import { El, type MockApp, Notice, Setting, type TFile } from '../mocks/obsidian';

type Item = SettingDefinitionItem & Record<string, unknown>;
type Tab = Pick<OsbaseCmsSettingTab, 'getSettingDefinitions' | 'getControlValue' | 'setControlValue'> & { updates: number };

function tabOf(plugin: unknown): Tab {
	return (plugin as { settingTabs: unknown[] }).settingTabs[0] as Tab;
}

function value<T>(v: T | (() => T)): T {
	return typeof v === 'function' ? (v as () => T)() : v;
}

function children(item: Item): Item[] {
	return Array.isArray(item['items']) ? (item['items'] as Item[]) : [];
}

function all(items: readonly SettingDefinitionItem[]): Item[] {
	return items.flatMap((i) => [i as Item, ...all(children(i as Item))]);
}

/** The first definition named `name` (or with that heading) below `within`. */
function find(within: readonly SettingDefinitionItem[], name: string): Item {
	const hit = all(within).find((i) => i['name'] === name || i['heading'] === name);
	if (hit === undefined) throw new Error(`no setting ${name}`);
	return hit;
}

/** Creates a file, and its folder if missing. */
async function make(app: MockApp, path: string, body: string): Promise<TFile> {
	const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
	if (dir !== '' && app.vault.getFolderByPath(dir) === null) await app.vault.createFolder(dir);
	return app.vault.create(path, body);
}

function preview(tab: Tab): Item {
	return find(tab.getSettingDefinitions(), 'Preview in Obsidian');
}

function themePage(tab: Tab): Item {
	return children(preview(tab)).find((i) => i['type'] === 'page' && i['name'] === 'Theme')!;
}

describe('preview group', () => {
	test('live updates sit in the group, no longer on the theme page', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const live = children(preview(tab)).find((i) => i['name'] === 'Live updates')!;
		expect((live['control'] as { key: string; type: string })).toMatchObject({ key: 'live', type: 'toggle' });
		expect(all(children(themePage(tab))).some((i) => (i['control'] as { key?: string } | undefined)?.key === 'live')).toBe(false);
		await tab.setControlValue('live', false);
		expect(plugin.settings.live).toBe(false);
		expect(value(themePage(tab)['displayValue'])).toBe('Default');
	});

	test('the order: place, custom app, address, live updates, theme', ({ plugin }) => {
		expect(children(preview(tabOf(plugin))).map((i) => i['name'])).toEqual(['Show on website', 'Use custom app', 'Address on this computer', 'Live updates', 'Theme', 'Theme']);
	});

	test('a custom app hides the theme entry and shows why', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const items = children(preview(tab));
		const [page, note] = items.filter((i) => i['name'] === 'Theme');
		expect(page!['type']).toBe('page');
		expect(value(page!['visible'])).toBe(true);
		expect(value(note!['visible'])).toBe(false);
		const updates = tab.updates;
		await tab.setControlValue('website.app', 'me/my-website');
		expect(plugin.settings.website.app).toBe('me/my-website');
		// redrawn, so the entry follows at once
		expect(tab.updates).toBe(updates + 1);
		expect(value(page!['visible'])).toBe(false);
		expect(value(note!['visible'])).toBe(true);
		expect(note!['desc']).toBe('A custom app has its own design; the theme applies only to the app osBase CMS delivers.');
		await tab.setControlValue('website.app', '');
		expect(value(page!['visible'])).toBe(true);
	});
});

describe('theme page', () => {
	test('the preset offers Default instead of the website\'s own; sub-pages Colours and Fonts', ({ plugin }) => {
		const page = themePage(tabOf(plugin));
		const preset = find([page], 'Preset')['control'] as { options: Record<string, string> };
		expect(Object.values(preset.options)).toEqual(['Default', 'Mono', 'Forest', 'Ocean', 'Plum']);
		expect(all(children(page)).filter((i) => i['type'] === 'page').map((i) => i['name'])).toEqual(expect.arrayContaining(['Colours', 'Fonts']));
		expect(all([page]).map((i) => i['name'])).toEqual(expect.arrayContaining(['Density', 'Corner radius', 'From a file in the vault', 'Custom CSS', 'CSS file']));
	});

	test('a colour: the dropdown follows the stored value; Default, a name and Custom write it', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const colors = plugin.settings.theme.colors;
		const page = find([themePage(tab)], 'Colours');
		const accent = children(children(page)[0]!).find((i) => i['name'] === 'Accent')!;
		const code = find([accent], 'Colour code');
		const dropdown = find([accent], 'Colour')['control'] as { key: string; options: Record<string, string> };
		expect(dropdown.key).toBe('theme.colorChoice.accent');
		expect(Object.keys(dropdown.options)).toHaveLength(15);
		expect(tab.getControlValue(dropdown.key)).toBe('default');
		expect(value(code['visible'])).toBe(false);
		expect(value(accent['displayValue'])).toBe('Default');
		expect(value(page['displayValue'])).toBe('Default');

		await tab.setControlValue(dropdown.key, 'teal');
		expect(colors.accent).toBe('#0d9488');
		expect(value(accent['displayValue'])).toBe('Teal');
		expect(value(page['displayValue'])).toBe('1 set');
		// a value written elsewhere (data.json from another device) shows as its name or Custom
		colors.accent = '#DC2626';
		expect(tab.getControlValue(dropdown.key)).toBe('red');
		colors.accent = 'light-dark(#fff, #111)';
		expect(tab.getControlValue(dropdown.key)).toBe('custom');
		expect(value(code['visible'])).toBe(true);
		expect(value(accent['displayValue'])).toBe('light-dark(#fff, #111)');

		await tab.setControlValue(dropdown.key, 'default');
		expect(colors.accent).toBe('');
		// Custom keeps the value and shows the code field, even for a named colour's code
		colors.accent = '#2563eb';
		const updates = tab.updates;
		await tab.setControlValue(dropdown.key, 'custom');
		expect(tab.updates).toBe(updates + 1);
		expect(colors.accent).toBe('#2563eb');
		expect(tab.getControlValue(dropdown.key)).toBe('custom');
		expect(value(code['visible'])).toBe(true);
		// writing the choice back as the tab read it changes nothing
		await tab.setControlValue(dropdown.key, tab.getControlValue(dropdown.key));
		expect(colors.accent).toBe('#2563eb');
		await tab.setControlValue(dropdown.key, 'blue');
		expect(tab.getControlValue(dropdown.key)).toBe('blue');
	});

	test('a custom colour: the code field and the picker write the same value', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const colors = plugin.settings.theme.colors;
		colors.surface = '#abc';
		const code = find([find([themePage(tab)], 'Surface')], 'Colour code');
		const setting = new Setting(new El('div'));
		(code['render'] as (s: Setting) => void)(setting);
		const [text] = setting.texts;
		const [picker] = setting.pickers;
		expect(text!.getValue()).toBe('#abc');
		expect(picker!.getValue()).toBe('#aabbcc');

		picker!.pick('#112233');
		await settle();
		expect(colors.surface).toBe('#112233');
		expect(text!.getValue()).toBe('#112233');

		text!.type('oklch(60% 0.1 200)');
		await settle();
		expect(colors.surface).toBe('oklch(60% 0.1 200)');
		// not a hex code: the picker shows a neutral swatch and says how to replace the value
		expect(picker!.getValue()).toBe('#808080');
		expect(setting.desc).toBe('Not a hex code: change it here to replace it.');
		expect(text!.getValue()).toBe('oklch(60% 0.1 200)');
		text!.type('#445566');
		await settle();
		expect(picker!.getValue()).toBe('#445566');
		// the picker's own echo of a short code does not rewrite the field while typing
		text!.type('#abc');
		await settle();
		expect(picker!.getValue()).toBe('#aabbcc');
		expect(text!.getValue()).toBe('#abc');
		expect(colors.surface).toBe('#abc');

		// no url() or image: refused with a message, the stored value stays
		text!.type('url(https://x.example/a.png)');
		await settle();
		expect(colors.surface).toBe('#abc');
		expect(setting.desc).toBe('Enter a CSS colour (no url() or image).');
		text!.type('');
		await settle();
		expect(colors.surface).toBe('');
		expect(setting.desc).toContain('A CSS colour');

		// a stored value that is no hex code: drawing the row keeps it; only using the picker replaces it
		for (const v of ['light-dark(#fff, #111)', 'var(--x)', 'rgb(0 0 0)']) {
			colors.surface = v;
			const other = new Setting(new El('div'));
			(code['render'] as (s: Setting) => void)(other);
			await settle();
			expect(other.pickers[0]!.getValue()).toBe('#808080');
			expect(other.desc).toBe('Not a hex code: change it here to replace it.');
			expect(colors.surface).toBe(v);
		}
		const last = new Setting(new El('div'));
		(code['render'] as (s: Setting) => void)(last);
		last.pickers[0]!.pick('#204060');
		await settle();
		expect(colors.surface).toBe('#204060');
		expect(last.desc).toContain('A CSS colour');
	});

	test('fonts: a dropdown per kind of text with readable names and a sample that follows it', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const fonts = () => find([themePage(tab)], 'Fonts');
		expect(children(children(fonts())[0]!).map((i) => i['name'])).toEqual(['Headings', 'Text', 'Code', 'Menus and buttons']);
		expect(value(fonts()['displayValue'])).toBe('Default');
		plugin.settings.theme.fonts.code = 'mono';
		const setting = new Setting(new El('div'));
		(find([fonts()], 'Headings')['render'] as (s: Setting) => void)(setting);
		const [dropdown] = setting.dropdowns;
		const sample = setting.descFragment!.find((e) => e.cls === 'osbase-cms-font-sample')!;
		expect(Object.values(dropdown!.options)).toEqual(['Default', 'System sans-serif', 'System serif', 'Rounded', 'Humanist', 'Slab serif', 'Monospace']);
		expect(dropdown!.getValue()).toBe('default');
		expect(setting.desc).toContain("Page titles and headings. Default is the app's own font.");
		expect(sample.css['--osbase-cms-sample-font']).toBe('inherit');

		// choosing a font sets the sample at once (an open sub-page is not drawn again) and saves it
		dropdown!.select('slab');
		await settle();
		expect(sample.css['--osbase-cms-sample-font']).toContain('Rockwell');
		expect(plugin.settings.theme.fonts.headings).toBe('slab');
		expect(value(fonts()['displayValue'])).toBe('Headings: Slab serif, Code: Monospace');
		// a row drawn later starts with the stored font
		const code = new Setting(new El('div'));
		(find([fonts()], 'Code')['render'] as (s: Setting) => void)(code);
		expect(code.dropdowns[0]!.getValue()).toBe('mono');
		expect(code.descFragment!.find((e) => e.cls === 'osbase-cms-font-sample')!.css['--osbase-cms-sample-font']).toContain('monospace');
	});

	test('custom CSS: the toggle switches between the text and a CSS file of the vault', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const page = () => themePage(tab);
		const text = () => all([page()]).find((i) => (i['control'] as { key?: string } | undefined)?.key === 'theme.customCss')!;
		const file = () => find([page()], 'CSS file');
		expect(tab.getControlValue('theme.customCssFromFile')).toBe(false);
		expect(value(text()['visible'])).toBe(true);
		expect(value(file()['visible'])).toBe(false);
		await tab.setControlValue('theme.customCssFromFile', true);
		expect(plugin.settings.theme.customCssSource).toBe('file');
		expect(tab.getControlValue('theme.customCssFromFile')).toBe(true);
		expect(value(file()['visible'])).toBe(true);
		expect(value(text()['visible'])).toBe(false);
		const control = file()['control'] as { type: string; key: string; filter: (f: TFile) => boolean };
		expect(control).toMatchObject({ type: 'file', key: 'theme.customCssFile' });
		const css = await make(app, 'site/theme.css', 'a { color: red; }');
		const note = await make(app, 'site/Note.md', '');
		expect(control.filter(css)).toBe(true);
		expect(control.filter(note)).toBe(false);
		await tab.setControlValue('theme.customCssFromFile', false);
		expect(plugin.settings.theme.customCssSource).toBe('text');
	});
});

describe('custom CSS file', () => {
	type Data = { theme: { customCss: string; customCssFileText: string; customCssFile: string } };
	const saved = (plugin: unknown) => (plugin as { data: Data }).data.theme;

	/** Points the setting at `path` as the user does (the file is read at once). */
	async function useFile(tab: Tab, path: string): Promise<void> {
		await tab.setControlValue('theme.customCssFromFile', true);
		await tab.setControlValue('theme.customCssFile', path);
	}

	test('choosing the file copies it apart from the written CSS, at once; back to text shows the own CSS unchanged', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await tab.setControlValue('theme.customCss', 'p { color: navy; }');
		await make(app, 'site/theme.css', 'h1 { color: teal; }');
		const read = vi.spyOn(app.vault, 'cachedRead');
		await tab.setControlValue('theme.customCssFromFile', true);
		// no file chosen yet: nothing to read, no hint
		expect(read).not.toHaveBeenCalled();
		expect(plugin.customCss.problem).toBeNull();
		await tab.setControlValue('theme.customCssFile', 'site/theme.css');
		expect(read).toHaveBeenCalledTimes(1);
		expect(plugin.settings.theme).toMatchObject({ customCss: 'p { color: navy; }', customCssFileText: 'h1 { color: teal; }' });
		expect(saved(plugin)).toMatchObject({ customCss: 'p { color: navy; }', customCssFileText: 'h1 { color: teal; }' });
		await tab.setControlValue('theme.customCssFromFile', false);
		expect(plugin.settings.theme.customCssSource).toBe('text');
		expect(tab.getControlValue('theme.customCss')).toBe('p { color: navy; }');
	});

	test('a change to the file is copied; several changes in a row are read once; the same text is not saved', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const file = await make(app, 'site/theme.css', 'a {}');
		await useFile(tab, 'site/theme.css');
		const read = vi.spyOn(app.vault, 'cachedRead');
		await app.vault.modify(file, 'a { color: red; }');
		await app.vault.modify(file, 'a { color: blue; }');
		// nothing is read until the debounce fires, then once
		expect(read).not.toHaveBeenCalled();
		expect(CSS_DEBOUNCE_MS).toBe(500);
		// another file's change is no reason to read
		const other = await make(app, 'site/other.css', '');
		await app.vault.modify(other, 'b {}');
		plugin.customCss.schedule.run();
		await settle();
		expect(read).toHaveBeenCalledTimes(1);
		expect(plugin.settings.theme.customCssFileText).toBe('a { color: blue; }');
		// the same text again (another device's copy, or a save without a change): no save
		const save = vi.spyOn(plugin, 'saveSettings');
		app.vault.trigger('modify', file);
		plugin.customCss.schedule.run();
		await settle();
		expect(save).not.toHaveBeenCalled();
	});

	test('settings changed on another device are not copied back', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await make(app, 'site/theme.css', 'here {}');
		await useFile(tab, 'site/theme.css');
		plugin.customCss.schedule.run();
		await settle();
		// the other device copied its version of the file; this one's file has not synced yet
		(plugin as unknown as { data: unknown }).data = { ...structuredClone(plugin.settings), theme: { ...plugin.settings.theme, customCssFileText: 'there {}' } };
		const read = vi.spyOn(app.vault, 'cachedRead');
		const save = vi.spyOn(plugin, 'saveSettings');
		await plugin.onExternalSettingsChange();
		plugin.customCss.schedule.run();
		await settle();
		expect(read).not.toHaveBeenCalled();
		expect(save).not.toHaveBeenCalled();
		expect(plugin.settings.theme.customCssFileText).toBe('there {}');
	});

	test('a renamed file is followed; the setting takes its new path', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const file = await make(app, 'site/theme.css', 'a {}');
		await useFile(tab, 'site/theme.css');
		const updates = tab.updates;
		await app.vault.createFolder('design');
		app.vault.rename(file, 'design/site.css');
		app.vault.trigger('rename', file, 'site/theme.css');
		expect(plugin.settings.theme.customCssFile).toBe('design/site.css');
		plugin.customCss.schedule.run();
		await settle();
		expect(saved(plugin).customCssFile).toBe('design/site.css');
		expect(tab.updates).toBeGreaterThan(updates);
		// a file renamed onto the path is read; another file's rename is ignored
		await tab.setControlValue('theme.customCssFile', 'other.css');
		const moved = await make(app, 'somewhere.css', 'c {}');
		app.vault.rename(moved, 'other.css');
		app.vault.trigger('rename', moved, 'somewhere.css');
		app.vault.trigger('rename', file, 'unrelated.css');
		plugin.customCss.schedule.run();
		await settle();
		expect(plugin.settings.theme.customCssFile).toBe('other.css');
		expect(plugin.settings.theme.customCssFileText).toBe('c {}');
	});

	test('a deleted or missing file keeps the last copy, shows "File not found" and logs at info, without an alert', async ({ app, plugin, fileLog }) => {
		plugin.settings.logging.debug = true;
		plugin.settings.logging.levels.file = 'info';
		plugin.logs.apply(plugin.settings.logging);
		const tab = tabOf(plugin);
		const file = await make(app, 'site/theme.css', 'a { color: red; }');
		await useFile(tab, 'site/theme.css');
		const hint = () => children(find([themePage(tab)], 'Custom CSS')).at(-1)!;
		expect(value(hint()['visible'])).toBe(false);

		app.vault.entries.delete(file.path);
		const updates = tab.updates;
		app.vault.trigger('delete', file);
		plugin.customCss.schedule.run();
		await settle();
		expect(plugin.customCss.problem).toBe('missing');
		expect(plugin.settings.theme.customCssFileText).toBe('a { color: red; }');
		expect(tab.updates).toBe(updates + 1);
		expect(value(hint()['visible'])).toBe(true);
		expect(hint()['name']).toBe('File not found');
		expect(hint()['desc']).toBe('site/theme.css: the website keeps the CSS copied last.');
		expect(Notice.shown).toEqual([]);
		const records = (await fileLog()).filter((r) => r.message.includes('is not copied'));
		expect(records).toHaveLength(1);
		expect(records[0]!.level).toBe('info');

		// still missing: no second record; created again: read, and the hint goes
		app.vault.trigger('delete', file);
		plugin.customCss.schedule.run();
		await settle();
		expect((await fileLog()).filter((r) => r.message.includes('is not copied'))).toHaveLength(1);
		await make(app, 'site/theme.css', 'a { color: green; }');
		plugin.customCss.schedule.run();
		await settle();
		expect(plugin.customCss.problem).toBeNull();
		expect(plugin.settings.theme.customCssFileText).toBe('a { color: green; }');
		// back to written CSS: the hint never shows, the file is not read
		await tab.setControlValue('theme.customCssFromFile', false);
		expect(value(hint()['visible'])).toBe(false);
	});

	test('only a .css file of at most 256 KB is copied; else a hint and nothing copied', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const hint = () => children(find([themePage(tab)], 'Custom CSS')).at(-1)!;
		await make(app, 'site/theme.css', 'ok {}');
		await useFile(tab, 'site/theme.css');
		const read = vi.spyOn(app.vault, 'cachedRead');
		await make(app, 'pages/Note.md', 'h1 { color: red }');
		await tab.setControlValue('theme.customCssFile', 'pages/Note.md');
		expect(read).not.toHaveBeenCalled();
		expect(plugin.customCss.problem).toBe('not-css');
		expect(hint()['name']).toBe('Not a CSS file');
		expect(plugin.settings.theme.customCssFileText).toBe('ok {}');

		// over the limit by the vault's index: not even read
		const big = await make(app, 'site/big.css', 'x {}');
		big.stat.size = CSS_MAX_BYTES + 1;
		await tab.setControlValue('theme.customCssFile', 'site/big.css');
		expect(read).not.toHaveBeenCalled();
		expect(plugin.customCss.problem).toBe('too-large');
		expect(hint()['name']).toBe('File too large, at most 256 KB');
		// over the limit by its text (the index lags behind a write)
		await make(app, 'site/grown.css', 'y'.repeat(CSS_MAX_BYTES + 1));
		await tab.setControlValue('theme.customCssFile', 'site/grown.css');
		expect(plugin.customCss.problem).toBe('too-large');
		expect(plugin.settings.theme.customCssFileText).toBe('ok {}');
		// exactly the limit is fine
		await make(app, 'site/full.css', 'z'.repeat(CSS_MAX_BYTES));
		await tab.setControlValue('theme.customCssFile', 'site/full.css');
		expect(plugin.customCss.problem).toBeNull();
		expect(plugin.settings.theme.customCssFileText).toHaveLength(CSS_MAX_BYTES);
		expect(Notice.shown).toEqual([]);
	});

	test('a read that ends after the user switched to text, chose another file, or after unload writes nothing', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const file = await make(app, 'site/theme.css', 'a {}');
		await make(app, 'site/other.css', 'other {}');
		await useFile(tab, 'site/theme.css');
		const save = vi.spyOn(plugin, 'saveSettings');
		/** Holds the next read until release() is called. */
		const holdRead = () => {
			let release = () => {};
			const real = app.vault.cachedRead.bind(app.vault);
			vi.spyOn(app.vault, 'cachedRead').mockImplementationOnce(async (f) => {
				await new Promise<void>((r) => (release = r));
				return real(f);
			});
			return () => release();
		};

		await app.vault.modify(file, 'slow {}');
		let release = holdRead();
		plugin.customCss.schedule.run();
		await settle();
		await tab.setControlValue('theme.customCssFromFile', false);
		save.mockClear();
		release();
		await settle();
		expect(save).not.toHaveBeenCalled();
		expect(plugin.settings.theme.customCssFileText).toBe('a {}');

		// another file chosen while the read runs: only the newer read writes
		await tab.setControlValue('theme.customCssFromFile', true);
		release = holdRead();
		app.vault.trigger('modify', file);
		plugin.customCss.schedule.run();
		await settle();
		await tab.setControlValue('theme.customCssFile', 'site/other.css');
		release();
		await settle();
		expect(plugin.settings.theme.customCssFileText).toBe('other {}');

		// unloaded while reading
		await tab.setControlValue('theme.customCssFile', 'site/theme.css');
		expect(plugin.settings.theme.customCssFileText).toBe('slow {}');
		release = holdRead();
		await app.vault.modify(file, 'late {}');
		plugin.customCss.schedule.run();
		await settle();
		plugin.unload();
		save.mockClear();
		release();
		await settle();
		expect(save).not.toHaveBeenCalled();
		expect(plugin.settings.theme.customCssFileText).toBe('slow {}');
	});

	test('a file that can not be read: one alert, the copy stays', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await make(app, 'site/theme.css', 'a {}');
		vi.spyOn(app.vault, 'cachedRead').mockRejectedValueOnce(new Error('EACCES'));
		await useFile(tab, 'site/theme.css');
		expect(Notice.shown).toEqual(['Could not read site/theme.css. Check that the file is readable, then change the setting again.']);
		expect(plugin.settings.theme.customCssFileText).toBe('');
	});

	test('on load the file is read; written CSS is left alone', async ({ app, plugin }) => {
		// the plugin is loaded with the default settings: written CSS, nothing to read
		const read = vi.spyOn(app.vault, 'cachedRead');
		plugin.customCss.schedule.run();
		await settle();
		expect(read).not.toHaveBeenCalled();
		// a reload with a file set reads it once
		await make(app, 'site/theme.css', 'p {}');
		plugin.settings.theme.customCssSource = 'file';
		plugin.settings.theme.customCssFile = 'site/theme.css';
		plugin.customCss.stop();
		plugin.customCss.start();
		plugin.customCss.schedule.run();
		await settle();
		expect(plugin.settings.theme.customCssFileText).toBe('p {}');
		expect(plugin.settings.theme.customCss).toBe('');
	});

	test('unload stops listening and drops a pending read', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const file = await make(app, 'site/theme.css', 'a {}');
		await useFile(tab, 'site/theme.css');
		await app.vault.modify(file, 'a { color: red; }');
		const read = vi.spyOn(app.vault, 'cachedRead');
		plugin.unload();
		// the pending read was cancelled
		plugin.customCss.schedule.run();
		await app.vault.modify(file, 'a { color: blue; }');
		plugin.customCss.schedule.run();
		await settle();
		expect(read).not.toHaveBeenCalled();
		expect(plugin.settings.theme.customCssFileText).toBe('a {}');
	});
});
