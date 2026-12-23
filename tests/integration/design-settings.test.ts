/**
 * The settings of round 4 that shape the delivered website: page titles, menu orientation, the footer's
 * plugin reference, the dark logo, the link colour and every hex form, the type scale and line length,
 * custom fonts (upload, import, web address, the picker), presets from installed Obsidian themes and
 * the locked feature Enable JavaScript.
 */
import type { SettingDefinitionItem } from 'obsidian';
import { describe } from 'vitest';
import { themeCss } from '../../src/core/settings/theme-css';
import { FontPickerModal } from '../../src/ui/modals/font-picker';
import { NameModal } from '../../src/ui/modals/name';
import type { FontOption } from '../../src/ui/settings/font-choices';
import type { OsbaseCmsSettingTab } from '../../src/ui/settings/tab';
import { expect, settle, test } from '../fixtures';
import { El, type FuzzySuggestModal, type MockApp, Modal, Notice, Platform, Setting } from '../mocks/obsidian';

type Item = SettingDefinitionItem & Record<string, unknown>;
type Tab = Pick<OsbaseCmsSettingTab, 'getSettingDefinitions' | 'getControlValue' | 'setControlValue' | 'themeNames' | 'applyThemePreset'> & { updates: number; containerEl: El };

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

function find(within: readonly SettingDefinitionItem[], name: string): Item {
	const hit = all(within).find((i) => i['name'] === name || i['heading'] === name);
	if (hit === undefined) throw new Error(`no setting ${name}`);
	return hit;
}

function render(item: Item): Setting {
	const s = new Setting(new El('div'));
	(item['render'] as (s: Setting) => void)(s);
	return s;
}

function keyOf(item: Item): string | undefined {
	return (item['control'] as { key?: string } | undefined)?.key;
}

const themePage = (tab: Tab): Item => find(tab.getSettingDefinitions(), 'Theme');
const fontsPage = (tab: Tab): Item => find([themePage(tab)], 'Fonts');

function lastModal<T>(cls: abstract new (...args: never[]) => T): T {
	const m = [...Modal.opened].reverse().find((x) => x instanceof (cls as unknown as typeof Modal));
	if (m === undefined) throw new Error(`no ${cls.name}`);
	return m as T;
}

describe('pages and menus', () => {
	test('Show page titles: off by default, a toggle on Pages that says pages write their own # Title', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const row = find(tab.getSettingDefinitions(), 'Show page titles');
		expect(keyOf(row)).toBe('pages.showTitles');
		expect(row['desc']).toBe('Off: each page writes its own heading, for example # About us. On: the website shows the title above the text.');
		expect(tab.getControlValue('pages.showTitles')).toBe(false);
		await tab.setControlValue('pages.showTitles', true);
		expect(plugin.settings.pages.showTitles).toBe(true);
	});

	test('each menu: Orientation before Items; the footer menu has Hide plugin reference above Items, the others not', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const menus = find(tab.getSettingDefinitions(), 'Menus');
		const [header, footer] = children(menus);
		const names = (m: Item) => children(m).map((i) => i['name'] ?? i['heading']);
		expect(names(header!)).toEqual(['Key', 'Orientation', 'Items', 'Default']);
		expect(names(footer!)).toEqual(['Key', 'Orientation', 'Hide plugin reference', 'Items', 'Default']);
		const orientation = children(header!)[1]!;
		expect(keyOf(orientation)).toBe('menus.0.orientation');
		expect((orientation['control'] as { options: Record<string, string> }).options).toEqual({ left: 'Left', middle: 'Middle', right: 'Right' });
		expect(value(header!['displayValue'])).toBe('1 item, middle');
		const updates = tab.updates;
		await tab.setControlValue('menus.0.orientation', 'right');
		expect(plugin.settings.menus[0]!.orientation).toBe('right');
		expect(tab.updates).toBe(updates + 1);
		expect(value(header!['displayValue'])).toBe('1 item, right');
		expect(keyOf(children(footer!)[2]!)).toBe('menus.1.hideReference');
		expect(tab.getControlValue('menus.1.hideReference')).toBe(false);
		await tab.setControlValue('menus.1.hideReference', true);
		expect(plugin.settings.menus[1]!.hideReference).toBe(true);
	});

	test('Sign in: in each default menu as "Sign in" with Hide and no target; it can be dragged, never deleted', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const [header, footer] = children(find(tab.getSettingDefinitions(), 'Menus'));
		const itemsOf = (m: Item) => children(m).find((i) => i['heading'] === 'Items')!;
		for (const [m, n, shown] of [[header!, 0, 'Shown'], [footer!, 1, 'Hidden']] as const) {
			const page = children(itemsOf(m))[0]!;
			expect(page['name']).toBe('Sign in');
			expect(value(page['displayValue'])).toBe(shown);
			expect(children(page).map((i) => i['name'])).toEqual(['Hide', 'Default']);
			expect(keyOf(children(page)[0]!)).toBe(`menus.${n}.items.0.hidden`);
		}
		await tab.setControlValue('menus.1.items.0.hidden', false);
		expect(plugin.settings.menus[1]!.items[0]!.hidden).toBe(false);
		// deleting it is refused with a notice, nothing is asked
		plugin.settings.menus[0]!.items.unshift({ label: '', target: 'posts', lang: '', items: [] });
		let list = itemsOf(children(find(tab.getSettingDefinitions(), 'Menus'))[0]!);
		(list['onDelete'] as (i: number) => void)(1);
		await settle();
		expect(Notice.shown.at(-1)).toBe("Sign in is a default and can't be deleted.");
		expect(Modal.opened).toHaveLength(0);
		expect(plugin.settings.menus[0]!.items.map((i) => i.target)).toEqual(['posts', '@sign-in']);
		// dragged to the front, it stays there
		(list['onReorder'] as (a: number, b: number) => void)(1, 0);
		await settle();
		expect(plugin.settings.menus[0]!.items.map((i) => i.target)).toEqual(['@sign-in', 'posts']);
		// Add item puts a new item before a Sign in item that is last, else at the end
		list = itemsOf(children(find(tab.getSettingDefinitions(), 'Menus'))[0]!);
		(list['addItem'] as { action: () => void }).action();
		expect(plugin.settings.menus[0]!.items.map((i) => i.target)).toEqual(['@sign-in', 'posts', '']);
		const footerList = itemsOf(children(find(tab.getSettingDefinitions(), 'Menus'))[1]!);
		(footerList['addItem'] as { action: () => void }).action();
		expect(plugin.settings.menus[1]!.items.map((i) => i.target)).toEqual(['', '@sign-in']);
	});

	test('a new menu is centred and has no plugin reference setting', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const add = (find(tab.getSettingDefinitions(), 'Menus')['addItem'] as { action: () => void }).action;
		add();
		lastModal(NameModal).submit('sidebar');
		await settle();
		expect(plugin.settings.menus[2]).toEqual({ key: 'sidebar', orientation: 'middle', items: [] });
	});
});

describe('logo', () => {
	test('Logo (light) and Logo for dark mode: vault paths with image suggestions', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const page = find(tab.getSettingDefinitions(), 'Logo');
		expect(children(page).map((i) => i['name'])).toEqual(['Name', 'Alternative text', 'Logo', 'Logo for dark mode', 'Wordmark']);
		const dark = render(find([page], 'Logo for dark mode'));
		dark.texts[0]!.type('pages/_attachments/logo-dark.svg');
		await settle();
		expect(plugin.settings.site.logoDark).toBe('pages/_attachments/logo-dark.svg');
		expect(value(page['displayValue'])).toBe('None');
		plugin.settings.site.logo.path = 'pages/_attachments/logo.svg';
		expect(value(page['displayValue'])).toBe('pages/_attachments/logo.svg, with a dark logo');
	});
});

describe('colours', () => {
	test('the Links colour has its own entry, and writes --link', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const links = find([find([themePage(tab)], 'Colours')], 'Links');
		expect(String(links['desc'])).toContain('Default is the text colour');
		await tab.setControlValue('theme.colorChoice.link', 'orange');
		expect(plugin.settings.theme.colors.link).toBe('#ea580c');
		expect(themeCss(plugin.settings.theme)).toBe(':root{--link:#ea580c}');
	});

	test('Custom takes every hex form; the picker shows 4 and 8 digits without their transparency', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const colors = plugin.settings.theme.colors;
		const code = find([find([find([themePage(tab)], 'Colours')], 'Links')], 'Colour code');
		const row = render(code);
		const [text] = row.texts;
		const [picker] = row.pickers;
		for (const [typed, shown, alpha] of [
			['#abc', '#aabbcc', false],
			['#abcd', '#aabbcc', true],
			['#a1b2c3', '#a1b2c3', false],
			['#A1B2C3D4', '#a1b2c3', true],
			['light-dark(#8c3b19, #e8a27c)', '#808080', false],
		] as const) {
			text!.type(typed);
			await settle();
			expect(colors.link).toBe(typed);
			expect(picker!.getValue()).toBe(shown);
			expect(row.desc.startsWith('A hex code with transparency')).toBe(alpha);
		}
		expect(themeCss(plugin.settings.theme)).toBe(':root{--link:light-dark(#8c3b19, #e8a27c)}');
	});
});

describe('type scale and line length', () => {
	test('Text size, Heading scale and Line length: dropdowns of strings over numbers or null', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const page = themePage(tab);
		const size = find([page], 'Text size');
		const scale = find([page], 'Heading scale');
		const measure = find([page], 'Line length');
		expect(Object.keys((size['control'] as { options: Record<string, string> }).options)).toEqual(['', '14px', '15px', '16px', '17px', '18px', '19px', '20px', '21px', '22px']);
		expect((scale['control'] as { options: Record<string, string> }).options).toEqual({ '': 'Default', '1.125': '1.125 (Major second)', '1.2': '1.2 (Minor third)', '1.25': '1.25 (Major third)', '1.333': '1.333 (Perfect fourth)' });
		for (const k of ['theme.typeScale.base', 'theme.typeScale.ratio', 'theme.measure']) expect(tab.getControlValue(k)).toBe('');
		await tab.setControlValue('theme.typeScale.base', '17px');
		await tab.setControlValue('theme.typeScale.ratio', '1.2');
		await tab.setControlValue('theme.measure', '70ch');
		expect(plugin.settings.theme.typeScale).toEqual({ base: 17, ratio: 1.2 });
		expect(plugin.settings.theme.measure).toBe(70);
		expect([tab.getControlValue('theme.typeScale.base'), tab.getControlValue('theme.typeScale.ratio'), tab.getControlValue('theme.measure')]).toEqual(['17px', '1.2', '70ch']);
		expect(themeCss(plugin.settings.theme)).toBe(':root{--font-size-base:17px;--type-ratio:1.2;--measure:70ch}');
		// a line length between the steps (written elsewhere) is offered as it is
		plugin.settings.theme.measure = 68;
		expect(Object.keys((find([themePage(tab)], 'Line length')['control'] as { options: Record<string, string> }).options)).toContain('68ch');
		await tab.setControlValue('theme.typeScale.base', '');
		expect(plugin.settings.theme.typeScale.base).toBeNull();
	});
});

describe('custom fonts', () => {
	async function fontFile(app: MockApp, path: string): Promise<void> {
		const dir = path.slice(0, path.lastIndexOf('/'));
		if (app.vault.getFolderByPath(dir) === null) await app.vault.createFolder(dir);
		await app.vault.createBinary(path, new Uint8Array([0x77, 0x4f, 0x46, 0x32]).buffer);
	}

	test('the section: a toggle, off by default; its rows show while it is on', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const section = find([fontsPage(tab)], 'Custom fonts');
		expect(children(section).map((i) => i['name'])).toEqual(['Use custom fonts', 'Upload a font', 'Font from a web address']);
		expect(keyOf(children(section)[0]!)).toBe('theme.customFonts.enabled');
		expect(value(find([section], 'Upload a font')['visible'])).toBe(false);
		const updates = tab.updates;
		await tab.setControlValue('theme.customFonts.enabled', true);
		expect(tab.updates).toBe(updates + 1);
		expect(value(find([section], 'Upload a font')['visible'])).toBe(true);
		expect(value(find([section], 'Font from a web address')['visible'])).toBe(true);
	});

	test('Upload a font: suggests font files, Add to fonts asks a name (from the file) and adds it; the picker offers it', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		await fontFile(app, 'pages/_attachments/Lora-Regular.woff2');
		await app.note('pages/_attachments/notes.md', {});
		const row = render(find([fontsPage(tab)], 'Upload a font'));
		// nothing chosen yet: a hint, nothing added
		row.buttons[1]!.click();
		expect(Notice.shown.at(-1)).toBe('Choose a .woff2, .woff, .ttf or .otf file first.');
		row.texts[0]!.type('pages/_attachments/Lora-Regular.woff2');
		row.buttons[1]!.click();
		const ask = lastModal(NameModal);
		// the name the file suggests; a taken or bad name is refused
		ask.submit('Monospace');
		expect((ask as unknown as Modal).isOpen).toBe(true);
		ask.submit('"Lora"');
		expect((ask as unknown as Modal).isOpen).toBe(true);
		ask.submit();
		await settle();
		expect(plugin.settings.theme.customFonts).toEqual({ enabled: true, fonts: [{ name: 'Lora-Regular', source: 'file', file: 'pages/_attachments/Lora-Regular.woff2', url: '' }] });

		// the picker lists it after the built-in stacks, with a sample in it; choosing it sets the family
		const headings = render(find([fontsPage(tab)], 'Headings'));
		headings.buttons[0]!.click();
		const picker = lastModal(FontPickerModal) as unknown as FuzzySuggestModal<FontOption>;
		expect(picker.getItems().map((o) => o.label).at(-1)).toBe('Lora-Regular');
		const el = new El('div');
		picker.renderSuggestion!({ item: picker.getItems().at(-1)!, match: null }, el);
		expect(el.allText()).toContain('Custom font: pages/_attachments/Lora-Regular.woff2');
		expect(el.find((e) => e.cls === 'osbase-cms-font-sample')!.css['--osbase-cms-sample-font']).toBe('"Lora-Regular", sans-serif');
		picker.choose('Lora-Regular');
		await settle();
		expect(plugin.settings.theme.fonts.headings).toBe('custom:Lora-Regular');
		expect(headings.buttons[0]!.text).toBe('Lora-Regular');
		// the status pages have no Storage key for the file: the token only
		expect(themeCss(plugin.settings.theme)).toBe(':root{--font-display:"Lora-Regular", sans-serif}');
	});

	test('Import copies a font file from this device into the pages\' attachments folder; anything else is refused', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		const row = render(find([fontsPage(tab)], 'Upload a font'));
		// a text button, not an icon only
		expect(row.buttons.map((b) => b.text)).toEqual(['Import…', 'Add to fonts']);
		expect(row.extraButtons).toEqual([]);
		const pick = (name: string) => {
			row.buttons[0]!.click();
			const input = row.settingEl.children.at(-1)! as El & { files: unknown[] };
			expect(input.tag).toBe('input');
			expect(input.attrs['accept']).toBe('.woff2,.woff,.ttf,.otf');
			input.files = [{ name, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }];
			input.dispatch('change');
			return input;
		};
		const input = pick('Lora.woff2');
		await settle();
		expect(input.removed).toBe(true);
		expect(app.vault.getFileByPath('pages/_attachments/Lora.woff2')).not.toBeNull();
		expect(row.texts[0]!.getValue()).toBe('pages/_attachments/Lora.woff2');
		expect(Notice.shown.at(-1)).toBe('Copied Lora.woff2 to pages/_attachments/Lora.woff2.');
		// the same name again gets a free one
		pick('Lora.woff2');
		await settle();
		expect(app.vault.getFileByPath('pages/_attachments/Lora 1.woff2')).not.toBeNull();
		pick('notes.txt');
		await settle();
		expect(Notice.shown.at(-1)).toBe('notes.txt is no font file. Choose a .woff2, .woff, .ttf or .otf file.');
		// no file chosen: nothing happens
		row.buttons[0]!.click();
		const empty = row.settingEl.children.at(-1)! as El & { files: unknown[] };
		empty.files = [];
		empty.dispatch('change');
		await settle();
		expect(empty.removed).toBe(true);
		// the dialog cancelled: the input goes too; and a new Import removes one left open
		row.buttons[0]!.click();
		const cancelled = row.settingEl.children.at(-1)!;
		cancelled.dispatch('cancel');
		expect(cancelled.removed).toBe(true);
		row.buttons[0]!.click();
		const left = row.settingEl.children.at(-1)!;
		row.buttons[0]!.click();
		expect(left.removed).toBe(true);
		expect(row.settingEl.children.at(-1)!.removed).toBe(false);
	});

	test('Import on mobile: the file input has no accept list (a mobile picker may grey out font files); the extension is still checked', async ({ app, plugin }) => {
		Platform.isMobile = true;
		const tab = tabOf(plugin);
		const row = render(find([fontsPage(tab)], 'Upload a font'));
		row.buttons[0]!.click();
		const input = row.settingEl.children.at(-1)! as El & { files: unknown[] };
		expect(input.tag).toBe('input');
		expect(input.attrs['accept']).toBeUndefined();
		input.files = [{ name: 'photo.jpg', arrayBuffer: async () => new Uint8Array([1]).buffer }];
		input.dispatch('change');
		await settle();
		expect(input.removed).toBe(true);
		expect(Notice.shown.at(-1)).toBe('photo.jpg is no font file. Choose a .woff2, .woff, .ttf or .otf file.');
		expect(app.vault.getFileByPath('pages/_attachments/photo.jpg')).toBeNull();
	});

	test('Font from a web address: only an https font file; Add to fonts names and adds it; Delete removes it and its uses', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const row = render(find([fontsPage(tab)], 'Font from a web address'));
		for (const bad of ['http://x.example/a.woff2', 'https://x.example/a.css', 'https://x.example/a b.woff2']) {
			row.texts[0]!.type(bad);
			row.buttons[0]!.click();
			expect(Notice.shown.at(-1)).toContain('Enter the https address');
		}
		row.texts[0]!.type('https://fonts.example.com/dm-sans.woff2');
		row.buttons[0]!.click();
		lastModal(NameModal).submit('DM Sans');
		await settle();
		const theme = plugin.settings.theme;
		expect(theme.customFonts.fonts).toEqual([{ name: 'DM Sans', source: 'url', file: '', url: 'https://fonts.example.com/dm-sans.woff2' }]);
		await tab.setControlValue('theme.fonts.text', 'custom:DM Sans');
		expect(themeCss(theme)).toBe('@font-face{font-family:"DM Sans";src:url("https://fonts.example.com/dm-sans.woff2") format("woff2");font-display:swap}\n:root{--font-body:"DM Sans", sans-serif}');
		expect(value(fontsPage(tab)['displayValue'])).toBe('Text: DM Sans');
		// listed with a delete button; deleting puts Text back to Default
		const listed = find([fontsPage(tab)], 'DM Sans');
		expect(String(listed['desc'])).toBe('Web address: https://fonts.example.com/dm-sans.woff2');
		render(listed).extraButtons[0]!.click();
		await settle();
		expect(theme.customFonts.fonts).toEqual([]);
		expect(theme.fonts.text).toBe('default');
		// custom fonts off: a custom font still chosen shows as such and writes nothing
		theme.customFonts = { enabled: false, fonts: [{ name: 'Lora', source: 'url', file: '', url: 'https://x.example/l.woff2' }] };
		theme.fonts.headings = 'custom:Lora';
		expect(value(fontsPage(tab)['displayValue'])).toBe('Headings: Lora (custom fonts off)');
		expect(themeCss(theme)).toBe('');
	});
});

describe('presets from Obsidian themes', () => {
	const MINIMALISH = `
/* a theme in the manner of Minimal */
body { --accent-h: 201; --accent-s: 17%; --accent-l: 50%; --font-text-theme: "Lora", serif; --font-monospace-theme: ui-monospace, monospace; }
.theme-light { --bg1: #ffffff; --background-primary: var(--bg1); --text-normal: #222222; --interactive-accent: hsl(var(--accent-h), var(--accent-s), var(--accent-l)); }
.theme-dark { --bg1: #262626; --background-primary: var(--bg1); --text-normal: #dadada; --interactive-accent: hsl(var(--accent-h), var(--accent-s), 60%); }
`;

	test('each installed theme is a preset "Theme: <name>"; choosing one fills the colours and fonts, the preset is Default', async ({ app, plugin }) => {
		app.vault.adapter.folders.add('.obsidian/themes');
		app.vault.adapter.folders.add('.obsidian/themes/Minimalish');
		app.vault.adapter.folders.add('.obsidian/themes/Broken');
		app.vault.adapter.files.set('.obsidian/themes/Minimalish/theme.css', MINIMALISH);
		app.vault.adapter.files.set('.obsidian/themes/Plain/theme.css', ':root{--text-normal:#111}');
		app.vault.adapter.folders.add('.obsidian/themes/Plain');
		app.vault.adapter.files.set('.obsidian/appearance.json', JSON.stringify({ cssTheme: 'Plain' }));
		const tab = tabOf(plugin);
		plugin.settings.theme.customFonts = { enabled: true, fonts: [{ name: 'Lora', source: 'url', file: '', url: 'https://x.example/l.woff2' }] };
		plugin.settings.theme.preset = 'forest';
		expect(tab.themeNames()).toEqual({ names: [], inUse: '' });
		await settle();
		const preset = find([themePage(tab)], 'Preset')['control'] as { options: Record<string, string> };
		expect(preset.options['obsidian:Minimalish']).toBe('Theme: Minimalish');
		expect(preset.options['obsidian:Plain']).toBe('Theme: Plain (in use)');
		expect(Object.values(preset.options)).not.toContain('Theme: Broken');
		await tab.setControlValue('theme.preset', 'obsidian:Minimalish');
		const theme = plugin.settings.theme;
		expect(theme.preset).toBe('default');
		expect(theme.colors).toMatchObject({
			background: 'light-dark(#ffffff, #262626)',
			foreground: 'light-dark(#222222, #dadada)',
			accent: 'light-dark(hsl(201, 17%, 50%), hsl(201, 17%, 60%))',
			primary: 'light-dark(hsl(201, 17%, 50%), hsl(201, 17%, 60%))',
			muted: '',
		});
		expect(theme.fonts).toEqual({ headings: 'custom:Lora', text: 'custom:Lora', code: 'mono', ui: 'default' });
		// an unknown preset key changes nothing
		expect(tab.applyThemePreset('obsidian:Gone')).toBe(false);
	});

	test("Obsidian's current look reads the live values of both modes", async ({ plugin }) => {
		const tab = tabOf(plugin);
		const body = new El('body') as El & { hasClass: (c: string) => boolean };
		body.addClass('theme-dark');
		const values: Record<string, Record<string, string>> = {
			light: { '--background-primary': '#fafafa', '--text-normal': '#111111', '--font-interface-theme': 'system-ui' },
			dark: { '--background-primary': '#1e1e1e', '--text-normal': '#eeeeee' },
		};
		const doc = { body, defaultView: { getComputedStyle: (el: El) => ({ getPropertyValue: (n: string) => (el === body ? values['dark']! : values['light']!)[n] ?? '' }) } };
		tab.containerEl.ownerDocument = doc as unknown as El['ownerDocument'];
		await tab.setControlValue('theme.preset', 'obsidian-current');
		expect(plugin.settings.theme.colors.background).toBe('light-dark(#fafafa, #1e1e1e)');
		expect(plugin.settings.theme.colors.foreground).toBe('light-dark(#111111, #eeeeee)');
		expect(plugin.settings.theme.fonts.ui).toBe('system-sans');
		// the probes are gone again
		expect(body.children.every((c) => c.removed)).toBe(true);
	});

	test("Obsidian's current look: the other mode from the theme in use's theme.css; a value only inherited is no value", async ({ app, plugin }) => {
		// the theme sets the dark background on body.theme-dark only: a .theme-dark probe in a light body never gets it
		app.vault.adapter.folders.add('.obsidian/themes');
		app.vault.adapter.folders.add('.obsidian/themes/Dusk');
		app.vault.adapter.files.set('.obsidian/themes/Dusk/theme.css', 'body.theme-dark { --background-primary: #101820; --text-normal: var(--fg-dark) } .theme-dark { --fg-dark: #f0f0f0 }');
		app.vault.adapter.files.set('.obsidian/appearance.json', JSON.stringify({ cssTheme: 'Dusk' }));
		const tab = tabOf(plugin);
		tab.themeNames();
		await settle();
		const body = new El('body') as El & { hasClass: (c: string) => boolean };
		body.addClass('theme-light');
		// live: the light body; the probe inherits all of it, as it would in the app
		const light: Record<string, string> = { '--background-primary': '#ffffff', '--text-normal': '#222222', '--text-accent': '#8c3b19' };
		const doc = { body, defaultView: { getComputedStyle: () => ({ getPropertyValue: (n: string) => light[n] ?? '' }) } };
		tab.containerEl.ownerDocument = doc as unknown as El['ownerDocument'];
		await tab.setControlValue('theme.preset', 'obsidian-current');
		expect(plugin.settings.theme.colors.background).toBe('light-dark(#ffffff, #101820)');
		expect(plugin.settings.theme.colors.foreground).toBe('light-dark(#222222, #f0f0f0)');
		// the accent: the same in the probe only because it inherits it, so not known for dark: unset
		expect(plugin.settings.theme.colors.accent).toBe('');
		expect(plugin.settings.theme.colors.link).toBe('');
		expect(body.children.every((c) => c.removed)).toBe(true);
	});
});

describe('Enable JavaScript', () => {
	test('listed as coming in a later version: a row, not a page, its toggle off and disabled; it never turns on', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const features = find(tab.getSettingDefinitions(), 'Other features');
		const row = find([features], 'Enable JavaScript');
		expect(row['type']).toBeUndefined();
		expect(row['items']).toBeUndefined();
		expect(String(row['desc'])).toMatch(/^Coming in a later version\. .* It will need the plugin JS Engine\.$/);
		const s = render(row);
		expect([s.toggles[0]!.value, s.toggles[0]!.disabled]).toEqual([false, true]);
		expect(s.settingEl.hasClass('osbase-cms-locked')).toBe(true);
		expect(value(features['displayValue'])).toBe('6 of 7 on');
		await tab.setControlValue('features.javascript', true);
		expect(plugin.settings.features.javascript).toBe(false);
	});
});

describe('font names', () => {
	test('a name from the file or address; a name must be new, of allowed characters, and no built-in name', async () => {
		const { fontNameProblem, suggestedFontName } = await import('../../src/ui/settings/fonts');
		expect(suggestedFontName('pages/_attachments/Lora-Regular.woff2')).toBe('Lora-Regular');
		expect(suggestedFontName('https://x.example/fonts/DM+Sans(1).woff2?v=2')).toBe('DM Sans 1');
		expect(suggestedFontName('_x.ttf')).toBe('x');
		expect(fontNameProblem('', [])).toBe('Enter a name.');
		expect(fontNameProblem('Lora', ['lora'])).toBe('A font of this name exists.');
		expect(fontNameProblem('slab serif', [])).toBe('A font of this name exists.');
		expect(fontNameProblem('mono', [])).toBe('A font of this name exists.');
		expect(fontNameProblem('Lo"ra', [])).toContain('Use letters');
		expect(fontNameProblem(' Lora ', [])).toBeNull();
	});
});

describe('the themes adapter', () => {
	test('no themes folder, an unreadable theme, a missing or broken appearance.json', async ({ app }) => {
		const { currentThemeName, installedThemes, loadCustomFont } = await import('../../src/adapters/themes');
		expect(await installedThemes(app as never)).toEqual([]);
		expect(await currentThemeName(app as never)).toBe('');
		app.vault.adapter.folders.add('.obsidian/themes');
		app.vault.adapter.folders.add('.obsidian/themes/Bad');
		app.vault.adapter.files.set('.obsidian/themes/Bad/theme.css', 'x');
		const read = app.vault.adapter.read.bind(app.vault.adapter);
		app.vault.adapter.read = async (p: string) => (p.includes('Bad') ? Promise.reject(new Error('EACCES')) : read(p));
		expect(await installedThemes(app as never)).toEqual([]);
		// a theme over 2 MB is not read (the settings would wait on it): a warning, no preset
		app.vault.adapter.folders.add('.obsidian/themes/Huge');
		app.vault.adapter.files.set('.obsidian/themes/Huge/theme.css', `body{--text-normal:#111}${' '.repeat(2 * 1024 * 1024)}`);
		const reads: string[] = [];
		const read2 = app.vault.adapter.read.bind(app.vault.adapter);
		app.vault.adapter.read = async (p: string) => (reads.push(p), read2(p));
		expect(await installedThemes(app as never)).toEqual([]);
		expect(reads).not.toContain('.obsidian/themes/Huge/theme.css');
		// and should the size be unknown, the text's length decides
		const stat = app.vault.adapter.stat.bind(app.vault.adapter);
		app.vault.adapter.stat = async (p: string) => (p.includes('Huge') ? null : stat(p));
		expect(await installedThemes(app as never)).toEqual([]);
		app.vault.adapter.stat = stat;
		app.vault.adapter.files.delete('.obsidian/themes/Huge/theme.css');
		app.vault.adapter.files.set('.obsidian/appearance.json', '{');
		expect(await currentThemeName(app as never)).toBe('');
		app.vault.adapter.files.set('.obsidian/appearance.json', '{"cssTheme": 3}');
		expect(await currentThemeName(app as never)).toBe('');

		// a custom font loads once per window for its sample: a vault file by its resource path, an address as it is
		const added: Array<{ family: string; src: string }> = [];
		class FakeFace {
			constructor(public family: string, public src: string) {}
			load = (): Promise<unknown> => (this.family === 'Fails' ? Promise.reject(new Error('404')) : Promise.resolve(this));
		}
		const g = globalThis as unknown as { FontFace?: unknown };
		const before = g.FontFace;
		g.FontFace = FakeFace;
		try {
			const doc = { fonts: { add: (f: FakeFace) => added.push({ family: f.family, src: f.src }) } } as unknown as Document;
			await app.vault.createFolder('pages');
			await app.vault.createBinary('pages/Lora.woff2', new Uint8Array([1]).buffer);
			const lora = { name: 'Lora', source: 'file' as const, file: 'pages/Lora.woff2', url: '' };
			loadCustomFont(app as never, doc, lora);
			loadCustomFont(app as never, doc, lora);
			loadCustomFont(app as never, doc, { name: 'Gone', source: 'file', file: 'pages/Gone.woff2', url: '' });
			loadCustomFont(app as never, doc, { name: 'Fails', source: 'url', file: '', url: 'https://x.example/f.woff2' });
			await settle();
			expect(added).toEqual([
				{ family: 'Lora', src: 'url("app://local/pages/Lora.woff2")' },
				{ family: 'Fails', src: 'url("https://x.example/f.woff2")' },
			]);
		} finally {
			g.FontFace = before;
		}
	});

	test('Import: a vault that refuses the file is an error that says what to do', async ({ app, plugin }) => {
		const tab = tabOf(plugin);
		app.vault.refuse.add('pages/_attachments/Lora.woff2');
		const row = render(find([fontsPage(tab)], 'Upload a font'));
		row.buttons[0]!.click();
		const input = row.settingEl.children.at(-1)! as El & { files: unknown[] };
		input.files = [{ name: 'Lora.woff2', arrayBuffer: async () => new Uint8Array([1]).buffer }];
		input.dispatch('change');
		await settle();
		expect(Notice.shown.at(-1)).toBe('Could not copy Lora.woff2 into the vault. Check that the attachments folder is writable, then try again.');
	});
});
