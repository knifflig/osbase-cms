// supabase-js's session storage, held to the privacy rule: nothing is written to localStorage for an
// anonymous visitor. Writes go through only once the reader has started to sign in (arm(): the PKCE code
// verifier, then the session), when the address brings back a sign-in this browser started (its code
// verifier is stored), or when a session is already stored. Reading and removing always work.
// Own code: supabase-js 2.121's `auth.storage` option takes any { getItem, setItem, removeItem }; it has
// no switch of its own that keeps it from writing before a sign-in.
import type { SupportedStorage } from '@supabase/supabase-js';
import { sessionKey } from '@/boot/start';

let armed = false;
let pending: URLSearchParams | null = null;

/**
 * auth-js's keys for a PKCE code verifier (auth-js lib/helpers.js storePKCEVerifier): the flow's own slot
 * `${storageKey}-flow-<sb_flow_id>-code-verifier`, mirrored to `${storageKey}-code-verifier`.
 */
export const verifierKey = (supabaseUrl: string, flowId?: string | null): string => `${sessionKey(supabaseUrl)}${flowId ? `-flow-${flowId}` : ''}-code-verifier`;

/** The reader has started to sign in: their session may be stored from now on. */
export function arm(): void {
	armed = true;
}

/** The query parameters Supabase Auth adds to the address it sends the reader back to (PKCE, and errors). */
const RETURN_KEYS = ['code', 'sb_flow_id', 'error', 'error_code', 'error_description'];

/**
 * At boot, before the router reads the address (src/app/init.ts): the answer of a sign-in (magic link,
 * password reset, OAuth: `?code=…` with PKCE, or `?error_description=…`) leaves the address and is kept in
 * memory for src/auth/session.ts. A `code` counts only when this browser started that sign-in (its code
 * verifier is stored), so a page's own `?code=` stays. Old implicit-flow links (`#access_token=…`) are
 * removed and answered with an error: their tokens are never used, and in hash mode the fragment is the
 * route, so it must not be read as one.
 */
export function takeAuthReturn(win: Pick<Window, 'location' | 'history' | 'localStorage'>, supabaseUrl: string): void {
	const url = new URL(win.location.href);
	const query = url.searchParams;
	let found: URLSearchParams | null = null;
	const started = () => [verifierKey(supabaseUrl, query.get('sb_flow_id')), verifierKey(supabaseUrl)].some((key) => win.localStorage.getItem(key) !== null);
	if (query.has('error_description') || (query.has('code') && started())) {
		found = new URLSearchParams();
		for (const key of RETURN_KEYS) {
			const value = query.get(key);
			if (value !== null) found.set(key, value);
			query.delete(key);
		}
	}
	const fragment = new URLSearchParams(url.hash.startsWith('#/') ? '' : url.hash.slice(1));
	if (fragment.has('access_token') || fragment.has('error_description')) {
		found ??= new URLSearchParams({ error_description: fragment.get('error_description') ?? 'This sign-in link is no longer valid: ask for a new one.' });
		url.hash = '';
	}
	if (!found) return;
	pending = found;
	if (found.has('code')) arm();
	win.history.replaceState(win.history.state, '', url.pathname + url.search + url.hash);
}

/** Whether a sign-in's answer waits for supabase-js. */
export const hasAuthReturn = (): boolean => pending !== null;

/** The sign-in's answer, once (null when there is none). */
export function pendingAuthReturn(): URLSearchParams | null {
	const value = pending;
	pending = null;
	return value;
}

export function authStorage(supabaseUrl: string, win: Pick<Window, 'localStorage'> = window): SupportedStorage {
	const prefix = sessionKey(supabaseUrl);
	const store = () => win.localStorage;
	const allowed = () => armed || store().getItem(prefix) !== null;
	return {
		getItem: (key) => store().getItem(key),
		setItem: (key, value) => {
			if (allowed()) store().setItem(key, value);
		},
		removeItem: (key) => store().removeItem(key),
	};
}

/** For tests: back to the state of a new page. */
export function disarm(): void {
	armed = false;
	pending = null;
}
