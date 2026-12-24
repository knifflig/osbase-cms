// supabase-js for this site, made once by getSupabase (src/cms/client.ts): its own chunk with supabase-js,
// the session key the boot script reads (src/boot/start.ts sessionKey) and the storage that writes nothing
// before someone signs in (src/auth/storage.ts), with the PKCE flow, and Realtime's sessionStorage in memory.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Config } from '@/boot/config';
import { sessionKey } from '@/boot/start';
import { borrowedToken, borrowing, onBorrowedToken } from './borrowed';
import { authStorage } from './storage';

/** A Storage in memory: Realtime's transport (phoenix) may note a long-poll fallback in it, never in sessionStorage. */
export function memoryStorage(): Storage {
	const items = new Map<string, string>();
	return {
		get length() {
			return items.size;
		},
		key: (index) => [...items.keys()][index] ?? null,
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, String(value)),
		removeItem: (key) => void items.delete(key),
		clear: () => items.clear(),
	};
}

export function createSupabase(config: Pick<Config, 'supabaseUrl' | 'key'>): SupabaseClient {
	if (borrowing()) {
		// Obsidian's preview lends the editor's token (src/auth/borrowed.ts): supabase-js's `accessToken`
		// option, its way for tokens managed outside; no auth client (supabase.auth throws), so nothing is
		// stored or refreshed. Realtime takes each new token at once.
		const client = createClient(config.supabaseUrl, config.key, {
			accessToken: async () => borrowedToken(),
			realtime: { sessionStorage: memoryStorage() },
		});
		onBorrowedToken(() => void client.realtime.setAuth().catch(() => undefined));
		return client;
	}
	return createClient(config.supabaseUrl, config.key, {
		auth: {
			persistSession: true,
			autoRefreshToken: true,
			storageKey: sessionKey(config.supabaseUrl),
			storage: authStorage(config.supabaseUrl),
			// PKCE: a sign-in comes back as ?code=, which keeps the route in the fragment (hash mode); the
			// app takes it from the address itself at boot (src/auth/storage.ts takeAuthReturn)
			flowType: 'pkce',
			detectSessionInUrl: false,
		},
		// the privacy rule: Realtime keeps its transport notes in memory, not in the visitor's sessionStorage
		realtime: { sessionStorage: memoryStorage() },
	});
}
