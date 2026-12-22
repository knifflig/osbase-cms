// supabase-js's session storage, held to the privacy rule: nothing is written to localStorage for an
// anonymous visitor. Writes go through only once the reader has started to sign in (arm(): the PKCE code
// verifier, then the session), when the address brings back a sign-in this browser started (its code
// verifier is stored), or when a session is already stored. Reading and removing always work.
// Own code: supabase-js 2.121's `auth.storage` option takes any { getItem, setItem, removeItem }; it has
// no switch of its own that keeps it from writing before a sign-in.
import type { SupportedStorage } from '@supabase/supabase-js';
import { sessionKey } from '@/boot/start';
import { auth, OTHER_BROWSER } from './state';

let armed = false;

/**
 * The browser's localStorage, or null where it is blocked: a sandboxed frame without allow-same-origin
 * (an opaque origin, such as the plugin's preview on mobile) and some privacy modes throw a SecurityError
 * on any access. There the app reads anonymously (or with the preview's lent token) and stores nothing.
 */
export function localStore(win: Pick<Window, 'localStorage'> = window): Storage | null {
	try {
		return win.localStorage;
	} catch {
		// blocked storage: nothing stored, nothing read
		return null;
	}
}

/** Runs a storage call; a blocked or failing storage gives `fallback`. */
function guarded<T>(win: Pick<Window, 'localStorage'>, call: (store: Storage) => T, fallback: T): T {
	const store = localStore(win);
	if (!store) return fallback;
	try {
		return call(store);
	} catch {
		// a storage that refuses (blocked, full): as if empty
		return fallback;
	}
}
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

/** Supabase Auth's PKCE codes are UUIDs (auth's flow state: uuid.NewV4). */
const AUTH_CODE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * At boot, before the router reads the address (src/app/init.ts): the answer of a sign-in (magic link,
 * password reset, OAuth: `?code=…` with PKCE, or `?error_description=…`) leaves the address and is kept in
 * memory for src/auth/session.ts. A `code` counts only when this browser started that sign-in (its code
 * verifier is stored), so a page's own `?code=` stays. A sign-in link opened in another browser (or after
 * the verifier was cleared) cannot complete: when the code still looks like Supabase's (a UUID, or with
 * auth-js's `sb_flow_id` beside it) it leaves the address too and the sign-in form says to open the link
 * in the browser that asked for it. A page's own `?code=` that is neither stays, and nothing is said:
 * supabase-js adds `sb_flow_id` only with an experimental option this app leaves off, so the UUID is the
 * mark that is there. Old implicit-flow links (`#access_token=…`) are
 * removed and answered with an error: their tokens are never used, and in hash mode the fragment is the
 * route, so it must not be read as one.
 */
export function takeAuthReturn(win: Pick<Window, 'location' | 'history' | 'localStorage'>, supabaseUrl: string): void {
	const url = new URL(win.location.href);
	const query = url.searchParams;
	let found: URLSearchParams | null = null;
	const started = () => [verifierKey(supabaseUrl, query.get('sb_flow_id')), verifierKey(supabaseUrl)].some((key) => guarded(win, (store) => store.getItem(key) !== null, false));
	const code = query.get('code');
	if (code !== null && !started() && (AUTH_CODE.test(code) || query.has('sb_flow_id'))) {
		query.delete('code');
		query.delete('sb_flow_id');
		win.history.replaceState(win.history.state, '', url.href);
		auth.set({ error: OTHER_BROWSER });
		return;
	}
	if (query.has('error_description') || (code !== null && started())) {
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
	win.history.replaceState(win.history.state, '', url.href);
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
	const allowed = () => armed || guarded(win, (store) => store.getItem(prefix) !== null, false);
	return {
		getItem: (key) => guarded(win, (store) => store.getItem(key), null),
		setItem: (key, value) => {
			if (allowed()) guarded(win, (store) => store.setItem(key, value), undefined);
		},
		removeItem: (key) => guarded(win, (store) => store.removeItem(key), undefined),
	};
}

/** For tests: back to the state of a new page. */
export function disarm(): void {
	armed = false;
	pending = null;
}
