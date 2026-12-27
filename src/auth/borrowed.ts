// The sign-in Obsidian's preview lends the app: the editor's short-lived SupaBase Jump access token
// (config.accessToken, src/cms/contract.ts), so the preview reads as that editor. In memory only: never
// stored, never refreshed (the plugin refreshes its own session and sends the new token; two clients
// refreshing one refresh token would trip Supabase's reuse detection and sign Jump out). While it is
// held, every CMS request (src/cms/rest.ts readerToken), media signing and supabase-js
// (src/auth/supabase.ts, its `accessToken` option, and Realtime) use it, and the sign-in UI is hidden.
// Own code: supabase-js's `accessToken` option takes the token from a callback but has no way to receive
// one from another window; this module is that way.
import type { Config } from '@/boot/config';
import { configFromHash, fromBase64Url, inDocument } from '@/boot/start';

let token: string | null = null;
const listeners = new Set<() => void>();

/** Whether Obsidian's preview lent a sign-in (the sign-in UI stays hidden, even while the token is expired). */
export const borrowing = (): boolean => token !== null;

/**
 * When a JWT expires (its payload's `exp`, ms), read without verifying: the server checks the token, this
 * only stops sending one it would refuse. Infinity when the token has no readable `exp`.
 */
export function expiresAt(jwt: string): number {
	try {
		const exp = (JSON.parse(fromBase64Url(jwt.split('.')[1] ?? '')) as { exp?: unknown } | null)?.exp;
		return typeof exp === 'number' ? exp * 1000 : Infinity;
	} catch {
		// not a JWT with a JSON payload: send it as it is and let the server decide
		return Infinity;
	}
}

/**
 * The lent token while it is valid; null when none was lent, or once it has expired (the plugin missed a
 * refresh): requests then go anonymously instead of failing with 401, until a new token arrives.
 */
export const borrowedToken = (now = Date.now()): string | null => (token !== null && expiresAt(token) > now ? token : null);

/** Takes a (new) lent token; supabase-js's Realtime follows (src/auth/supabase.ts). */
export function lendToken(next: string): void {
	if (next === token) return;
	token = next;
	for (const listener of listeners) listener();
}

export function onBorrowedToken(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/**
 * Before the lent token expires, the plugin sets a new fragment: `#<route>&cms=<base64url JSON>` with the
 * same supabaseUrl and vaultId and a new accessToken. On that fragment change (popstate and hashchange; this
 * listens before the router, so the router never sees `cms=`): `&cms=…` leaves the address
 * (replaceState, this document's absolute URL), the route stays (`#cms=…` alone keeps `route()`: the
 * route on screen in hash mode, the anchor on screen in history mode), and the new token replaces the old one, without a reload. A config for another
 * server or vault id, or one without a token, is removed and ignored; so is any while no token was lent at
 * boot (this is a refresh, not a sign-in). Call only where the fragment may carry the config
 * (src/boot/start.ts trustsFragment). Returns the stop function.
 */
export function followHandoff(win: Window, config: Pick<Config, 'supabaseUrl' | 'vaultId'>, route: () => string): () => void {
	const take = () => {
		let found: ReturnType<typeof configFromHash>;
		try {
			found = configFromHash(win.location.hash);
		} catch {
			// not base64url JSON: no config, the fragment stays as it is
			found = null;
		}
		if (!found) return;
		// replaceState: this adds no history entry of its own (the plugin's fragment change should not either:
		// it uses location.replace)
		win.history.replaceState(win.history.state, '', inDocument(win.location, win.location.search + (found.hash || route())));
		const next = found.config as { supabaseUrl?: unknown; vaultId?: unknown; accessToken?: unknown } | null;
		const same = typeof next?.supabaseUrl === 'string' && next.supabaseUrl.replace(/\/+$/, '') === config.supabaseUrl && next.vaultId === config.vaultId;
		if (same && token !== null && typeof next.accessToken === 'string') lendToken(next.accessToken);
	};
	win.addEventListener('popstate', take);
	win.addEventListener('hashchange', take);
	return () => {
		win.removeEventListener('popstate', take);
		win.removeEventListener('hashchange', take);
	};
}

/** For tests: back to the state of a new page. */
export function returnToken(): void {
	token = null;
	listeners.clear();
}
