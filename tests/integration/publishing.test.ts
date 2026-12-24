/**
 * Settings → Publishing (src/ui/settings/publishing.ts): the sections Preview and App settings, their
 * visibility rules, the copyable address, and the custom app's badge with its check
 * (src/features/website/build.ts, checkCustomApp). Previews off/on for the globes, commands and the
 * server: ./website-preview.test.ts. The Theme sub-page: ./theme-settings.test.ts.
 */
import { zipSync } from 'fflate';
import type { SettingDefinitionItem } from 'obsidian';
import { afterEach, describe, vi } from 'vitest';
import type { BuildStore } from '../../src/adapters/website-host';
import { checkCustomApp, STAMP } from '../../src/features/website/build';
import { checksumUrl, MAX_WEBSITE_BYTES, zipUrl } from '../../src/core/website/release';
import { customAppBadge } from '../../src/ui/settings/publishing';
import type { OsbaseCmsSettingTab } from '../../src/ui/settings/tab';
import { expect, MANIFEST, settle, test } from '../fixtures';
import { El, gates, Notice, Platform, requested, responses, Setting } from '../mocks/obsidian';

type Item = SettingDefinitionItem & Record<string, unknown>;
type Tab = Pick<OsbaseCmsSettingTab, 'getSettingDefinitions' | 'getControlValue' | 'setControlValue' | 'hide' | 'customAppPending'> & { updates: number; checkSoon: { run: () => void } };

const VERSION = MANIFEST.version;
const REPO = 'me/my-website';

afterEach(() => {
	vi.unstubAllGlobals();
});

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

function page(tab: Tab): Item {
	const hit = tab.getSettingDefinitions().find((i) => (i as Item)['name'] === 'Publishing');
	if (hit === undefined) throw new Error('no Publishing page');
	return hit as Item;
}

function group(tab: Tab, heading: string): Item {
	return children(page(tab)).find((i) => i['heading'] === heading)!;
}

function row(tab: Tab, name: string): Item {
	const hit = all([page(tab)]).find((i) => i['name'] === name);
	if (hit === undefined) throw new Error(`no setting ${name}`);
	return hit;
}

/** Whether a row is drawn now (its visible callback). */
function shown(tab: Tab, name: string): boolean {
	const v = row(tab, name)['visible'];
	return v === undefined ? true : value(v as boolean | (() => boolean));
}

/** Draws a row with `render` into a Setting of the mock. */
function draw(tab: Tab, name: string): Setting {
	const setting = new Setting(new El('div'));
	(row(tab, name)['render'] as (s: Setting) => void)(setting);
	return setting;
}

async function sha(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A release of the custom app: the zip and its .sha256 file; returns the zip's hash. */
async function release(files: Record<string, string | Uint8Array> = { 'index.html': '<html></html>' }, o: { sha?: string; zipStatus?: number; repo?: string } = {}): Promise<string> {
	const repo = o.repo ?? REPO;
	const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? new TextEncoder().encode(v) : v])), { level: 1 });
	const hash = await sha(zip);
	responses.set(checksumUrl(repo, VERSION), { status: 200, body: `${o.sha ?? hash}  website-${VERSION}.zip` });
	responses.set(zipUrl(repo, VERSION), { status: o.zipStatus ?? 200, body: zip });
	return hash;
}

/** Holds back the answers for a URL until the returned function is called. */
function hold(url: string): () => void {
	let open = () => undefined as void;
	gates.set(url, new Promise<void>((r) => (open = r)));
	return () => {
		gates.delete(url);
		open();
	};
}

describe('the page', () => {
	test('sits above Logging, with the sections Preview, Website and App settings in their order', ({ plugin }) => {
		const tab = tabOf(plugin);
		const names = tab.getSettingDefinitions().map((i) => (i as Item)['name'] ?? (i as Item)['heading']);
		expect(names.slice(-2)).toEqual(['Publishing', 'Logging']);
		expect(children(page(tab)).map((i) => i['heading'])).toEqual(['Preview', 'Website', 'App settings']);
		expect(children(group(tab, 'Preview')).map((i) => i['name'])).toEqual(['Previews', 'Show on website', 'Address on this computer']);
		expect(children(group(tab, 'Website')).map((i) => i['name'])).toEqual(['Live update']);
		expect(children(group(tab, 'App settings')).map((i) => i['name'])).toEqual(['Theme', 'Use custom app', 'Custom app repository', 'Custom app status']);
		expect(row(tab, 'Previews')['control']).toMatchObject({ type: 'toggle', key: 'website.previews' });
		expect(row(tab, 'Show on website')['control']).toMatchObject({ type: 'dropdown', key: 'website.place' });
		expect(row(tab, 'Live update')['control']).toMatchObject({ type: 'toggle', key: 'live' });
		expect(row(tab, 'Use custom app')['control']).toMatchObject({ type: 'toggle', key: 'website.useCustomApp' });
		expect(row(tab, 'Custom app repository')['control']).toMatchObject({ type: 'text', key: 'website.app' });
		expect(tab.getControlValue('website.previews')).toBe(true);
		expect(tab.getControlValue('website.useCustomApp')).toBe(false);
		expect(value(page(tab)['displayValue'])).toBe('Previews on');
		expect(value(page(tab)['status'])).toBeNull();
	});

	test('Previews off hides the rest of the Preview section; on shows it again', async ({ plugin }) => {
		const tab = tabOf(plugin);
		const rest = ['Show on website', 'Address on this computer'];
		for (const name of rest) expect(shown(tab, name)).toBe(true);
		const updates = tab.updates;
		await tab.setControlValue('website.previews', false);
		expect(tab.updates).toBe(updates + 1);
		expect(shown(tab, 'Previews')).toBe(true);
		for (const name of rest) expect(shown(tab, name)).toBe(false);
		expect(value(page(tab)['displayValue'])).toBe('Previews off');
		// Live update stays: it is the website's online too; and the App settings stay
		expect(shown(tab, 'Live update')).toBe(true);
		expect(shown(tab, 'Theme')).toBe(true);
		expect(shown(tab, 'Use custom app')).toBe(true);
		await tab.setControlValue('website.previews', true);
		for (const name of rest) expect(shown(tab, name)).toBe(true);
	});

	test('Use custom app off hides the repository and the status; the Theme entry stays either way', async ({ plugin }) => {
		const tab = tabOf(plugin);
		expect(shown(tab, 'Custom app repository')).toBe(false);
		expect(shown(tab, 'Custom app status')).toBe(false);
		expect(shown(tab, 'Theme')).toBe(true);
		await tab.setControlValue('website.useCustomApp', true);
		expect(plugin.settings.website.useCustomApp).toBe(true);
		expect(shown(tab, 'Custom app repository')).toBe(true);
		// on with an empty repository counts as off: nothing to show a state of
		expect(shown(tab, 'Custom app status')).toBe(false);
		expect(requested).toEqual([]);
		await release();
		await tab.setControlValue('website.app', REPO);
		expect(shown(tab, 'Custom app status')).toBe(true);
		expect(shown(tab, 'Theme')).toBe(true);
		// the note on the custom app's own design stays
		expect(String(row(tab, 'Use custom app')['desc'])).toContain('A custom app has its own design');
		await tab.setControlValue('website.useCustomApp', false);
		expect(shown(tab, 'Custom app repository')).toBe(false);
		expect(shown(tab, 'Custom app status')).toBe(false);
		expect(plugin.settings.website.app).toBe(REPO);
	});
});

describe('Address on this computer', () => {
	test('before the first preview: says when it is chosen, nothing to copy', ({ plugin }) => {
		const tab = tabOf(plugin);
		expect(row(tab, 'Address on this computer')['desc']).toBe('Chosen when you first show the website.');
		expect(row(tab, 'Address on this computer')['render']).toBeUndefined();
	});

	test('chosen while the settings were open: the page shows it after the next check', ({ plugin }) => {
		const tab = tabOf(plugin) as Tab & { refreshPlugins(): void };
		expect(row(tab, 'Address on this computer')['desc']).toBe('Chosen when you first show the website.');
		const before = tab.updates;
		tab.refreshPlugins();
		expect(tab.updates).toBe(before);
		plugin.settings.website.port = 47123;
		tab.refreshPlugins();
		expect(tab.updates).toBe(before + 1);
		expect(row(tab, 'Address on this computer')['aliases']).toEqual(['http://127.0.0.1:47123']);
	});

	test('selectable, and a button copies it with a notice', async ({ plugin }) => {
		const writes: string[] = [];
		vi.stubGlobal('navigator', { clipboard: { writeText: async (t: string) => void writes.push(t) } });
		plugin.settings.website.port = 47123;
		const tab = tabOf(plugin);
		const desc = row(tab, 'Address on this computer')['desc'] as unknown as El;
		const code = desc.find((e) => e.tag === 'code')!;
		expect(code.text).toBe('http://127.0.0.1:47123');
		expect(code.cls).toBe('osbase-cms-selectable');
		expect(row(tab, 'Address on this computer')['aliases']).toEqual(['http://127.0.0.1:47123']);
		const setting = draw(tab, 'Address on this computer');
		const button = setting.extraButtons[0]!;
		expect([button.icon, button.tooltip]).toEqual(['copy', 'Copy address']);
		button.click();
		await settle();
		expect(writes).toEqual(['http://127.0.0.1:47123']);
		expect(Notice.shown).toEqual(['Copied']);
	});

	test('hidden on phones and tablets, where no local server runs', async ({ plugin }) => {
		plugin.settings.website.port = 47123;
		expect(shown(tabOf(plugin), 'Address on this computer')).toBe(true);
		Platform.isMobile = true;
		Platform.isDesktopApp = false;
		expect(shown(tabOf(plugin), 'Address on this computer')).toBe(false);
		// the rest of the section stays
		expect(shown(tabOf(plugin), 'Live update')).toBe(true);
	});

	test('a clipboard that refuses: a notice that says how to copy by hand, logged', async ({ plugin, fileLog }) => {
		vi.stubGlobal('navigator', { clipboard: { writeText: async () => Promise.reject(new Error('NotAllowedError')) } });
		plugin.settings.website.port = 47123;
		draw(tabOf(plugin), 'Address on this computer').extraButtons[0]!.click();
		await settle();
		expect(Notice.shown).toEqual(['Could not copy the address. Select it and copy it with Cmd/Ctrl+C instead.']);
		expect((await fileLog()).some((r) => r.props['code'] === 'clipboard')).toBe(true);
	});
});

describe('the custom app', () => {
	test('the badge: a neutral loader while checking or not known, orange only for a failed check, green for a working one', () => {
		// not known: never checked, or a typed repository waits for typing to stop
		expect(customAppBadge(null)).toMatchObject({ lamp: 'loader', label: 'Custom app: checking' });
		expect(customAppBadge({ repo: REPO, state: 'done', ok: true }, true)).toMatchObject({ lamp: 'loader', label: 'Custom app: checking' });
		// checking
		expect(customAppBadge({ repo: REPO, state: 'checking' })).toMatchObject({ lamp: 'loader', label: 'Custom app: checking' });
		expect(customAppBadge({ repo: REPO, state: 'done', ok: true })).toMatchObject({ lamp: 'badge-check', label: 'Custom app: working' });
		const broken = customAppBadge({ repo: REPO, state: 'done', ok: false, code: 'website-download', reason: 'Could not download.' });
		expect(broken).toMatchObject({ lamp: 'badge', label: 'Custom app: not working' });
		expect(broken.text).toContain('Could not download.');
	});

	test('a working release: checked when the page opens, a green badge, no warning; once per opening', async ({ plugin }) => {
		await release();
		plugin.settings.website = { ...plugin.settings.website, useCustomApp: true, app: REPO };
		const tab = tabOf(plugin);
		const updates = tab.updates;
		const first = draw(tab, 'Custom app status');
		// drawn before the check: a neutral lamp; the check starts after the drawing, not during it
		expect(first.nameEl.children[0]?.attrs['data-icon']).toBe('loader');
		expect(first.nameEl.children[0]?.cls).toBe('osbase-cms-lamp mod-loader');
		expect(plugin.website.customApp).toBeNull();
		expect(tab.updates).toBe(updates);
		expect(requested).toEqual([]);
		await settle();
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'done', ok: true });
		const again = draw(tab, 'Custom app status');
		expect(again.nameEl.children[0]?.attrs).toMatchObject({ 'data-icon': 'badge-check', 'aria-label': 'Custom app: working', role: 'img' });
		expect(again.nameEl.children[0]?.cls).toBe('osbase-cms-lamp mod-badge-check');
		expect(row(tab, 'Custom app status')['desc']).toBe(`Working: ${REPO} has a website for this version.`);
		expect(value(page(tab)['status'])).toBeNull();
		await settle();
		// drawn again in the same opening: no second check
		expect(requested.filter((u) => u === zipUrl(REPO, VERSION))).toHaveLength(1);
		// the settings closed and opened again: checked again
		tab.hide();
		draw(tab, 'Custom app status');
		await settle();
		expect(requested.filter((u) => u === zipUrl(REPO, VERSION))).toHaveLength(2);
	});

	test('a broken release: the warning on the entry, the reason, and rotate-ccw checks again', async ({ plugin }) => {
		plugin.settings.website = { ...plugin.settings.website, useCustomApp: true, app: REPO };
		const tab = tabOf(plugin);
		const setting = draw(tab, 'Custom app status');
		await settle();
		expect(plugin.website.customApp).toMatchObject({ state: 'done', ok: false, code: 'website-download' });
		expect(value(page(tab)['status'])).toBe('warning');
		expect(String(row(tab, 'Custom app status')['desc'])).toMatch(/^Not working: the preview can't show your website with it\. Could not download the website/);
		expect(draw(tab, 'Custom app status').nameEl.children[0]?.attrs['aria-label']).toBe('Custom app: not working');
		// fixed meanwhile: the button checks again
		await release();
		const button = setting.extraButtons[0]!;
		expect([button.icon, button.tooltip]).toEqual(['rotate-ccw', 'Check again']);
		const updates = tab.updates;
		button.click();
		await settle();
		expect(tab.updates).toBe(updates + 2);
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'done', ok: true });
		expect(value(page(tab)['status'])).toBeNull();
		// the custom app turned off: no state, no warning
		await tab.setControlValue('website.useCustomApp', false);
		expect(plugin.website.customApp).toBeNull();
		expect(value(page(tab)['status'])).toBeNull();
	});

	test('checked after a change: turning it on at once, a typed repository once typing stops', async ({ plugin }) => {
		await release();
		const tab = tabOf(plugin);
		await tab.setControlValue('website.app', REPO);
		// still off: nothing checked
		expect(requested).toEqual([]);
		await tab.setControlValue('website.useCustomApp', true);
		await settle();
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'done', ok: true });
		const count = requested.length;
		await tab.setControlValue('website.app', 'me/other');
		expect(requested).toHaveLength(count);
		// another repository: the old state does not count for it, and the lamp is neutral until it is checked
		expect(plugin.website.customApp).toBeNull();
		expect(tab.customAppPending).toBe(true);
		expect(draw(tab, 'Custom app status').nameEl.children[0]?.attrs['data-icon']).toBe('loader');
		tab.checkSoon.run();
		expect(tab.customAppPending).toBe(false);
		await settle();
		expect(plugin.website.customApp).toMatchObject({ repo: 'me/other', state: 'done', ok: false });
		expect(draw(tab, 'Custom app status').nameEl.children[0]?.attrs['data-icon']).toBe('badge');
	});

	test('turning it on does not wait for the download', async ({ plugin }) => {
		await release();
		const open = hold(zipUrl(REPO, VERSION));
		const tab = tabOf(plugin);
		await tab.setControlValue('website.app', REPO);
		await tab.setControlValue('website.useCustomApp', true);
		// the toggle's change is done while the zip still downloads
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'checking' });
		open();
		await settle();
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'done', ok: true });
	});

	test('Check again and the typing debounce run through runAction: a failure is a notice and a log entry', async ({ plugin, fileLog }) => {
		plugin.settings.website = { ...plugin.settings.website, useCustomApp: true, app: REPO };
		vi.spyOn(plugin.website, 'checkCustomApp').mockRejectedValue(new Error('boom'));
		const tab = tabOf(plugin);
		draw(tab, 'Custom app status').extraButtons[0]!.click();
		await settle();
		tab.checkSoon.run();
		await settle();
		expect(Notice.shown.filter((n) => n === 'Something went wrong: Check custom app. Details are in the log.')).toHaveLength(2);
		const logged = (await fileLog()).filter((r) => r.level === 'error' && r.props['action'] === 'Check custom app');
		expect(logged).toHaveLength(2);
	});

	test('a result for a repository changed meanwhile does not count: the newer repository wins', async ({ plugin }) => {
		await release();
		await release(undefined, { repo: 'me/other', sha: 'a'.repeat(64) });
		const openA = hold(checksumUrl(REPO, VERSION));
		plugin.settings.website = { ...plugin.settings.website, useCustomApp: true, app: REPO };
		const tab = tabOf(plugin);
		const a = plugin.website.checkCustomApp();
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'checking' });
		await tab.setControlValue('website.app', 'me/other');
		tab.checkSoon.run();
		await settle();
		expect(plugin.website.customApp).toMatchObject({ repo: 'me/other', state: 'done', ok: false, code: 'website-checksum' });
		// A answers late, and would be ok
		openA();
		await a;
		await settle();
		expect(plugin.website.customApp).toMatchObject({ repo: 'me/other', state: 'done', ok: false, code: 'website-checksum' });
		expect(value(page(tab)['status'])).toBe('warning');
	});

	test('Check again while a check runs joins it: one request', async ({ plugin }) => {
		await release();
		const open = hold(checksumUrl(REPO, VERSION));
		plugin.settings.website = { ...plugin.settings.website, useCustomApp: true, app: REPO };
		const tab = tabOf(plugin);
		const button = draw(tab, 'Custom app status').extraButtons[0]!;
		button.click();
		await settle();
		button.click();
		await settle();
		expect(requested.filter((u) => u === checksumUrl(REPO, VERSION))).toHaveLength(1);
		open();
		await settle();
		expect(plugin.website.customApp).toEqual({ repo: REPO, state: 'done', ok: true });
		expect(requested.filter((u) => u === zipUrl(REPO, VERSION))).toHaveLength(1);
	});
});

describe('checkCustomApp', () => {
	test('a release with a matching zip and an index.html works; nothing is kept', async ({ app }) => {
		await release();
		const files = app.vault.adapter.files.size;
		expect(await checkCustomApp({ repo: REPO, version: VERSION })).toEqual({ ok: true });
		expect(requested).toEqual([checksumUrl(REPO, VERSION), zipUrl(REPO, VERSION)]);
		expect(app.vault.adapter.files.size).toBe(files);
	});

	test('a release made the 1.1.0 way (the website on the release <version>) works too', async () => {
		const zip = zipSync({ 'index.html': new TextEncoder().encode('<html></html>') }, { level: 1 });
		responses.set(checksumUrl(REPO, VERSION), { status: 404, body: 'Not Found' });
		responses.set(checksumUrl(REPO, VERSION, VERSION), { status: 200, body: `${await sha(zip)}  website-${VERSION}.zip` });
		responses.set(zipUrl(REPO, VERSION, VERSION), { status: 200, body: zip });
		expect(await checkCustomApp({ repo: REPO, version: VERSION })).toEqual({ ok: true });
		expect(requested).toEqual([checksumUrl(REPO, VERSION), checksumUrl(REPO, VERSION, VERSION), zipUrl(REPO, VERSION, VERSION)]);
	});

	test.for([
		['no .sha256 file', async () => responses.set(zipUrl(REPO, VERSION), { status: 200, body: 'x' }), 'website-download'],
		['a .sha256 file without a hash', async () => {
			await release();
			responses.set(checksumUrl(REPO, VERSION), { status: 200, body: 'nothing here' });
		}, 'website-checksum'],
		['a zip that does not match', () => release(undefined, { sha: 'a'.repeat(64) }), 'website-checksum'],
		['no zip', () => release(undefined, { zipStatus: 404 }), 'website-download'],
	] as const)('%s: not working, with the reason; never throws, logged as a warning', async ([, set, code], { fileLog }) => {
		await set();
		const check = await checkCustomApp({ repo: REPO, version: VERSION });
		expect(check).toMatchObject({ ok: false, code });
		expect(check.ok ? '' : check.reason).toContain('Settings → osBase CMS → Publishing → Use custom app');
		const logged = (await fileLog()).filter((r) => r.level === 'warning' && /can not be used/.test(r.message));
		expect(logged.map((r) => r.props['code'])).toEqual([code]);
	});

	test('a zip without an index.html at its top level: not working, and the reason says so', async () => {
		await release({ 'other.html': '', 'app/index.html': '' });
		expect(await checkCustomApp({ repo: REPO, version: VERSION })).toEqual({
			ok: false,
			code: 'website-no-index',
			reason: `The release's website-${VERSION}.zip from ${REPO} has no index.html at its top level. Ask the app's maker for a fixed release, or turn off Settings → osBase CMS → Publishing → Use custom app to use the app osBase CMS delivers.`,
		});
	});

	test('a zip that is no zip: not working, and the reason says so (not the plugin folder)', async () => {
		const bytes = new TextEncoder().encode('not a zip');
		responses.set(checksumUrl(REPO, VERSION), { status: 200, body: await sha(bytes) });
		responses.set(zipUrl(REPO, VERSION), { status: 200, body: bytes });
		const check = await checkCustomApp({ repo: REPO, version: VERSION });
		expect(check).toMatchObject({ ok: false, code: 'website-not-zip' });
		expect(check.ok ? '' : check.reason).toBe(`The release's website-${VERSION}.zip from ${REPO} is not a zip file. Ask the app's maker for a fixed release, or turn off Settings → osBase CMS → Publishing → Use custom app to use the app osBase CMS delivers.`);
		expect(check.ok ? '' : check.reason).not.toContain('writable');
	});

	test('a build of the same hash in the store: ok without downloading the zip', async () => {
		const hash = await release();
		const dir = `cache/${REPO}/${VERSION}`;
		const texts: Record<string, string> = { [`${dir}/${STAMP}`]: JSON.stringify({ version: VERSION, sha256: hash, repo: REPO }) };
		const store = { where: 'disk', folder: (r: string, v: string) => `cache/${r}/${v}`, readText: async (f: string) => texts[f] ?? null, hasIndex: async (d: string) => d === dir } as unknown as BuildStore;
		expect(await checkCustomApp({ repo: REPO, version: VERSION, store })).toEqual({ ok: true });
		expect(requested).toEqual([checksumUrl(REPO, VERSION)]);
		// another hash in the release now: the zip is downloaded and checked
		const other = await release({ 'index.html': 'new' });
		expect(other).not.toBe(hash);
		expect(await checkCustomApp({ repo: REPO, version: VERSION, store })).toEqual({ ok: true });
		expect(requested).toEqual([checksumUrl(REPO, VERSION), checksumUrl(REPO, VERSION), zipUrl(REPO, VERSION)]);
	});

	test('a zip over 100 MB, downloaded or unpacked: refused, with a plain reason', { timeout: 30_000 }, async () => {
		const big = new Uint8Array(MAX_WEBSITE_BYTES + 1);
		responses.set(checksumUrl(REPO, VERSION), { status: 200, body: await sha(big) });
		responses.set(zipUrl(REPO, VERSION), { status: 200, body: big });
		const download = await checkCustomApp({ repo: REPO, version: VERSION });
		expect(download).toMatchObject({ ok: false, code: 'website-too-large' });
		expect(download.ok ? '' : download.reason).toContain(`The release's website-${VERSION}.zip from ${REPO} is larger than 100 MB`);
		// small to download, over the limit unpacked
		await release({ 'index.html': '<html></html>', 'assets/blob.bin': new Uint8Array(MAX_WEBSITE_BYTES) });
		expect(await checkCustomApp({ repo: REPO, version: VERSION })).toMatchObject({ ok: false, code: 'website-too-large' });
	});
});
