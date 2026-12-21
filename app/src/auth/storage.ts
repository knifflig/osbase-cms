// supabase-js's session storage, held to the privacy rule: nothing is written to localStorage for an
// anonymous visitor. Writes go through only once the reader has started to sign in (arm()), when a
// session is already stored (they signed in earlier), or when the address carried the answer of a
// sign-in link (magic link, password reset, OAuth: takeAuthReturn arms). Reading and removing always work.
// Own code: supabase-js 2.121's `auth.storage` option takes any { getItem, setItem, removeItem }; it has
// no switch of its own that keeps it from writing before a sign-in.
import type { SupportedStorage } from '@supabase/supabase-js';
import { sessionKey } from '@/boot/start';

/** The fragment or query of an address a sign-in link (or OAuth) leads back to. */
export const AUTH_RETURN = /[#&?](access_token|refresh_token|error_description)=/;

let armed = false;
let pending: URLSearchParams | null = null;

/** The reader has started to sign in: their session may be stored from now on. */
export function arm(): void {
	armed = true;
}

/**
 * At boot, before the router reads the address: the answer of a sign-in link (`#access_token=…`, or
 * `#error_description=…`) leaves the fragment and is kept in memory for src/auth/session.ts. In hash mode
 * the fragment is the route, so it must never be read as one (or as an anchor in history mode).
 */
export function takeAuthReturn(win: Pick<Window, 'location' | 'history'>): void {
	const { pathname, search, hash } = win.location;
	if (!AUTH_RETURN.test(hash)) return;
	pending = new URLSearchParams(hash.replace(/^#\/?/, ''));
	arm();
	win.history.replaceState(win.history.state, '', pathname + search);
}

/** Whether a sign-in link's answer waits for supabase-js. */
export const hasAuthReturn = (): boolean => pending !== null;

/** The sign-in link's answer, once (null when there is none). */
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
