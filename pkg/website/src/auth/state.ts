// Who reads the site: nobody signed in, or a reader with a session supabase-js stored after they signed
// in. Read from storage when first asked (reading stores nothing); src/auth/session.ts keeps it current
// once supabase-js runs. Small on purpose: the header's button reads it on the first page.
import { sessionKey } from '@/boot/start';

export type Reader = { email: string | null };

/** `error` of a sign-in link opened in a browser that did not ask for it (src/auth/storage.ts takeAuthReturn); the form says so in words. */
export const OTHER_BROWSER = 'cms:other-browser';
/** recovery: a password reset link came back (new-password form); error: a sign-in that failed on its way back */
type State = { reader: Reader | null; recovery: boolean; error: string | null };

let state: State | undefined;
const listeners = new Set<() => void>();

/** The reader of a stored session (its refresh token keeps it alive even when the access token expired). */
export function storedReader(supabaseUrl: string, storage: () => Pick<Storage, 'getItem'> = () => window.localStorage): Reader | null {
	try {
		const session = JSON.parse(storage().getItem(sessionKey(supabaseUrl)) ?? 'null') as { refresh_token?: unknown; user?: { email?: unknown } } | null;
		if (typeof session?.refresh_token !== 'string') return null;
		const email = session.user?.email;
		return { email: typeof email === 'string' ? email : null };
	} catch {
		// storage blocked or not JSON: nobody is signed in on this device
		return null;
	}
}

export const auth = {
	/** The state now; `init` reads the stored session the first time. */
	get: (init: () => Reader | null): State => {
		state ??= { reader: init(), recovery: false, error: null };
		return state;
	},
	set(next: Partial<State>): void {
		state = { reader: null, recovery: false, error: null, ...state, ...next };
		for (const listener of listeners) listener();
	},
	subscribe: (listener: () => void): (() => void) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
};
