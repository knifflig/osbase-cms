/**
 * "Open website" in real Obsidian: the command opens a Web viewer tab on the plugin's local server,
 * and the page there is the website build (this is a development build: app/dist of the checkout, so
 * build it first: `npm ci && npm run build` in app/). SupaBase Jump is not installed in the test
 * vault; its settings are stood in for in memory, as only the Supabase URL and vault ID are read.
 */
import * as fs from 'node:fs';
import { browser, expect } from '@wdio/globals';
import { obsidianPage } from 'wdio-obsidian-service';

const DIST_INDEX = new URL('../../../app/dist/index.html', import.meta.url);

/** The title of the website build, as its index.html has it. */
function builtTitle(): string {
	return /<title>([^<]*)<\/title>/.exec(fs.readFileSync(DIST_INDEX, 'utf8'))?.[1] ?? '';
}

describe('Open website', function () {
	beforeEach(async function () {
		await obsidianPage.resetVault();
	});

	it('without Web viewer: a notice says how to turn it on', async function () {
		await browser.executeObsidian(async ({ app, plugins }) => {
			const internal = (app as unknown as { internalPlugins: { getPluginById: (id: string) => { enabled: boolean; disable: (save: boolean) => void } | null } }).internalPlugins;
			const wv = internal.getPluginById('webviewer');
			if (wv?.enabled === true) wv.disable(false);
			(app as unknown as { plugins: { plugins: Record<string, unknown> } }).plugins.plugins['supabase-jump'] = { settings: { supabaseUrl: 'https://example.supabase.co', vaultId: 'e2e-vault' } };
			plugins.osbaseCms.settings.website.publishableKey = 'sb_publishable_e2e';
			document.querySelectorAll('.notice').forEach((n) => n.remove());
		});
		await browser.executeObsidianCommand('osbase-cms:open-website');
		await browser.waitUntil(() => browser.executeObsidian(() => document.querySelectorAll('.notice').length > 0));
		const text = await browser.executeObsidian(() => Array.from(document.querySelectorAll('.notice')).map((n) => n.textContent ?? ''));
		expect(text.join(' ')).toContain('Turn it on in Settings → Core plugins → Web viewer');
	});

	it('opens a Web viewer tab on 127.0.0.1 that shows the website build', async function () {
		await browser.executeObsidian(async ({ app, plugins }) => {
			const internal = (app as unknown as { internalPlugins: { getPluginById: (id: string) => { enabled: boolean; enable: (save: boolean) => Promise<void> } | null } }).internalPlugins;
			const wv = internal.getPluginById('webviewer');
			if (wv !== null && !wv.enabled) await wv.enable(false);
			(app as unknown as { plugins: { plugins: Record<string, unknown> } }).plugins.plugins['supabase-jump'] = { settings: { supabaseUrl: 'https://example.supabase.co', vaultId: 'e2e-vault' } };
			plugins.osbaseCms.settings.website.publishableKey = 'sb_publishable_e2e';
		});
		await browser.executeObsidianCommand('osbase-cms:open-website');
		type Page = { url: string; title: string; port: number | null; config: unknown };
		const page = (await browser.waitUntil(
			() =>
				browser.executeObsidian(async ({ app, plugins }) => {
					const leaf = app.workspace.getLeavesOfType('webviewer')[0];
					const webview = leaf?.view.containerEl.querySelector('webview') as (HTMLElement & { getURL: () => string; executeJavaScript: (code: string) => Promise<unknown> }) | null | undefined;
					if (webview === null || webview === undefined) return false;
					try {
						const title = String(await webview.executeJavaScript('document.title'));
						const ready = String(await webview.executeJavaScript('document.readyState'));
						// what the app finds after a return without the fragment (a sign-in link's ?code=)
						const config: unknown = await webview.executeJavaScript('fetch("/config.json").then((r) => r.json())');
						// the first document of a new webview is about:blank
						return ready === 'complete' && webview.getURL().startsWith('http://127.0.0.1:') && title !== '' ? { url: webview.getURL(), title, port: plugins.osbaseCms.settings.website.port, config } : false;
					} catch {
						// the page is still loading
						return false;
					}
				}),
			{ timeout: 20_000 },
		)) as Page;
		expect(page.port).toBeGreaterThanOrEqual(47000);
		// the app read the configuration from the fragment and took it out of the address
		expect(page.url.startsWith(`http://127.0.0.1:${page.port}/en/`)).toBe(true);
		expect(page.url).not.toContain('#cms=');
		expect(page.config).toEqual({ supabaseUrl: 'https://example.supabase.co', key: 'sb_publishable_e2e', site: 'e2e-vault', preview: true });
		expect(page.title).toBe(builtTitle());
	});
});
