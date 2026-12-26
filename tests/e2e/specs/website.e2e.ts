/**
 * The website preview in real Obsidian: the globe opens the note's page beside it, the preview follows
 * the next note, the same tab switches between note and page, and "Edit note" opens the note of the page
 * shown. The frame loads the website build from the plugin's local server (this is a development build:
 * webapp/dist of the checkout's ./webapp worktree, branch webapp, so build it first: `npm ci && npm run build` in webapp/; scripts/setup.sh does). SupaBase Jump is not
 * installed in the test vault: it is stood in for in memory, installed, turned on and signed in, with its
 * settings and its client (cms_note_paths, and cms_shell for the setup helper's database check).
 */
import * as fs from 'node:fs';
import { $, browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';

const DIST_INDEX = new URL('../../../webapp/dist/index.html', import.meta.url);

/** The title of the website build, as its index.html has it. */
function builtTitle(): string {
	return /<title>([^<]*)<\/title>/.exec(fs.readFileSync(DIST_INDEX, 'utf8'))?.[1] ?? '';
}

type Preview = { src: string; beside: boolean; address: string | null; file: string | null } | null;

/** The preview leaf's frame source and state. */
async function preview(): Promise<Preview> {
	return browser.executeObsidian(({ app }) => {
		const leaf = app.workspace.getLeavesOfType('osbase-cms-website')[0];
		const frame = leaf?.view.containerEl.querySelector('iframe');
		if (leaf === undefined || frame === null || frame === undefined) return null;
		const state = leaf.view.getState() as { beside: boolean; address: string | null; file: string | null };
		return { src: frame.src, ...state };
	});
}

async function waitForPreview(test: (p: NonNullable<Preview>) => boolean): Promise<NonNullable<Preview>> {
	return (await browser.waitUntil(async () => {
		const p = await preview();
		return p !== null && test(p) ? p : false;
	}, { timeout: 20_000 })) as NonNullable<Preview>;
}

/** The file of the active note tab. */
async function activeNote(): Promise<string | null> {
	return browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.path ?? null);
}

describe('Show on website', function () {
	beforeEach(async function () {
		await obsidianPage.resetVault();
		await browser.executeObsidian(async ({ app, plugins }) => {
			const rows = [
				{ file_path: 'Welcome.md', path: '/en/welcome', lang: 'en' },
				{ file_path: 'Second.md', path: '/en/second', lang: 'en' },
			];
			const shell = { sites: [{ site: 'e2e-site', lang: 'en', main: true, home_path: '/en/' }], menus: [], theme_css: '', live: false, api_version: '99.0' };
			const registry = (app as unknown as { plugins: { plugins: Record<string, unknown>; manifests: Record<string, unknown>; enabledPlugins: Set<string> } }).plugins;
			registry.manifests['supabase-jump'] ??= { id: 'supabase-jump', name: 'SupaBase Jump', version: '1.2.5' };
			registry.enabledPlugins.add('supabase-jump');
			registry.plugins['supabase-jump'] = {
				settings: { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'sb_publishable_e2e', vaultId: 'e2e-vault' },
				connection: {
					client: {
						auth: { getSession: async () => ({ data: { session: { access_token: 'e2e-token', expires_at: 4_000_000_000 } }, error: null }) },
						// the vault is registered under a key of its own (not 'e2e-vault', made from the vault id): only the site
						// cms_site_key names has a shell and notes, so the preview loads only when the plugin looks the key up
						rpc: async (fn: string, args: Record<string, unknown>) => {
							if (fn === 'cms_site_key') return { data: args['p_vault'] === 'e2e-vault' ? 'e2e-site' : null, error: null };
							const ours = args['p_vault_id'] === 'e2e-site';
							if (fn === 'cms_shell') return { data: ours ? shell : { ...shell, sites: [] }, error: null };
							return { data: ours ? rows : [], error: null };
						},
					},
				},
			};
			plugins.osbaseCms.settings.website.place = 'beside';
			if (app.vault.getFileByPath('Second.md') === null) await app.vault.create('Second.md', '# Second\n');
			app.workspace.detachLeavesOfType('osbase-cms-website');
			const welcome = app.vault.getFileByPath('Welcome.md');
			if (welcome !== null) await app.workspace.getLeaf(false).openFile(welcome);
		});
	});

	it('beside: the note\'s page in a split, from the local server; the note keeps the focus; the app takes its configuration', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		const p = await waitForPreview((x) => x.src.includes('#/en/welcome'));
		expect(p.beside).toBe(true);
		expect(p.src).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#\/en\/welcome&cms=[\w-]+$/);
		expect(await activeNote()).toBe('Welcome.md');
		// inside the frame: the website build, its route from the fragment, the configuration taken out
		await browser.switchToFrame(await $('.workspace-leaf iframe'));
		try {
			const page = (await browser.waitUntil(
				async () => {
					const r = await browser.execute(() => ({ title: document.title, hash: location.hash, ready: document.readyState }));
					return r.ready === 'complete' && !r.hash.includes('cms=') ? r : false;
				},
				{ timeout: 20_000 },
			)) as { title: string; hash: string };
			expect(page.hash).toBe('#/en/welcome');
			expect(page.title).not.toBe('');
			expect(builtTitle()).not.toBe('');
		} finally {
			await browser.switchToParentFrame();
		}
	});

	it('beside: follows the note opened next, without a second split', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		await waitForPreview((x) => x.src.includes('#/en/welcome'));
		await browser.executeObsidian(async ({ app }) => {
			const second = app.vault.getFileByPath('Second.md');
			const leaf = app.workspace.getLeavesOfType('markdown')[0];
			if (second !== null && leaf !== undefined) await leaf.openFile(second);
		});
		const p = await waitForPreview((x) => x.address === '/en/second');
		expect(p.file).toBe('Second.md');
		// the frame moved within its document (location.replace): its route, no reload
		await browser.switchToFrame(await $('.workspace-leaf iframe'));
		try {
			await browser.waitUntil(async () => (await browser.execute(() => location.hash)) === '#/en/second', { timeout: 10_000 });
		} finally {
			await browser.switchToParentFrame();
		}
		expect(await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('osbase-cms-website').length)).toBe(1);
	});

	it('beside: a click in the file explorer while the preview is selected opens the note on the left; the preview shows it', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		await waitForPreview((x) => x.src.includes('#/en/welcome'));
		// the preview is the selected tab, the file explorer shown
		await browser.executeObsidian(async ({ app }) => {
			const leaf = app.workspace.getLeavesOfType('osbase-cms-website')[0];
			if (leaf !== undefined) app.workspace.setActiveLeaf(leaf, { focus: true });
			const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
			if (explorer !== undefined) await app.workspace.revealLeaf(explorer);
		});
		const item = await $('.nav-file-title[data-path="Second.md"]');
		await item.waitForClickable({ timeout: 10_000 });
		await item.click();
		const p = await waitForPreview((x) => x.address === '/en/second');
		expect(p.beside).toBe(true);
		const layout = await browser.executeObsidian(({ app }) => {
			const preview = app.workspace.getLeavesOfType('osbase-cms-website')[0];
			const notes = app.workspace.getLeavesOfType('markdown');
			return {
				previews: app.workspace.getLeavesOfType('osbase-cms-website').length,
				notes: notes.map((l) => (l.view as unknown as { file?: { path: string } }).file?.path ?? null),
				besidePreview: notes.some((l) => l.parent === preview?.parent),
				active: app.workspace.getActiveFile()?.path ?? null,
			};
		});
		expect(layout).toEqual({ previews: 1, notes: ['Second.md'], besidePreview: false, active: 'Second.md' });
	});

	it('beside, the note\'s tab pinned: the explorer\'s note opens in a new tab on the left, not over the preview', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		await waitForPreview((x) => x.src.includes('#/en/welcome'));
		await browser.executeObsidian(async ({ app }) => {
			app.workspace.getLeavesOfType('markdown')[0]?.setPinned(true);
			const leaf = app.workspace.getLeavesOfType('osbase-cms-website')[0];
			if (leaf !== undefined) app.workspace.setActiveLeaf(leaf, { focus: true });
			const explorer = app.workspace.getLeavesOfType('file-explorer')[0];
			if (explorer !== undefined) await app.workspace.revealLeaf(explorer);
		});
		const item = await $('.nav-file-title[data-path="Second.md"]');
		await item.waitForClickable({ timeout: 10_000 });
		await item.click();
		await waitForPreview((x) => x.address === '/en/second');
		const layout = await browser.waitUntil(
			async () => {
				const l = await browser.executeObsidian(({ app }) => {
					const preview = app.workspace.getLeavesOfType('osbase-cms-website')[0];
					const notes = app.workspace.getLeavesOfType('markdown');
					return {
						notes: notes.map((n) => (n.view as unknown as { file?: { path: string } }).file?.path ?? null).sort(),
						besidePreview: notes.some((n) => n.parent === preview?.parent),
						sameGroup: notes.length === 2 && notes[0]?.parent === notes[1]?.parent,
						previewShown: preview?.view.containerEl.isShown() ?? false,
					};
				});
				return l.notes.length === 2 && !l.besidePreview ? l : false;
			},
			{ timeout: 10_000 },
		);
		expect(layout).toEqual({ notes: ['Second.md', 'Welcome.md'], besidePreview: false, sameGroup: true, previewShown: true });
		await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('markdown').forEach((l) => l.setPinned(false)));
	});

	it('the header: "osBase CMS Preview", no back and forward beside (a preview in the tab keeps them); Open in browser opens the page on the local server', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		const p = await waitForPreview((x) => x.src.includes('#/en/welcome'));
		const header = await browser.executeObsidian(({ app }) => {
			const view = app.workspace.getLeavesOfType('osbase-cms-website')[0]?.view;
			const el = view?.containerEl;
			const nav = el?.querySelector<HTMLElement>('.view-header-nav-buttons');
			return {
				title: el?.querySelector('.view-header-title')?.textContent ?? null,
				tab: view?.getDisplayText() ?? null,
				nav: nav === null || nav === undefined ? 'none' : getComputedStyle(nav).display,
				actions: Array.from(el?.querySelectorAll('.view-actions .view-action') ?? []).map((a) => a.getAttribute('aria-label')),
			};
		});
		expect(header.title).toBe('osBase CMS Preview');
		expect(header.tab).not.toBe('osBase CMS Preview');
		expect(header.nav).toBe('none');
		// in this order, left to right (other plugins, Bookmarks among them, add their own)
		expect(header.actions.filter((a) => a === 'Open in browser' || a === 'Edit note' || a === 'Reload')).toEqual(['Open in browser', 'Edit note', 'Reload']);
		// window.open is caught here: the test must not start a browser
		const url = await browser.executeObsidian(async ({ app }) => {
			const urls: string[] = [];
			const open = window.open;
			window.open = (u?: string | URL, target?: string) => {
				urls.push(`${target ?? ''} ${String(u)}`);
				return null;
			};
			try {
				app.workspace.getLeavesOfType('osbase-cms-website')[0]?.view.containerEl.querySelector<HTMLElement>('.view-action[aria-label="Open in browser"]')?.click();
				for (let i = 0; i < 50 && urls.length === 0; i++) await new Promise((r) => window.setTimeout(r, 100));
			} finally {
				window.open = open;
			}
			return urls[0] ?? null;
		});
		// the target _external: Obsidian hands it to the default browser, not to the core Web viewer
		expect(url).toBe(`_external ${p.src.slice(0, p.src.indexOf('#'))}#/en/welcome`);
		// a preview in the note's tab keeps back and forward: back is the note
		await browser.executeObsidian(({ app }) => app.workspace.detachLeavesOfType('osbase-cms-website'));
		await browser.executeObsidianCommand('osbase-cms:switch-website-tab');
		const tab = await waitForPreview((x) => x.src.includes('#/en/welcome'));
		expect(tab.beside).toBe(false);
		const nav = await browser.executeObsidian(({ app }) => {
			const el = app.workspace.getLeavesOfType('osbase-cms-website')[0]?.view.containerEl.querySelector<HTMLElement>('.view-header-nav-buttons');
			return el === null || el === undefined ? 'none' : getComputedStyle(el).display;
		});
		expect(nav).not.toBe('none');
		// back to the note, for the next test
		await browser.executeObsidianCommand('osbase-cms:switch-website-tab');
		await browser.waitUntil(async () => (await activeNote()) === 'Welcome.md', { timeout: 10_000 });
	});

	it('Edit note: opens the note of the page shown in the notes\' tab', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		await waitForPreview((x) => x.src.includes('#/en/welcome'));
		await browser.executeObsidian(async ({ app }) => {
			const leaf = app.workspace.getLeavesOfType('osbase-cms-website')[0];
			await (leaf?.view as unknown as { show: (a: string) => Promise<void> }).show('/en/second');
			leaf?.view.containerEl.querySelector<HTMLElement>('.view-action[aria-label="Edit note"]')?.click();
		});
		await browser.waitUntil(async () => (await activeNote()) === 'Second.md', { timeout: 10_000 });
		expect(await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('markdown').length)).toBe(1);
	});

	it('a link followed inside the page: the frame posts its route across origins; Edit note opens that page\'s note', async function () {
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		await waitForPreview((x) => x.src.includes('#/en/welcome'));
		// as the website app does after a navigation in preview mode (the plugin can't read the frame)
		await browser.switchToFrame(await $('.workspace-leaf iframe'));
		try {
			await browser.execute(() => window.parent.postMessage({ type: 'osbase-cms:route', path: '/en/second', title: 'Second – E2E' }, '*'));
		} finally {
			await browser.switchToParentFrame();
		}
		const p = await waitForPreview((x) => x.address === '/en/second');
		expect(p.file).toBe('Welcome.md');
		expect(await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('osbase-cms-website')[0]?.view.getDisplayText())).toBe('Second');
		await browser.executeObsidian(({ app }) => {
			app.workspace.getLeavesOfType('osbase-cms-website')[0]?.view.containerEl.querySelector<HTMLElement>('.view-action[aria-label="Edit note"]')?.click();
		});
		await browser.waitUntil(async () => (await activeNote()) === 'Second.md', { timeout: 10_000 });
	});

	it('the same tab: the note becomes its page and back', async function () {
		await browser.executeObsidianCommand('osbase-cms:switch-website-tab');
		const p = await waitForPreview((x) => x.src.includes('#/en/welcome'));
		expect(p.beside).toBe(false);
		expect(await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('markdown').length)).toBe(0);
		await browser.executeObsidianCommand('osbase-cms:switch-website-tab');
		await browser.waitUntil(async () => (await activeNote()) === 'Welcome.md', { timeout: 10_000 });
		expect(await browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType('osbase-cms-website').length)).toBe(0);
	});

	it('a note outside the CMS: a page that says so, with Open CMS settings and Home page', async function () {
		await browser.executeObsidian(async ({ app }) => {
			const loose = app.vault.getFileByPath('Loose.md') ?? (await app.vault.create('Loose.md', '# Loose\n'));
			await app.workspace.getLeaf(false).openFile(loose);
		});
		await browser.executeObsidianCommand('osbase-cms:show-on-website');
		// the page lives in a shadow root (src/ui/views/status-shadow.ts): >>> reaches into it
		const page = await $('>>>.osbase-cms-status-absent');
		await page.waitForDisplayed({ timeout: 20_000 });
		expect(await page.$('h2').getText()).toBe('Loose');
		expect(await page.getText()).toContain("This note isn't in one of your website's folders");
		expect(await page.$('button.is-cta').getText()).toBe('Open CMS settings');
		// in the website app's design and the theme of the settings, not Obsidian's styles
		const style = await browser.executeObsidian(({ app }) => {
			const host = app.workspace.getLeavesOfType('osbase-cms-website')[0]?.view.containerEl.querySelector('.osbase-cms-website-status');
			const scope = host?.shadowRoot?.querySelector('.osbase-cms-status-scope');
			return { sheets: host?.shadowRoot?.adoptedStyleSheets.length ?? 0, font: scope === null || scope === undefined ? '' : getComputedStyle(scope).fontFamily, contain: host === null || host === undefined ? '' : getComputedStyle(host).contain };
		});
		expect(style.sheets).toBe(2);
		// contained: the theme's custom CSS can't draw over Obsidian's workspace
		expect(style.contain).toBe('strict');
		expect(style.font).toContain('Schibsted Grotesk Variable');
		expect(await preview()).toBeNull();
		// Home page: the website at its home, in place of the page
		await page.$('button=Home page').click();
		await waitForPreview((x) => x.src.includes('#/en/&cms='));
		expect(await $('>>>.osbase-cms-status-absent').isExisting()).toBe(false);
	});

	it('Open website: the home page in a preview tab', async function () {
		await browser.executeObsidianCommand('osbase-cms:open-website');
		const p = await waitForPreview((x) => x.src.includes('#/en/&cms='));
		expect(p.beside).toBe(false);
		expect(await browser.executeObsidian(({ plugins }) => plugins.osbaseCms.settings.website.port)).toBeGreaterThanOrEqual(47000);
	});
});
