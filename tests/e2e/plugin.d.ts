import type OsbaseCmsPlugin from '../../src/main';

declare module 'wdio-obsidian-service' {
	interface InstalledPlugins {
		osbaseCms: OsbaseCmsPlugin;
	}
}
