/**
 * Obsidian internals without a public API, each guarded like ./jump.ts: a changed Obsidian
 * version degrades to "not available" instead of throwing. Checked against Obsidian 1.15.1.
 *  - `app.plugins.manifests` / `app.plugins.enabledPlugins` / `app.plugins.plugins`: which community
 *    plugins are installed, turned on and running.
 *  - `app.metadataTypeManager.setType(name, type)`: the property type shown in the properties
 *    editor (stored in `.obsidian/types.json`); there is no public API to set it.
 *  - `app.plugins.plugins['folder-notes'].settings`: Folder notes (1.8.29) has no API; its
 *    `folderNoteName` and `storageLocation` say whether its folder notes are our start pages.
 *  - `app.commands.commands`: the registered commands, to list a plugin's own.
 *  - `obsidian://show-plugin?id=<id>`: Obsidian's own page of a community plugin (the link
 *    community.obsidian.md uses for "Open in Obsidian"); there is no API call that opens it.
 *  - `app.plugins.disablePlugin(id)` / `enablePlugin(id)`: reload another plugin after its settings
 *    changed (its own public loadData/saveData write them), so it reads them again.
 *  - `leaf.updateHeader()`: redraws a tab title (updateLeafHeader).
 *  - `view.titleEl`: the title in a view's header (ItemView sets it to getDisplayText() once, on load);
 *    setViewHeaderTitle gives it a text of its own, apart from the tab's.
 *  - `app.plugins.enablePluginAndSave(id)`: turns a plugin on and keeps it on, as the switch in
 *    Settings → Community plugins does (the setup helper's "Turn on").
 *  - `app.setting.open()` / `app.setting.openTabById(id)`: opens the settings at a plugin's tab.
 *  - `leaf.history.backHistory`: the states a tab can go back to; a tab Obsidian has just made has none.
 *  - `leaf.parent.children`: the tabs of a tab group, to put a new tab right after one of them.
 */
import type { App, View, WorkspaceLeaf } from 'obsidian';
import { InternalApiError, PluginEnableError, PluginSetupError } from '../core/errors';

interface PluginsRegistry {
	manifests?: Record<string, { version?: string; name?: string }>;
	enabledPlugins?: Set<string>;
	plugins?: Record<string, unknown>;
	disablePlugin?: (id: string) => Promise<unknown>;
	enablePlugin?: (id: string) => Promise<unknown>;
	enablePluginAndSave?: (id: string) => Promise<unknown>;
}

function registryOf(app: App): PluginsRegistry | undefined {
	return (app as unknown as { plugins?: PluginsRegistry }).plugins;
}

export interface PluginState {
	installed: boolean;
	enabled: boolean;
	version: string | null;
}

export function pluginState(app: App, id: string): PluginState {
	const registry = registryOf(app);
	const manifest = registry?.manifests?.[id];
	// enabled: turned on and running (disablePlugin unloads a plugin but leaves it in enabledPlugins)
	const enabled = registry?.enabledPlugins instanceof Set && registry.enabledPlugins.has(id) && registry.plugins?.[id] !== undefined;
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

/** Opens Obsidian's page of a community plugin, where the user installs or enables it. */
export function openPluginPage(id: string): void {
	window.open(`obsidian://show-plugin?id=${encodeURIComponent(id)}`);
}

export type PluginLamp = 'badge-plus' | 'badge' | 'badge-check';

/** The icon of a plugin's state: not installed, installed but not enabled, enabled. */
export function lampOf(state: PluginState): PluginLamp {
	return state.enabled ? 'badge-check' : state.installed ? 'badge' : 'badge-plus';
}

/** The names of a plugin's commands, sorted; empty if the registry is not there. */
export function pluginCommands(app: App, pluginId: string): string[] {
	const commands = (app as unknown as { commands?: { commands?: Record<string, { id?: string; name?: string }> } }).commands?.commands ?? {};
	return Object.values(commands)
		.filter((c) => typeof c.id === 'string' && c.id.startsWith(`${pluginId}:`) && typeof c.name === 'string')
		.map((c) => (c.name ?? '').replace(/^[^:]*:\s*/, ''))
		.sort((a, b) => a.localeCompare(b));
}

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** `base` with `patch` merged in: objects merge key by key, anything else in the patch replaces. */
export function deepMerge(base: unknown, patch: Json): Json {
	const out: Json = isObject(base) ? { ...base } : {};
	for (const [k, v] of Object.entries(patch)) out[k] = isObject(v) ? deepMerge(out[k], v) : v;
	return out;
}

/**
 * Changes another plugin's settings: merges `patch` into what its own loadData() returns, saves it with
 * its saveData(), and reloads the plugin so it reads them. The plugin must be enabled.
 * Throws PluginSetupError.
 */
export async function configurePlugin(app: App, id: string, patch: Json, shownName?: string): Promise<void> {
	const registry = registryOf(app);
	const plugin = registry?.plugins?.[id] as { loadData?: () => Promise<unknown>; saveData?: (d: unknown) => Promise<void> } | undefined;
	const name = shownName ?? registry?.manifests?.[id]?.name ?? id;
	if (typeof plugin?.loadData !== 'function' || typeof plugin.saveData !== 'function' || typeof registry?.disablePlugin !== 'function' || typeof registry.enablePlugin !== 'function') {
		throw new PluginSetupError(name);
	}
	try {
		await plugin.saveData(deepMerge(await plugin.loadData(), patch));
		await registry.disablePlugin.call(registry, id);
		await registry.enablePlugin.call(registry, id);
	} catch (e) {
		throw new PluginSetupError(name, e);
	}
}

/**
 * Redraws a tab's title after its view's getDisplayText changed: `WorkspaceLeaf.updateHeader()`
 * (internal, checked in 1.13.4 and 1.15.1). Missing: the title updates at the next layout change.
 */
export function updateLeafHeader(leaf: WorkspaceLeaf): void {
	const update = (leaf as unknown as { updateHeader?: unknown }).updateHeader;
	if (typeof update === 'function') update.call(leaf);
}

/**
 * Whether a tab has nothing to go back to (`leaf.history.backHistory` empty, internal, checked in
 * 1.15.1): a tab Obsidian has just made for a file has none. False when this Obsidian has no history.
 */
export function hasNoBackHistory(leaf: WorkspaceLeaf): boolean {
	const back = (leaf as unknown as { history?: { backHistory?: unknown } }).history?.backHistory;
	return Array.isArray(back) && back.length === 0;
}

/** A tab's place in its tab group (`leaf.parent.children`, internal, checked in 1.15.1); -1 when unknown. */
export function tabIndex(leaf: WorkspaceLeaf): number {
	const children = (leaf.parent as unknown as { children?: unknown }).children;
	return Array.isArray(children) ? children.indexOf(leaf) : -1;
}

/** Sets the title in a view's header, not the tab's (nothing when this Obsidian has none). */
export function setViewHeaderTitle(view: View, text: string): void {
	const el = (view as unknown as { titleEl?: unknown }).titleEl;
	const set = (el as { setText?: unknown } | null | undefined)?.setText;
	if (typeof set === 'function') (set as (text: string) => void).call(el, text);
}

/** Turns an installed plugin on and keeps it on (as its switch in the settings). Throws PluginEnableError. */
export async function enablePluginAndSave(app: App, id: string, shownName?: string): Promise<void> {
	const registry = registryOf(app);
	const name = shownName ?? registry?.manifests?.[id]?.name ?? id;
	if (typeof registry?.enablePluginAndSave !== 'function') throw new PluginEnableError(name);
	let on: unknown;
	try {
		on = await registry.enablePluginAndSave.call(registry, id);
	} catch (e) {
		throw new PluginEnableError(name, e);
	}
	if (on === false) throw new PluginEnableError(name);
}

/** Opens Obsidian's settings at a plugin's tab. Throws InternalApiError when this Obsidian can't. */
export function openSettingsTab(app: App, id: string): void {
	const setting = (app as unknown as { setting?: { open?: () => void; openTabById?: (id: string) => unknown } }).setting;
	if (typeof setting?.open !== 'function' || typeof setting.openTabById !== 'function') {
		throw new InternalApiError('setting.openTabById', 'Open the settings yourself: Settings, then the plugin in the list on the left.');
	}
	setting.open.call(setting);
	setting.openTabById.call(setting, id);
}
