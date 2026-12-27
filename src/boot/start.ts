// The first requests of a page load: helpers shared by the boot script (src/boot/launch.ts, inlined
// into index.html) and the app (src/cms/rest.ts, src/router/router.ts). Plain fetch only, no
// libraries: the inline script must stay about a kilobyte. Nothing here validates: src/boot/config.ts and
// src/cms/ parse what these functions fetch.
import { http, type Fetch } from '@/lib/http';
import type { Naming } from '@/cms/naming';
import { element } from '@/lib/dom';

/** One answer of the Data API as the boot script got it: status 0 when the request itself failed. */
export type Answer = { status: number; body: unknown };

/** What the boot script started, kept on window.__cms for the app. */
export type Boot = {
	/** the raw config (config.json, or the #cms= fragment of the first URL); not validated yet */
	config: Promise<unknown>;
	/** the names of the CMS's API, from cms_api_version(), asked before the two below (src/cms/naming.ts) */
	naming: Promise<Naming>;
	/** cms_shell(vault id): site facts, menus, theme */
	shell: Promise<Answer>;
	/** cms_resolve(vault id, path) for `path` */
	resolve: Promise<Answer>;
	/** the CMS address the first resolve asked for ('' until the config is read) */
	path: string;
};

declare global {
	interface Window {
		__cms?: Boot;
	}
}

export type { Fetch };

/**
 * The storage key of the reader's session for a project URL: `sb-<full origin>-auth-token`. src/cms/client.ts
 * gives it to supabase-js as `storageKey` (its default, `sb-<first host label>-auth-token`, is the same for
 * https://abc.supabase.co and https://abc.example.net, so a token could be sent to another server).
 */
export function sessionKey(supabaseUrl: string): string {
	return `sb-${new URL(supabaseUrl).origin}-auth-token`;
}

/**
 * The access token of a signed-in reader, when supabase-js stored a session for this project and its
 * token is good for at least another 30 seconds; else null (the publishable key is used). Only reads.
 */
export function storedToken(supabaseUrl: string, storage: () => Pick<Storage, 'getItem'>, now = Date.now()): string | null {
	let session: { access_token?: unknown; expires_at?: unknown } | null;
	try {
		session = JSON.parse(storage().getItem(sessionKey(supabaseUrl)) ?? 'null') as typeof session;
	} catch {
		// storage blocked (privacy settings) or not JSON: read anonymously
		session = null;
	}
	const token = session?.access_token;
	const expires = Number(session?.expires_at) * 1000;
	return typeof token === 'string' && expires > now + 30_000 ? token : null;
}

/** The answer of a request that failed (or could not start): status 0 with the reason. */
export const failed = (error: unknown): Answer => ({ status: 0, body: String(error) });

/** POST /rest/v1/rpc/<name>, never rejecting: a failed request answers status 0 with the reason. */
export function rpc(config: { supabaseUrl: string; key: string }, name: string, args: object, token: string | null, fetchFn: Fetch = http): Promise<Answer> {
	return fetchFn(`${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
		method: 'POST',
		headers: { apikey: config.key, Authorization: `Bearer ${token ?? config.key}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(args),
	}).then(
		(r) => r.json().catch(() => null).then((body: unknown) => ({ status: r.status, body })),
		failed,
	);
}

/** decodeURIComponent that keeps a malformed escape (`%E0%A4%A`, a bare `%`) as it is instead of throwing. */
export function decode(text: string): string {
	try {
		return decodeURIComponent(text);
	} catch {
		// a malformed escape: use the text as it is
		return text;
	}
}

/**
 * The CMS address of a location: in history mode the path below document.baseURI's path (the base itself
 * also without its trailing slash), in hash mode a fragment that starts with `#/` (`#/en/post`; any other
 * fragment is an anchor inside the page). Decoded, with a leading slash and without a trailing one.
 */
export function cmsPath(loc: Pick<Location, 'pathname' | 'hash'>, baseURI: string, hashMode: boolean): string {
	let path = loc.pathname;
	if (hashMode) path = /^#(\/[^?#]*)/.exec(loc.hash)?.[1] ?? '';
	else {
		const base = new URL(baseURI).pathname;
		path = path.startsWith(base) ? path.slice(base.length) : `${path}/` === base ? '' : path;
	}
	return `/${decode(path).replace(/^\/+|\/+$/g, '')}`;
}

/**
 * The theme without its vault fonts (`url("cms-media:<key>")`, API 2.4), which need a signed URL first:
 * their rules are adopted as a stylesheet of their own once signed (src/components/site/theme-fonts.tsx). The app
 * injects this; the boot script injects the theme as it is, which is safe because a font loads only for
 * text in its family and the boot skeleton has none (the app replaces the theme before it renders text).
 */
export const withoutVaultFonts = (css: string): string => css.replace(/@font-face\s*\{[^{}]*cms-media:[^{}]*\}/g, '');

/**
 * Puts the site's theme into one <style id="cms-theme"> (replaced, never duplicated), as the last element
 * of <head>: theme_css sets the same :root tokens as the app's stylesheet and wins by coming after it
 * (the dev server adds its styles later, so the app calls this again once it has mounted).
 */
export function injectTheme(css: string, doc: Document): void {
	const style = doc.getElementById('cms-theme') ?? element(doc, 'style', { id: 'cms-theme' });
	if (style.textContent !== css) style.textContent = css;
	if (doc.head.lastElementChild !== style) doc.head.append(style);
}

/**
 * The URL of this document with a new query and fragment (`tail`), absolute, for history.replaceState and
 * pushState. A relative URL would resolve against <base href>, which is another document when the page is
 * an `about:srcdoc` or `blob:` frame (the plugin's preview on iOS); the History API refuses that.
 */
export function inDocument(loc: Pick<Location, 'href'>, tail: string): string {
	return loc.href.replace(/[?#].*$/, '') + tail;
}

/** base64url (RFC 4648 §5, padding optional) to text, as UTF-8. */
export function fromBase64Url(text: string): string {
	const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
	return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/**
 * The config in the URL fragment, and the fragment without it (null when the fragment has none). Obsidian's
 * preview opens the app with `#/<cms path>&cms=<base64url JSON>` (or `#cms=…` alone) and sends a new
 * access token the same way (src/auth/borrowed.ts): the route before `&cms=` stays.
 */
export function configFromHash(hash: string): { config: unknown; hash: string } | null {
	const match = /[#&]cms=([\w-]+)/.exec(hash);
	if (!match) return null;
	const rest = hash.replace(match[0], '').replace(/^#?&?/, '');
	return { config: JSON.parse(fromBase64Url(match[1])), hash: rest ? `#${rest}` : '' };
}

/**
 * Whether the fragment may carry the config here: in documents no link from outside can open. That is a
 * page on this device (the plugin's preview server listens on 127.0.0.1 and accepts localhost,
 * src/adapters/website-server.ts), and any `blob:` or `about:` document (`about:srcdoc`, `about:blank`):
 * the preview on iOS is one. These are safe because such a document has the origin of the page that made
 * it (an opaque one, or the creator's): a link from outside cannot open this site's origin with them, so a
 * fragment there can reach neither this site's stored session nor its visitors. One test on protocol +
 * hostname, to keep the boot script small.
 */
export const trustsFragment = (loc: Pick<Location, 'protocol' | 'hostname'>) => /^(blob:|about:|https?:(127\.0\.0\.1|localhost))$/.test(loc.protocol + loc.hostname);
