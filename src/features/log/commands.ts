/** The Log tab: its view, the command Open log, and the status bar counter of new warnings and errors. */
import { Platform } from 'obsidian';
import type SupabaseCmsPlugin from '../../main';
import { action } from '../../ui/action';
import { LOG_VIEW, LogView } from '../../ui/views/log';

/** Opens the Log tab in the right sidebar, reusing the one that is there. */
export async function openLog(plugin: SupabaseCmsPlugin): Promise<void> {
	await plugin.app.workspace.ensureSideLeaf(LOG_VIEW, 'right', { active: true, reveal: true });
	plugin.logs.book.seen();
}

/** The counter text, or '' when there is nothing new. */
export function counterText(unseen: number): string {
	return unseen === 0 ? '' : `CMS: ${unseen} ⚠`;
}

export function registerLog(plugin: SupabaseCmsPlugin): void {
	plugin.registerView(LOG_VIEW, (leaf) => new LogView(leaf, plugin.logs.book, plugin.manifest.name));
	plugin.addCommand({ id: 'open-log', name: 'Open log', callback: action('log', 'Open log', () => openLog(plugin)) });
	// mobile has no status bar: the tab is opened with the command there
	if (Platform.isMobile) return;
	const item = plugin.addStatusBarItem();
	item.addClass('supabase-cms-log-counter', 'mod-clickable');
	const update = () => {
		const n = plugin.logs.book.unseen;
		item.setText(counterText(n));
		item.setAttr('aria-label', n === 1 ? '1 new warning or error in the CMS log' : `${n} new warnings or errors in the CMS log`);
		item.toggle(n > 0);
	};
	plugin.registerDomEvent(item, 'click', action('log', 'Open log', () => openLog(plugin)));
	plugin.register(plugin.logs.book.listen(update));
	update();
}
