/** "Check this note" and "Check all content". */
import type SupabaseCmsPlugin from '../../main';
import { action } from '../../ui/action';
import { checkAll, checkNote } from './check';
import { FindingsModal } from './findings-modal';

export function registerCheckCommands(plugin: SupabaseCmsPlugin): void {
	const { app } = plugin;
	plugin.addCommand({
		id: 'check-note',
		name: 'Check this note',
		checkCallback: (checking) => {
			const file = app.workspace.getActiveFile();
			if (file === null || file.extension !== 'md') return false;
			if (!checking) action('check', 'Check this note', () => new FindingsModal(app, `Check: ${file.basename}`, checkNote(app, file, plugin.settings)).open())();
			return true;
		},
	});
	plugin.addCommand({
		id: 'check-all',
		name: 'Check all content',
		callback: action('check', 'Check all content', () => new FindingsModal(app, 'Check: all content', checkAll(app, plugin.settings)).open()),
	});
}
