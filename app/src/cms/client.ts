// The app's one CMS client: the config, the shell and the page cache, set up once at boot. Views, auth
// and live updates reach it through cms() and getSupabase() instead of passing it down.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Config } from '@/boot/config';
import { sessionKey } from '@/boot/start';
import type { Shell } from './contract';
import { createPages, type Pages } from './pages';
import { loadShell } from './shell';

export type Cms = {
	config: Config;
	pages: Pages;
	/** the shell now (menus, languages, theme) */
	shell(): Shell;
	/** fetches the shell again (live updates: a menu or a setting changed); subscribers re-render */
	reloadShell(): Promise<Shell>;
	subscribeShell(listener: () => void): () => void;
};

let current: Cms | undefined;
let supabase: Promise<SupabaseClient> | undefined;

export function initCms(config: Config, shell: Shell, pages: Pages = createPages(config)): Cms {
	let value = shell;
	const listeners = new Set<() => void>();
	current = {
		config,
		pages,
		shell: () => value,
		async reloadShell() {
			const next = await loadShell(config);
			if (JSON.stringify(next) !== JSON.stringify(value)) {
				value = next;
				for (const listener of listeners) listener();
			}
			return value;
		},
		subscribeShell(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
	supabase = undefined;
	return current;
}

export function cms(): Cms {
	if (!current) throw new Error('The CMS client is not set up yet (initCms runs at boot)');
	return current;
}

/**
 * supabase-js (auth, realtime, storage) for the parts that need the full client: sign-in, live updates,
 * media signing. A dynamic import, so it is its own chunk and never in the first page's JavaScript;
 * created once. It stores a session only after someone signs in (src/auth/storage.ts).
 */
export function getSupabase(): Promise<SupabaseClient> {
	const { config } = cms();
	supabase ??= Promise.all([import('@supabase/supabase-js'), import('@/auth/storage')]).then(([{ createClient }, { authStorage }]) =>
		// the boot script reads the session supabase-js stores here (src/boot/start.ts, sessionKey); the
		// storage writes nothing before someone signs in (src/auth/storage.ts)
		createClient(config.supabaseUrl, config.key, {
			auth: { persistSession: true, autoRefreshToken: true, storageKey: sessionKey(config.supabaseUrl), storage: authStorage(config.supabaseUrl) },
		}),
	);
	return supabase;
}
