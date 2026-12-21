// The first requests of a page load: helpers shared by the boot script (src/boot/launch.ts, inlined
// into index.html) and the app (src/cms/rest.ts, src/router/router.ts). Plain fetch only, no
// libraries: the inline script must stay about a kilobyte. Nothing here validates: src/boot/config.ts and
// src/cms/ parse what these functions fetch.

/** One answer of the Data API as the boot script got it: status 0 when the request itself failed. */
export type Answer = { status: number; body: unknown };

/** What the boot script started, kept on window.__cms for the app. */
export type Boot = {
	/** the raw config (config.json, or the #cms= fragment of the first URL); not validated yet */
	config: Promise<unknown>;
	/** cms_shell(site): site facts, menus, theme */
	shell: Promise<Answer>;
	/** cms_resolve(site, path) for `path` */
	resolve: Promise<Answer>;
	/** the CMS address the first resolve asked for ('' until the config is read) */
	path: string;
};

declare global {
	interface Window {
		__cms?: Boot;
	}
}

export type Fetch = typeof fetch;

/** supabase-js's storage key for a project URL (its default `sb-<first host label>-auth-token`). */
export function sessionKey(supabaseUrl: string): string {
	return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

/**
 * The access token of a signed-in reader, when supabase-js stored a session for this project and its
 * token is good for at least another 30 seconds; else null (the publishable key is used). Only reads.
 */
export function storedToken(supabaseUrl: string, storage: () => Pick<Storage, 'getItem'>, now = Date.now()): string | null {
	let session: { access_token?: unknown; expires_at?: unknown } | null;
	try {
		session = JSON.parse(storage().getItem(sessionKey(supabaseUrl)) ?? 'null');
	} catch {
		// storage blocked (privacy settings) or not JSON: read anonymously
		session = null;
	}
	const token = session?.access_token;
	const expires = Number(session?.expires_at) * 1000;
	return typeof token === 'string' && expires > now + 30_000 ? token : null;
}

/** POST /rest/v1/rpc/<name>, never rejecting: a failed request answers status 0 with the reason. */
export function rpc(config: { supabaseUrl: string; key: string }, name: string, args: object, token: string | null, fetchFn: Fetch = fetch): Promise<Answer> {
	return fetchFn(`${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
		method: 'POST',
		headers: { apikey: config.key, Authorization: `Bearer ${token ?? config.key}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(args),
	}).then(
		(r) => r.json().catch(() => null).then((body: unknown) => ({ status: r.status, body })),
		(error: unknown) => ({ status: 0, body: String(error) }),
	);
}

/**
 * The CMS address of a location: in history mode the path below document.baseURI's path, in hash mode the
 * fragment (`#/en/post`). Decoded, with a leading slash and without a trailing one.
 */
export function cmsPath(loc: Pick<Location, 'pathname' | 'hash'>, baseURI: string, hashMode: boolean): string {
	let path = hashMode ? loc.hash.slice(1).split('#')[0] ?? '' : loc.pathname;
	if (!hashMode) {
		const base = new URL(baseURI).pathname;
		path = path.startsWith(base) ? path.slice(base.length) : path;
	}
	try {
		path = decodeURIComponent(path);
	} catch {
		// a malformed escape: ask the CMS for the address as it is
		path = path.trim();
	}
	return `/${path.split('?')[0]?.replace(/^\/+|\/+$/g, '') ?? ''}`;
}

/**
 * Puts the site's theme into one <style id="cms-theme"> (replaced, never duplicated), as the last element
 * of <head>: theme_css sets the same :root tokens as the app's stylesheet and wins by coming after it
 * (the dev server adds its styles later, so the app calls this again once it has mounted).
 */
export function injectTheme(css: string, doc: Document = document): void {
	const style = doc.getElementById('cms-theme') ?? Object.assign(doc.createElement('style'), { id: 'cms-theme' });
	if (style.textContent !== css) style.textContent = css;
	if (doc.head.lastElementChild !== style) doc.head.append(style);
}
