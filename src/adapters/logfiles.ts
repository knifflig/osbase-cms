/**
 * Files in the plugin's own folder (`<config folder>/plugins/supabase-cms/logs`), through the vault's
 * DataAdapter: the config folder is not part of the vault's file index, so `app.vault` does not see
 * them. Only this folder is touched.
 */
import type { App } from 'obsidian';
import type { LogIO } from '../log/sinks/file';

export function vaultLogIO(app: App): LogIO {
	const a = app.vault.adapter;
	return {
		exists: (path) => a.exists(path),
		mkdir: (path) => a.mkdir(path),
		append: (path, text) => a.append(path, text),
		size: async (path) => (await a.stat(path))?.size ?? 0,
		list: async (dir) => ((await a.exists(dir)) ? (await a.list(dir)).files : []),
		remove: (path) => a.remove(path),
	};
}

/** This device's id for log records and file names: random, kept in the vault's local storage (not synced). */
export function deviceId(app: App): string {
	const key = 'supabase-cms-device';
	const stored: unknown = app.loadLocalStorage(key);
	if (typeof stored === 'string' && /^[a-z0-9]{8}$/.test(stored)) return stored;
	const id = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
	app.saveLocalStorage(key, id);
	return id;
}
