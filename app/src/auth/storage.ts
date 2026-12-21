// supabase-js's session storage, held to the privacy rule: nothing is written to localStorage for an
// anonymous visitor. Writes go through only once the reader has started to sign in (arm()), when a
// session is already stored (they signed in earlier), or when the address carries the answer of a
// sign-in link (magic link, password reset, OAuth). Reading and removing always work.
// Own code: supabase-js 2.121's `auth.storage` option takes any { getItem, setItem, removeItem }; it has
// no switch of its own that keeps it from writing before a sign-in.
import type { SupportedStorage } from '@supabase/supabase-js';
import { sessionKey } from '@/boot/start';

/** The fragment or query of an address a sign-in link (or OAuth) leads back to. */
export const AUTH_RETURN = /[#&?](access_token|refresh_token|error_description)=/;

let armed = false;

/** The reader has started to sign in: their session may be stored from now on. */
export function arm(): void {
	armed = true;
}

export function authStorage(supabaseUrl: string, win: Pick<Window, 'localStorage' | 'location'> = window): SupportedStorage {
	const prefix = sessionKey(supabaseUrl);
	const store = () => win.localStorage;
	const allowed = () => armed || AUTH_RETURN.test(win.location.href) || store().getItem(prefix) !== null;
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
}
