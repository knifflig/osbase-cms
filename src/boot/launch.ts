// The boot script's work: reads the config and starts the first two CMS requests. vite/boot-inline.ts
// compiles src/boot/inline.ts (which calls start()) into index.html; src/boot/index.ts loads this module
// as its own chunk only when that script did not run. Plain fetch only, no libraries: it must stay about
// a kilobyte. Nothing here validates: src/boot/config.ts and src/cms/ parse what it fetches.
import { cmsPath, configFromHash, failed, injectTheme, rpc, storedToken, trustsFragment, type Boot, type Fetch } from './start';
import { http } from '@/lib/http';
import { element } from '@/lib/dom';
import { namingOf, vaultArg } from '@/cms/naming';

/**
 * The raw config: where trustsFragment allows it (the plugin's preview, which passes it only this way)
 * from the fragment of the first URL, then removed from the address bar with replaceState and kept only
 * in memory; else config.json next to index.html (document.baseURI). Anywhere else a `#cms=` fragment is
 * removed and ignored: a link could otherwise point a deployed site, and a signed-in reader's token, at
 * someone else's server.
 */
export async function readConfig(win: Window, fetchFn: Fetch = http): Promise<unknown> {
	const loc = win.location;
	const fromHash = configFromHash(loc.hash);
	if (fromHash) {
		// absolute (this document's own URL): <base href> may be another document (an about:srcdoc frame)
		win.history.replaceState(win.history.state, '', loc.href.replace(/#.*$/, '') + fromHash.hash);
		if (trustsFragment(loc)) return fromHash.config;
	}
	const response = await fetchFn(new URL('config.json', win.document.baseURI), { cache: 'no-cache' });
	if (!response.ok) throw new Error(`config.json: HTTP ${response.status}`);
	return response.json();
}

/** Adds <link rel="preconnect"> to the Supabase origin, so the connection is open before the bundle asks. */
export function preconnect(supabaseUrl: string, doc: Document): void {
	doc.head.append(element(doc, 'link', { rel: 'preconnect', href: new URL(supabaseUrl).origin, crossOrigin: '' }));
}

type Raw = { supabaseUrl: string; key: string; vaultId: string; router?: string; accessToken?: string };

/**
 * Reads the config, asks cms_api_version() which names the CMS gives the vault id (src/cms/naming.ts), then
 * starts cms_shell and cms_resolve in parallel, before the app's bundle loads. The theme goes in as soon as
 * the shell answers, so the first paint has the site's colours.
 */
export function start(win: Window, fetchFn: Fetch = http): Boot {
	const doc = win.document;
	const config = readConfig(win, fetchFn);
	const ready = (config as Promise<Raw>).then((raw) => {
		preconnect(raw.supabaseUrl, doc);
		boot.path = cmsPath(win.location, doc.baseURI, raw.router === 'hash');
		// the editor's sign-in that Obsidian's preview lends (never stored), else a stored session
		const token = raw.accessToken ?? storedToken(raw.supabaseUrl, () => win.localStorage);
		return rpc(raw, 'cms_api_version', {}, token, fetchFn).then((answer) => ({ raw, token, vault: { vaultId: raw.vaultId, naming: namingOf(answer.body) } }));
	});
	const boot: Boot = {
		config,
		path: '',
		naming: ready.then(({ vault }) => vault.naming),
		shell: ready.then(({ raw, token, vault }) => rpc(raw, 'cms_shell', vaultArg(vault), token, fetchFn), failed),
		resolve: ready.then(({ raw, token, vault }) => rpc(raw, 'cms_resolve', { ...vaultArg(vault), p_path: boot.path }, token, fetchFn), failed),
	};
	boot.naming.catch(() => undefined);
	void boot.shell.then((answer) => {
		const css = (answer.body as { theme_css?: unknown } | null)?.theme_css;
		if (answer.status === 200 && typeof css === 'string') injectTheme(css, doc);
	});
	// the app reports a config error itself; keep the rejection from being "unhandled" meanwhile
	config.catch(() => undefined);
	return boot;
}
