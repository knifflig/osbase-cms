import type SupabaseCmsPlugin from '../../src/main';

declare module 'wdio-obsidian-service' {
	interface InstalledPlugins {
		supabaseCms: SupabaseCmsPlugin;
	}
}
