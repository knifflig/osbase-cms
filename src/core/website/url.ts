/**
 * The address "Open website" opens: the local server, the site's home path, and the app's
 * configuration in the fragment (`#cms=<base64url of JSON>`), as app/src/cms/contract.ts (`appConfig`)
 * reads it. The fragment never reaches a server; the app keeps it in memory. No secret goes in: the
 * publishable key is public by design.
 */
import { slugify } from '../rules/slug';
import type { CmsSettings } from '../settings/types';

/** The shape of app/src/cms/contract.ts `appConfig`; change both together. */
export interface AppConfig {
	supabaseUrl: string;
	key: string;
	site: string;
	preview?: boolean;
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

/** The website's origin on this device. */
export function localOrigin(port: number): string {
	return `http://${LOCAL_HOST}:${port}`;
}

/** The first URL of the preview: origin, home path and the configuration in the fragment. */
export function previewUrl(port: number, path: string, config: AppConfig): string {
	return `${localOrigin(port)}${path}#cms=${base64url(JSON.stringify(config))}`;
}
