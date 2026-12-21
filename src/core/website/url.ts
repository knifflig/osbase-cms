/**
 * What the website preview's frame is given: the address of a page and the app's configuration in
 * the fragment, `#<address>&cms=<base64url of JSON>`, as app/src/cms/contract.ts (`appConfig`) and
 * app/src/boot/launch.ts read it (hash router: the address stays in the fragment). The fragment never
 * reaches a server; the app keeps it in memory. The publishable key is public by design; the access
 * token of SupaBase Jump's sign-in is the one value that must stay in the fragment: it is never served
 * at /config.json (servedConfig) and never logged.
 */
import { slugify } from '../rules/slug';
import type { CmsSettings } from '../settings/types';

/** The shape of app/src/cms/contract.ts `appConfig`; change both together. */
export interface AppConfig {
	supabaseUrl: string;
	key: string;
	site: string;
	preview?: boolean;
	/** How the app's router reads addresses; the preview uses the fragment. */
	router?: 'history' | 'hash';
	/** The editor's access token (SupaBase Jump's sign-in), so drafts show without signing in again. */
	accessToken?: string;
}

/** The host the local server listens on, and the only one it answers to. */
export const LOCAL_HOST = '127.0.0.1';

/** base64url (RFC 4648 §5, no padding) of a text's UTF-8 bytes. */
export function base64url(text: string): string {
	let binary = '';
	for (const b of new TextEncoder().encode(text)) binary += String.fromCharCode(b);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The text a base64url string stands for (the reverse of base64url, for tests and the app's side). */
export function fromBase64url(code: string): string {
	const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
	return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/**
 * The site key of a vault: what cms.register_site(vault id) stores when no key is given,
 * cms.slugify(vault id). The registration SQL the plugin shows passes none (src/core/sql/register.ts).
 */
export function siteKey(vaultId: string): string {
	return slugify(vaultId);
}

/**
 * The path of the home page of the main language: /<code>/ when every address starts with its language
 * (cms_site.prefix), else /.
 */
export function homePath(settings: CmsSettings): string {
	const main = settings.site.languages[0]?.code ?? '';
	return settings.site.languagePrefix === 'all' && main !== '' ? `/${main}/` : '/';
}

/** The website's origin on this computer (the local server). */
export function localOrigin(port: number): string {
	return `http://${LOCAL_HOST}:${port}`;
}

/** The fragment that shows `address` with `config`: `#<address>&cms=<base64url JSON>`. */
export function frameFragment(address: string, config: AppConfig): string {
	return `#${address}&cms=${base64url(JSON.stringify(config))}`;
}

/** The fragment that gives the page a new configuration and keeps its route: `#cms=<base64url JSON>`. */
export function configFragment(config: AppConfig): string {
	return `#cms=${base64url(JSON.stringify(config))}`;
}

/** The configuration the local server may answer at /config.json: never the access token. */
export function servedConfig(config: AppConfig): AppConfig {
	const rest = { ...config };
	delete rest.accessToken;
	return rest;
}

/**
 * The address a frame's fragment shows (hash router: `#/en/post?x#anchor`), decoded and without a
 * trailing slash, as the app's cmsPath has it; null when the fragment holds no address.
 */
export function addressOfHash(hash: string): string | null {
	const route = /^#(\/[^?#&]*)/.exec(hash)?.[1];
	if (route === undefined) return null;
	let path = route;
	try {
		path = decodeURIComponent(route);
	} catch {
		// a malformed escape: the address as written
		path = route;
	}
	return `/${path.replace(/^\/+|\/+$/g, '')}`;
}
