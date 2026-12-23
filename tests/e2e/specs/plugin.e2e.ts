/**
 * The plugin in real Obsidian: first run, commands through their modals, an error alert, the settings
 * tab, the Log tab, and logging (debug mode, the log file, retention). The functions passed to executeObsidian run
 * in Obsidian, so they get everything they need as arguments.
 */
import { browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';

const LOGS = '.obsidian/plugins/osbase-cms/logs';

/** The text of every notice on screen. */
async function notices(): Promise<string[]> {
	return browser.executeObsidian(() => Array.from(document.querySelectorAll('.notice')).map((n) => n.textContent ?? ''));
}

/** The records of the log files, after writing what is buffered. */
async function logRecords(): Promise<Array<{ level: string; category: string; message: string; session: string; seq: number }>> {
	return browser.executeObsidian(async ({ app, plugins }, dir) => {
		await plugins.osbaseCms.logs.file.flush();
		if (!(await app.vault.adapter.exists(dir))) return [];
		const lines: string[] = [];
		for (const f of (await app.vault.adapter.list(dir)).files) lines.push(...(await app.vault.adapter.read(f)).split('\n').filter((l) => l !== ''));
		return lines.map((l) => JSON.parse(l) as { level: string; category: string; message: string; session: string; seq: number });
	}, LOGS);
}

/** Opens the plugin's settings window and runs `body` there; closes it again. */
async function inSettings(body: () => Promise<void>): Promise<void> {
	await browser.executeObsidian(({ app }) => {
		const setting = (app as unknown as { setting: { open: () => void; openTabById: (id: string) => void; activeTab?: { update?: () => void } } }).setting;
		setting.open();
		setting.openTabById('osbase-cms');
		// draws the settings as they are now (a test may have changed them in code)
		setting.activeTab?.update?.();
	});
	// since Obsidian 1.13 the settings open in a window of their own
	const main = await browser.getWindowHandle();
	const settingsWindow = await browser.waitUntil(async () => (await browser.getWindowHandles()).find((h) => h !== main) ?? false);
	await browser.switchToWindow(settingsWindow);
	try {
		await browser.$('.vertical-tab-content').waitForExist();
		await body();
	} finally {
		await browser.closeWindow();
		await browser.switchToWindow(main);
	}
}

// before any reset: the vault as the plugin left it when it loaded for the first time
describe('osBase CMS, first start', function () {
	it('first run: settings saved, folders and default pages created', async function () {
		// the first run creates them one after another once the layout is ready: wait for the last step,
		// the header menu listing About us (before its Sign in item) after the footer menu listed all three of its pages
		await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.menus.find((m) => m.key === 'header')?.items.length === 2));
		const folders = ['pages', 'pages/_attachments', 'content/posts', 'content/posts/_attachments', 'collections/authors', 'collections/authors/_attachments', 'collections/media', 'collections/media/_attachments'];
		const state = await browser.executeObsidian(({ app, plugins }, want) => ({
			folders: want.filter((f) => app.vault.getFolderByPath(f) !== null),
			pages: ['pages/home.md', 'pages/footer/Contact.md', 'pages/footer/Imprint.md', 'pages/footer/Privacy policy.md', 'pages/About us.md'].filter((f) => app.vault.getFileByPath(f) !== null),
			menus: plugins.osbaseCms.settings.menus.map((m) => `${m.key}: ${m.items.map((i) => i.target).join(', ')}`),
			debug: plugins.osbaseCms.settings.logging.debug,
			foreign: plugins.osbaseCms.logs.foreign,
		}), folders);
		expect(state).toEqual({
			folders,
			pages: ['pages/home.md', 'pages/footer/Contact.md', 'pages/footer/Imprint.md', 'pages/footer/Privacy policy.md', 'pages/About us.md'],
			menus: ['header: pages/About us.md, @sign-in', 'footer: pages/footer/Contact.md, pages/footer/Imprint.md, pages/footer/Privacy policy.md, @sign-in'],
			debug: false,
			foreign: false,
		});
	});
});

describe('osBase CMS', function () {
	// a fresh copy of the vault (the settings stay); the CMS folders come back with Autosetup
	beforeEach(async function () {
		await obsidianPage.resetVault();
		await browser.executeObsidian(() => document.querySelectorAll('.notice').forEach((n) => n.remove()));
		await browser.executeObsidianCommand('osbase-cms:autosetup');
		// the command reports when it is done: wait for its notice, so it can't show up in a later test
		await browser
			.waitUntil(async () => (await browser.executeObsidian(() => document.querySelectorAll('.notice').length)) > 0, { timeout: 3000 })
			.catch(() => undefined);
		await browser.executeObsidian(() => document.querySelectorAll('.notice').forEach((n) => n.remove()));
	});

	it('New note in…: choose a place, type a title, get the note with its properties', async function () {
		await browser.executeObsidianCommand('osbase-cms:new-note');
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
		await browser.executeObsidianCommand('osbase-cms:create-content-base');
		const name = browser.$('.modal input[type=text]');
		await name.waitForExist();
		await name.setValue('recipes');
		await browser.keys('Enter');
		await browser.waitUntil(async () => (await notices()).some((n) => n.includes('content/recipes')));
		expect((await notices()).filter((n) => n.includes('content/recipes'))).toEqual(['Could not create the folder content/recipes. A file of that name may be in the way.']);
		const errors = (await logRecords()).filter((r) => r.level === 'error');
		expect(errors.map((r) => r.category)).toContain('osbase-cms.structure');
		// the Log tab lists it too, without a second popup
		await browser.executeObsidianCommand('osbase-cms:open-log');
		const tab = browser.$('.osbase-cms-log-list');
		await tab.waitForExist();
		await expect(tab).toHaveText(expect.stringContaining('Create content base failed'));
		expect((await notices()).filter((n) => n.includes('content/recipes'))).toHaveLength(1);
	});

	it('records stream into the Log tab instead of popping up; the status bar counts new warnings', async function () {
		await browser.executeObsidian(({ app }) => app.workspace.detachLeavesOfType('osbase-cms-log'));
		// a warning on the side: describing an image whose size can't be read still makes the media note
		await browser.executeObsidian(async ({ app }) => {
			const file = await app.vault.create('pages/_attachments/broken.png', 'not an image');
			await app.workspace.getLeaf(true).openFile(file);
		});
		await browser.executeObsidianCommand('osbase-cms:new-media-note');
		await browser.waitUntil(() => browser.executeObsidian(({ app }) => app.vault.getFileByPath('collections/media/broken.md') !== null));
		const counter = browser.$('.osbase-cms-log-counter');
		await browser.waitUntil(async () => (await counter.getText()).startsWith('CMS: '));
		expect((await notices()).filter((n) => n.includes('Could not read the size'))).toEqual([]);
		await counter.click();
		const tab = browser.$('.osbase-cms-log-list');
		await tab.waitForExist();
		await expect(tab).toHaveText(expect.stringContaining('Could not read the size of pages/_attachments/broken.png'));
		await browser.waitUntil(async () => !(await counter.isDisplayed()));
		const leaves = await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('osbase-cms-log').length);
		expect(leaves).toBe(1);
	});

	it('the settings tab shows its pages, Logging among them', async function () {
		await inSettings(async () => {
			const content = browser.$('.vertical-tab-content');
			for (const name of ['Sync plugin', 'Website', 'Pages', 'Content bases', 'Collections', 'Other features', 'Publishing', 'Logging']) await expect(content).toHaveText(expect.stringContaining(name));
			await browser.$('.setting-item-name=Logging').click();
			await expect(browser.$('.vertical-tab-content')).toHaveText(expect.stringContaining('Open log'));
		});
	});

	it('without SupaBase Jump the CMS works and the Sync plugin page shows the way to a database', async function () {
		const created = await browser.executeObsidian(async ({ app }) => {
			const cmds = (app as unknown as { commands: { executeCommandById: (id: string) => boolean } }).commands;
			return cmds.executeCommandById('osbase-cms:check-all');
		});
		expect(created).toBe(true);
		await inSettings(async () => {
			await browser.$('.setting-item-name=Sync plugin').click();
			const content = browser.$('.vertical-tab-content');
			await expect(content).toHaveText(expect.stringContaining('You can use the CMS in this vault right away'));
			for (const name of ['SupaBase Jump', 'Database', 'Show setup SQL']) await expect(content).toHaveText(expect.stringContaining(name));
		});
	});

	it('a new attachment of a page goes to the pages\' attachments folder; of another note, where Obsidian puts it', async function () {
		const paths = await browser.executeObsidian(async ({ app }) => {
			const v = app.vault as unknown as { getAvailablePathForAttachments: (name: string, ext: string, file: unknown) => Promise<string> };
			return [await v.getAvailablePathForAttachments('Pasted image', 'png', app.vault.getFileByPath('pages/home.md')), await v.getAvailablePathForAttachments('Pasted image', 'png', app.vault.getFileByPath('Welcome.md'))];
		});
		expect(paths).toEqual(['pages/_attachments/Pasted image.png', 'Pasted image.png']);
	});

	it('Autodiscover fills a menu item from its folder and asks before it removes an entry', async function () {
		await browser.executeObsidian(async ({ app, plugins }) => {
			await app.vault.createFolder('pages/Guide');
			await app.vault.create('pages/Guide/Guide.md', '---\ntitle: Guide\n---\n');
			await app.vault.create('pages/Guide/Install.md', '---\ntitle: Install\norder: 1\n---\n');
			await app.vault.create('pages/Guide/Use.md', '---\ntitle: Use\norder: 2\n---\n');
			plugins.osbaseCms.settings.menus[0]!.items = [{ label: 'Guide', target: 'pages/Guide/Guide.md', lang: '', items: [{ label: '', target: 'pages/Guide/Gone.md' }] }];
			await plugins.osbaseCms.saveSettings();
		});
		await inSettings(async () => {
			await browser.$('.setting-item-name=Pages').click();
			await browser.$('.setting-item-name=header').click();
			await browser.$('.setting-item-name=Guide').waitForExist();
			await browser.$('.setting-item-name=Guide').click();
			await browser.$('button.osbase-cms-discover').click();
			// the question opens over the settings
			const modal = browser.$('.modal-container .modal');
			await modal.waitForExist();
			await expect(modal).toHaveText(expect.stringContaining('No longer in the folder: pages/Guide/Gone.md'));
			await browser.$('.modal-container input[type=checkbox]').click();
			await browser.$('.modal-container button.mod-cta').click();
			await browser.waitUntil(async () => !(await browser.$('.modal-container .modal').isExisting()), { timeout: 5000 });
		});
		await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.menus[0]!.items[0]!.items.length === 2), { timeout: 5000 });
		const subs = await browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.menus[0]!.items[0]!.items.map((i) => i.target));
		expect(subs).toEqual(['pages/Guide/Install.md', 'pages/Guide/Use.md']);
	});

	it('Sign in: the header menu lists it as Sign in, with Hide and no target; Hide saves', async function () {
		await browser.executeObsidian(async ({ plugins }) => {
			plugins.osbaseCms.settings.menus[0]!.items = [{ label: 'Blog', target: 'posts', lang: '', items: [] }, { label: '', target: '@sign-in', lang: '', items: [], hidden: false }];
			await plugins.osbaseCms.saveSettings();
		});
		await inSettings(async () => {
			await browser.$('.setting-item-name=Pages').click();
			await browser.$('.setting-item-name=header').click();
			await browser.$('.setting-item-name=Sign in').waitForExist();
			await browser.$('.setting-item-name=Sign in').click();
			await browser.$('.setting-item-name=Hide').waitForExist();
			expect(await browser.$('.setting-item-name=Target').isExisting()).toBe(false);
			await browser.$('.setting-item-name=Hide').parentElement().parentElement().$('.checkbox-container').click();
		});
		await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.menus[0]!.items[1]!.hidden === true), { timeout: 5000 });
	});

	it('Other features: Multipage content needs Folder notes; while off its commands are not offered', async function () {
		const offered = await browser.executeObsidian(({ app }) => {
			const cmd = (app as unknown as { commands: { findCommand: (id: string) => { checkCallback?: (c: boolean) => boolean } | undefined } }).commands.findCommand('osbase-cms:new-multipage-post');
			return cmd?.checkCallback?.(true) ?? true;
		});
		expect(offered).toBe(false);
		await browser.executeObsidian(({ app }) => {
			const setting = (app as unknown as { setting: { open: () => void; openTabById: (id: string) => void } }).setting;
			setting.open();
			setting.openTabById('osbase-cms');
		});
		const main = await browser.getWindowHandle();
		const settingsWindow = await browser.waitUntil(async () => (await browser.getWindowHandles()).find((h) => h !== main) ?? false);
		await browser.switchToWindow(settingsWindow);
		const message = 'Multipage content needs the plugin Folder notes. Install and turn it on in Community plugins, then try again.';
		const notices = async (): Promise<string[]> => browser.execute(() => Array.from(document.querySelectorAll('.notice'), (n) => n.textContent ?? ''));
		try {
			await browser.$('.vertical-tab-content').waitForExist();
			await browser.$('.setting-item-name=Other features').click();
			await expect(browser.$('.vertical-tab-content')).toHaveText(expect.stringContaining('Properties'));
			// Enable JavaScript: listed as coming, a row that opens nothing
			await expect(browser.$('.vertical-tab-content')).toHaveText(expect.stringContaining('Coming in a later version'));
			await browser.$('.setting-item-name=Enable JavaScript').click();
			await expect(browser.$('.setting-item-name=Multipage content')).toBeDisplayed();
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
		const on = await browser.executeObsidian(({ app }) => (app as unknown as { plugins: { plugins: Record<string, { settings: { features: { multipage: boolean } } }> } }).plugins.plugins['osbase-cms']!.settings.features.multipage);
		expect(on).toBe(false);
	});

	it('debug off writes warnings and errors only; debug on writes what its levels say', async function () {
		await browser.executeObsidian(async ({ plugins }) => {
			plugins.osbaseCms.settings.logging.debug = false;
			await plugins.osbaseCms.saveSettings();
		});
		await browser.executeObsidianCommand('osbase-cms:autosetup');
		expect((await logRecords()).filter((r) => r.level === 'info' || r.level === 'debug')).toEqual([]);
		await browser.executeObsidian(async ({ plugins }) => {
			plugins.osbaseCms.settings.logging.debug = true;
			plugins.osbaseCms.settings.logging.levels.file = 'debug';
			await plugins.osbaseCms.saveSettings();
		});
		await browser.executeObsidianCommand('osbase-cms:autosetup');
		const records = await logRecords();
		expect(records.some((r) => r.level === 'info' && r.category === 'osbase-cms.structure')).toBe(true);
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
			await plugins.disablePlugin('osbase-cms');
			await plugins.enablePlugin('osbase-cms');
			await new Promise((r) => setTimeout(r, 500));
			return (await app.vault.adapter.list(dir)).files;
		}, LOGS);
		expect(left.filter((f) => f.includes('2020-01-01'))).toEqual([]);
	});

	it('Show debug report shows a report without secrets in a box, selected', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-debug-report');
		await browser.$('.modal-container textarea.osbase-cms-copy-text').waitForExist();
		const [text, selected] = await browser.execute(() => {
			const t = document.querySelector<HTMLTextAreaElement>('.modal-container textarea.osbase-cms-copy-text')!;
			return [t.value, t.selectionEnd - t.selectionStart === t.value.length] as const;
		});
		expect(text).toContain('# osBase CMS debug report');
		expect(selected).toBe(true);
		await browser.keys('Escape');
	});
	it('Publishing: Theme with colours, fonts and CSS from a vault file; Use custom app with its status badge; Previews off hides the globe', async function () {
		// screenshots for the docs and reviews when OSBASE_E2E_SCREENSHOTS names a folder
		const dir = process.env['OSBASE_E2E_SCREENSHOTS'];
		const shot = async (name: string) => {
			if (dir === undefined || dir === '') return;
			// after the page's slide-in
			await browser.pause(400);
			await browser.saveScreenshot(`${dir}/${name}.png`);
		};
		const css = 'h1 { letter-spacing: -0.02em; }';
		await browser.executeObsidian(async ({ app }, text) => {
			if (app.vault.getFileByPath('theme.css') === null) await app.vault.create('theme.css', text);
		}, css);
		// the page title's back arrow (WebDriver finds it not interactable, so it is clicked in the page).
		// Obsidian 1.16 takes the page away a moment after the click: wait until the clicked arrow itself
		// is detached or hidden (a changed set of rows can be both pages mid-slide), then for a row of the
		// page it leads to, so a second back does not click the old page's arrow again
		const back = async (to: string) => {
			const clicked = await browser.execute(() => {
				const shown = Array.from(document.querySelectorAll<HTMLElement>('.setting-page-back-button, .modal-setting-back-button')).filter((b) => b.getClientRects().length > 0);
				const button = shown[shown.length - 1];
				button?.setAttribute('data-osbase-e2e-back', '');
				button?.click();
				return shown.length;
			});
			if (clicked === 0) throw new Error('no back button on screen');
			await browser.waitUntil(
				() =>
					browser.execute(() => {
						const button = document.querySelector<HTMLElement>('[data-osbase-e2e-back]');
						if (button === null) return true;
						if (button.getClientRects().length > 0) return false;
						button.removeAttribute('data-osbase-e2e-back');
						return true;
					}),
				{ timeout: 5000, timeoutMsg: 'the clicked back button stayed on screen' },
			);
			await browser.$(`.setting-item-name=${to}`).waitForDisplayed();
		};
		// a redraw replaces the rows; a click on a replaced row is tried again
		const clickIn = (name: string, selector: string) =>
			browser.waitUntil(async () => {
				try {
					await row(name).$(selector).click();
					return true;
				} catch (e) {
					if (String(e).includes('stale')) return false;
					throw e;
				}
			});
		const row = (name: string) => browser.$(`//div[contains(@class,"setting-item-name") and text()="${name}"]/ancestor::div[contains(concat(" ",@class," ")," setting-item ")][1]`);
		await inSettings(async () => {
			// looked up afresh each time: a redraw replaces the page's elements
			const content = () => browser.$('.vertical-tab-content');
			await browser.$('.setting-item-name=Publishing').click();
			await expect(content()).toHaveText(expect.stringContaining('Live update'));
			await browser.$('.setting-item-name=Live update').scrollIntoView();
			await shot('publishing');
			await browser.$('.setting-item-name=Theme').click();
			await expect(content()).toHaveText(expect.stringContaining('Corner radius'));
			await shot('theme');
			await browser.$('.setting-item-name=Colours').click();
			await shot('colours');
			await browser.$('.setting-item-name=Accent').click();
			await browser.$('.vertical-tab-content select').selectByAttribute('value', 'custom');
			await browser.$('.vertical-tab-content input[type=color]').waitForExist();
			await browser.$('.vertical-tab-content input[type=text]').setValue('#0b5f8a');
			await shot('colour-custom');
			await back('Accent');
			await back('Fonts');
			await browser.$('.setting-item-name=Fonts').click();
			// each font row's button opens the searchable picker, each font with a sample line in itself
			await row('Headings').$('.osbase-cms-font-button').waitForClickable();
			await browser.waitUntil(async () => {
				await row('Headings').$('.osbase-cms-font-button').click();
				return browser.$('.prompt-input').waitForDisplayed({ timeout: 2000 }).catch(() => false);
			});
			await browser.keys([...'slab']);
			await browser.$('.suggestion-item.is-selected .osbase-cms-font-option-name').waitForExist();
			await shot('font-picker');
			await browser.keys('Enter');
			await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.theme.fonts.headings === 'slab'));
			// the first sample (Headings) is set in the slab stack
			const family = await browser.execute(() => getComputedStyle(document.querySelector('.osbase-cms-font-sample')!).fontFamily);
			expect(family).toContain('Rockwell');
			await expect(row('Headings').$('.osbase-cms-font-button')).toHaveText('Slab serif');
			await shot('fonts');
			// Custom fonts: off by default; on shows Upload a font and Font from a web address
			expect(await browser.$('.setting-item-name=Upload a font').isDisplayed()).toBe(false);
			await clickIn('Use custom fonts', '.checkbox-container');
			await browser.$('.setting-item-name=Upload a font').waitForDisplayed();
			await browser.$('.setting-item-name=Font from a web address').scrollIntoView();
			await shot('custom-fonts');
			await clickIn('Use custom fonts', '.checkbox-container');
			await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => !plugins.osbaseCms.settings.theme.customFonts.enabled));
			await back('Line length');
			await browser.$('.setting-item-name=Line length').scrollIntoView();
			await shot('theme-text');
			await browser.$('.setting-item-name=From a file in the vault').waitForDisplayed();
			await clickIn('From a file in the vault', '.checkbox-container');
			await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.theme.customCssSource === 'file'));
			// the file control is Obsidian's file picker: a button that opens a search of the vault's files
			await browser.$('.setting-item-name=CSS file').waitForDisplayed();
			await browser.$('.setting-item-name=CSS file').scrollIntoView();
			await clickIn('CSS file', '.combobox-button');
			await browser.keys([...'theme.css']);
			await browser.pause(300);
			await shot('custom-css-file-picker');
			await browser.keys('Enter');
			await expect(row('CSS file')).toHaveText(expect.stringContaining('theme'));
			await browser.$('.setting-item-name=CSS file').scrollIntoView();
			await shot('custom-css-file');
		});
		// the copy waits for the debounce, whose timer the hidden main window may hold back for seconds
		await browser.waitUntil(() => browser.executeObsidian(({ plugins }, text) => plugins.osbaseCms.settings.theme.customCssFileText === text, css), { timeout: 15000 }).catch(() => undefined);
		const theme = await browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.theme);
		expect(theme).toMatchObject({ customCss: '', customCssFileText: css, customCssSource: 'file', customCssFile: 'theme.css', fonts: { headings: 'slab' }, colors: { accent: '#0b5f8a' } });

		await inSettings(async () => {
			await browser.$('.setting-item-name=Publishing').click();
			await expect(browser.$('.vertical-tab-content')).toHaveText(expect.stringContaining('A custom app has its own design; the theme applies only to the app osBase CMS delivers.'));
			// off: no repository field yet
			expect(await browser.$('.setting-item-name=Custom app repository').isDisplayed()).toBe(false);
			await clickIn('Use custom app', '.checkbox-container');
			await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.website.useCustomApp));
			await browser.$('.setting-item-name=Custom app repository').waitForDisplayed();
			// typed as a user does: the redraws must not take the field's focus
			await row('Custom app repository').$('input').setValue('me/my-website');
			// the badge of its state, with the button that checks again; the Theme entry stays
			await row('Custom app status').$('.osbase-cms-lamp').waitForExist({ timeout: 15000 });
			await row('Custom app status').$('.clickable-icon').waitForExist();
			expect(await browser.$('.setting-item-name=Theme').isDisplayed()).toBe(true);
			await browser.$('.setting-item-name=Custom app status').scrollIntoView();
			await shot('custom-app');
		});
		expect(await browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.website.app)).toBe('me/my-website');
		// Previews off: the rest of the section and the commands go; on again: back. The ribbon never has a globe (each note's header has it)
		const globe = () => browser.execute(() => document.querySelectorAll('.side-dock-ribbon-action[aria-label="Show on website"]').length > 0);
		const command = () => browser.executeObsidian(({ app }) => (app as unknown as { commands: { findCommand: (id: string) => { checkCallback?: (c: boolean) => boolean } | undefined } }).commands.findCommand('osbase-cms:open-website')?.checkCallback?.(true));
		expect(await globe()).toBe(false);
		expect(await command()).toBe(true);
		await inSettings(async () => {
			await browser.$('.setting-item-name=Publishing').click();
			// Obsidian 1.16 opens the page a moment after the click: a toggle clicked before is not toggled
			await browser.$('.setting-item-name=Live update').waitForDisplayed();
			await row('Previews').$('.checkbox-container').waitForClickable();
			await clickIn('Previews', '.checkbox-container');
			await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => !plugins.osbaseCms.settings.website.previews));
			await browser.waitUntil(async () => !(await browser.$('.setting-item-name=Show on website').isDisplayed()));
			await shot('previews-off');
		});
		expect(await command()).toBe(false);
		await inSettings(async () => {
			await browser.$('.setting-item-name=Publishing').click();
			// Obsidian 1.16 opens the page a moment after the click: a toggle clicked before is not toggled
			await browser.$('.setting-item-name=App settings').waitForDisplayed();
			await row('Previews').$('.checkbox-container').waitForClickable();
			await clickIn('Previews', '.checkbox-container');
			await browser.waitUntil(() => browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.website.previews));
		});
		expect(await command()).toBe(true);
		expect(await globe()).toBe(false);
		await browser.executeObsidian(async ({ plugins }) => {
			const s = plugins.osbaseCms.settings;
			s.website.app = '';
			s.website.useCustomApp = false;
			s.theme = { ...s.theme, customCssSource: 'text', customCssFile: '', customCss: '', customCssFileText: '', fonts: { ...s.theme.fonts, headings: 'default' }, colors: { ...s.theme.colors, accent: '' } };
			await plugins.osbaseCms.saveSettings();
		});
	});
});
