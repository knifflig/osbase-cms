// The boot script's work: reads the config and starts the first two CMS requests. vite/boot-inline.ts
// compiles src/boot/inline.ts (which calls start()) into index.html; src/boot/index.ts loads this module
// as its own chunk only when that script did not run. Plain fetch only, no libraries: it must stay about
// a kilobyte. Nothing here validates: src/boot/config.ts and src/cms/ parse what it fetches.
import { cmsPath, injectTheme, rpc, storedToken, type Answer, type Boot, type Fetch } from './start';

/** base64url (RFC 4648 §5, padding optional) to text, as UTF-8. */
export function fromBase64Url(text: string): string {
	const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
	return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/**
 * The config in the URL fragment (`#cms=<base64url JSON>`, how Obsidian's preview opens the app), and the
 * fragment without it. null when the fragment has none.
 */
export function configFromHash(hash: string): { config: unknown; hash: string } | null {
	const match = /[#&]cms=([\w-]+)/.exec(hash);
	if (!match) return null;
	const rest = hash.replace(match[0], '').replace(/^#?&?/, '');
	return { config: JSON.parse(fromBase64Url(match[1] ?? '')), hash: rest ? `#${rest}` : '' };
}

/**
 * Hosts of this device, the only ones where the fragment may carry the config: the plugin's preview server
 * listens on 127.0.0.1 and accepts localhost (src/adapters/website-server.ts).
 */
export const isLoopback = (hostname: string) => /^(127\.0\.0\.1|localhost)$/.test(hostname);

/**
 * The raw config: on a loopback host (the plugin's preview on 127.0.0.1, which passes it only this way)
 * from the fragment of the first URL, then removed from the address bar with replaceState and kept only
 * in memory; else config.json next to index.html (document.baseURI). Anywhere else a `#cms=` fragment is
 * removed and ignored: a link could otherwise point a deployed site, and a signed-in reader's token, at
 * someone else's server.
 */
export async function readConfig(win: Window, fetchFn: Fetch = fetch): Promise<unknown> {
	const loc = win.location;
	const fromHash = configFromHash(loc.hash);
	if (fromHash) {
		// absolute (this document's own URL): <base href> may be another document (an about:srcdoc frame)
		win.history.replaceState(win.history.state, '', loc.href.replace(/#.*$/, '') + fromHash.hash);
		if (isLoopback(loc.hostname)) return fromHash.config;
	}
	const response = await fetchFn(new URL('config.json', win.document.baseURI), { cache: 'no-cache' });
	if (!response.ok) throw new Error(`config.json: HTTP ${response.status}`);
	return response.json();
}

/** Adds <link rel="preconnect"> to the Supabase origin, so the connection is open before the bundle asks. */
export function preconnect(supabaseUrl: string, doc: Document = document): void {
	doc.head.append(Object.assign(doc.createElement('link'), { rel: 'preconnect', href: new URL(supabaseUrl).origin, crossOrigin: '' }));
}

type Raw = { supabaseUrl: string; key: string; site: string; router?: string };

/**
 * Reads the config and starts cms_shell and cms_resolve in parallel, before the app's bundle loads. The
 * theme goes in as soon as the shell answers, so the first paint has the site's colours.
 */
export function start(win: Window, fetchFn: Fetch = fetch): Boot {
	const doc = win.document;
	const config = readConfig(win, fetchFn);
	const ready = config.then((c) => {
		const raw = c as Raw;
		preconnect(raw.supabaseUrl, doc);
		boot.path = cmsPath(win.location, doc.baseURI, raw.router === 'hash');
		return { raw, token: storedToken(raw.supabaseUrl, () => win.localStorage) };
	});
	const failed = (error: unknown): Answer => ({ status: 0, body: String(error) });
	const boot: Boot = {
		config,
		path: '',
		shell: ready.then(({ raw, token }) => rpc(raw, 'cms_shell', { p_site: raw.site }, token, fetchFn), failed),
		resolve: ready.then(({ raw, token }) => rpc(raw, 'cms_resolve', { p_site: raw.site, p_path: boot.path }, token, fetchFn), failed),
	};
	void boot.shell.then((answer) => {
		const css = (answer.body as { theme_css?: unknown } | null)?.theme_css;
		if (answer.status === 200 && typeof css === 'string') injectTheme(css, doc);
	});
	// the app reports a config error itself; keep the rejection from being "unhandled" meanwhile
	config.catch(() => undefined);
	return boot;
}
