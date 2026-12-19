/**
 * Obsidian internals without a public API, each guarded like src/jump.ts: a changed Obsidian
 * version degrades to "not available" instead of throwing. Checked against Obsidian 1.15.1.
 *  - `app.plugins.manifests` / `app.plugins.enabledPlugins`: which community plugins exist and run.
 *  - `app.metadataTypeManager.setType(name, type)`: the property type shown in the properties
 *    editor (stored in `.obsidian/types.json`); there is no public API to set it.
 *  - `app.plugins.plugins['folder-notes'].settings`: Folder notes (1.8.29) has no API; its
 *    `folderNoteName` and `storageLocation` say whether its folder notes are our start pages.
 */
import type { App } from 'obsidian';

interface PluginsRegistry {
	manifests?: Record<string, { version?: string }>;
	enabledPlugins?: Set<string>;
}

export interface PluginState {
	installed: boolean;
	enabled: boolean;
	version: string | null;
}

export function pluginState(app: App, id: string): PluginState {
	const registry = (app as unknown as { plugins?: PluginsRegistry }).plugins;
	const manifest = registry?.manifests?.[id];
	const enabled = registry?.enabledPlugins instanceof Set ? registry.enabledPlugins.has(id) : false;
	return { installed: manifest !== undefined, enabled, version: typeof manifest?.version === 'string' ? manifest.version : null };
}

/**
 * Whether Folder notes, if it runs, names and places folder notes the way the CMS reads them: a note
 * named exactly like its folder, inside it. Returns the settings that differ, or null if it does not run.
 */
export function folderNotesMismatch(app: App): string[] | null {
	const plugin = (app as unknown as { plugins?: { plugins?: Record<string, { settings?: Record<string, unknown> }> } }).plugins?.plugins?.['folder-notes'];
	const settings = plugin?.settings;
	if (settings === undefined) return null;
	const wrong: string[] = [];
	if (settings['folderNoteName'] !== '{{folder_name}}') wrong.push('Folder note name template must be {{folder_name}}');
	if (settings['storageLocation'] !== 'insideFolder') wrong.push('Storage location must be Inside the folder');
	return wrong;
}

/** Sets the type of each property; returns how many were set, or null if the API is missing. */
export function setPropertyTypes(app: App, types: ReadonlyArray<readonly [string, string]>): number | null {
	const manager = (app as unknown as { metadataTypeManager?: { setType?: (name: string, type: string) => unknown } }).metadataTypeManager;
	if (typeof manager?.setType !== 'function') return null;
	for (const [name, type] of types) manager.setType.call(manager, name, type);
	return types.length;
}
