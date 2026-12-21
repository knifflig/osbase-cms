/**
 * Obsidian's core plugin Web viewer (id `webviewer`, desktop since 1.8, mobile since 1.15.1): the
 * website preview opens in one of its tabs. Obsidian has no typed API for it; checked against 1.15.1:
 *  - `app.internalPlugins.getPluginById('webviewer')?.enabled`: whether the core plugin is on (internal);
 *  - `leaf.setViewState({ type: 'webviewer', state: { url, navigate: true } })`: opens a URL (the
 *    forum-documented way; public calls, only the view type and its state are unofficial);
 *  - `view.getState().url`: the page a Web viewer tab shows.
 * Guarded like ./jump.ts: when the internal registry is missing the state is "unknown" and the open
 * is tried; a leaf that does not become a Web viewer is closed again and reported as "off".
 */
import type { App, WorkspaceLeaf } from 'obsidian';
import { WebsiteSetupError } from '../core/errors';

export const WEBVIEWER = 'webviewer';

export type WebviewerState = 'on' | 'off' | 'unknown';

export function webviewerState(app: App): WebviewerState {
	const registry = (app as unknown as { internalPlugins?: { getPluginById?: (id: string) => unknown } }).internalPlugins;
	if (typeof registry?.getPluginById !== 'function') return 'unknown';
	const plugin = registry.getPluginById.call(registry, WEBVIEWER) as { enabled?: unknown } | null | undefined;
	if (plugin === null || plugin === undefined) return 'off';
	return typeof plugin.enabled === 'boolean' ? (plugin.enabled ? 'on' : 'off') : 'unknown';
}

/** The URL a Web viewer tab shows; null if the leaf is no Web viewer or doesn't say. */
export function webviewerUrl(leaf: WorkspaceLeaf): string | null {
	if (leaf.view.getViewType() !== WEBVIEWER) return null;
	const url = (leaf.view.getState() as { url?: unknown }).url;
	return typeof url === 'string' ? url : null;
}

/**
 * Shows `url` in Web viewer: brings forward a tab already showing a page of `origin`, else opens a new
 * tab. Throws WebsiteSetupError('webviewer') when the core plugin is off.
 */
export async function openInWebviewer(app: App, url: string, origin: string): Promise<WorkspaceLeaf> {
	if (webviewerState(app) === 'off') throw new WebsiteSetupError('webviewer');
	const open = app.workspace.getLeavesOfType(WEBVIEWER).find((l) => webviewerUrl(l)?.startsWith(`${origin}/`) === true);
	if (open !== undefined) {
		await app.workspace.revealLeaf(open);
		return open;
	}
	const leaf = app.workspace.getLeaf('tab');
	await leaf.setViewState({ type: WEBVIEWER, state: { url, navigate: true }, active: true });
	if (leaf.view.getViewType() !== WEBVIEWER) {
		leaf.detach();
		throw new WebsiteSetupError('webviewer');
	}
	return leaf;
}
