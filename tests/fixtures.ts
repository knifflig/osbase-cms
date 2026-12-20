/**
 * Shared fixtures for the integration tests, pytest-style: `test` gives each test a fresh in-memory
 * app, a loaded plugin (settings, logging and commands as in Obsidian) and helpers to run commands and
 * read the log. Use: `import { test, expect } from '../fixtures'` then `test('…', async ({ plugin }) => …)`.
 */
import { test as base, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/settings/defaults';
import type { CmsSettings } from '../src/core/settings/types';
import type { FileRecord } from '../src/log/record';
import SupabaseCmsPlugin from '../src/main';
import { type Command, MockApp, Modal } from './mocks/obsidian';

export const MANIFEST = { id: 'supabase-cms', name: 'SupaBase CMS', version: '1.0.0', dir: '.obsidian/plugins/supabase-cms' };

export interface Fixtures {
	app: MockApp;
	/** Stored data.json before load; null = first run. Override with test.scoped or by setting it before `plugin`. */
	stored: Partial<CmsSettings> | null;
	plugin: SupabaseCmsPlugin;
	/** Runs a command by id the way the palette does (checkCallback with checking false). */
	run: (id: string) => Promise<void>;
	/** The records written to the log file so far (flushes first). */
	fileLog: () => Promise<FileRecord[]>;
	/** The last opened modal of a class. */
	lastModal: <T>(cls: abstract new (...args: never[]) => T) => T;
}

/** A modal of the plugin as the mock builds it: title, open state, content element. */
export function mocked(m: unknown): Modal {
	return m as Modal;
}

/** Lets pending promises (fire-and-forget actions) settle. */
export async function settle(): Promise<void> {
	for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
}

export const test = base.extend<Fixtures>({
	app: async ({}, use) => {
		await use(new MockApp());
	},
	stored: [structuredClone(DEFAULT_SETTINGS) as Partial<CmsSettings> | null, { injected: true }],
	plugin: async ({ app, stored }, use) => {
		const plugin = new SupabaseCmsPlugin(app as never, MANIFEST as never);
		(plugin as unknown as { data: unknown }).data = stored;
		await plugin.onload();
		await settle();
		await use(plugin);
		plugin.unload();
		await settle();
	},
	run: async ({ plugin }, use) => {
		await use(async (id: string) => {
			const c = (plugin as unknown as { commands: Map<string, Command> }).commands.get(`${id}`);
			if (c === undefined) throw new Error(`no command ${id}`);
			if (c.callback !== undefined) c.callback();
			else if (c.checkCallback?.(false) === false) throw new Error(`command ${id} is not available`);
			await settle();
		});
	},
	fileLog: async ({ plugin, app }, use) => {
		await use(async () => {
			await plugin.logs.file.flush();
			return [...app.vault.adapter.files.entries()]
				.filter(([p]) => p.startsWith(`${MANIFEST.dir}/logs/`))
				.flatMap(([, text]) => text.split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as FileRecord));
		});
	},
	lastModal: async ({}, use) => {
		await use(<T>(cls: abstract new (...args: never[]) => T): T => {
			const m = [...Modal.opened].reverse().find((x) => x instanceof (cls as unknown as typeof Modal));
			if (m === undefined) throw new Error(`no ${cls.name} opened`);
			return m as T;
		});
	},
});

export { expect };
