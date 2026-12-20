/** Commands and menu items that create notes. */
import type { TFile } from 'obsidian';
import { isAttachment, openFile } from '../../adapters/vault';
import { homeFolder } from '../../core/location/folders';
import { noteTargets } from '../../core/location/targets';
import type SupabaseCmsPlugin from '../../main';
import { action, runAction } from '../../ui/action';
import { TargetModal } from '../../ui/modals/target';
import { TitleModal } from '../../ui/modals/title';
import { childPlacement, cmsNote, createChildPage, createMediaNote, createMultipagePost, createNextChapter, createNote } from './create';

export function registerNoteCommands(plugin: SupabaseCmsPlugin): void {
	const { app } = plugin;
	const andOpen = (name: string, create: () => Promise<TFile | null>) =>
		void runAction('notes', name, async () => {
			const file = await create();
			if (file !== null) await openFile(app, file);
		});

	plugin.addCommand({
		id: 'new-note',
		name: 'New note in…',
		callback: () =>
			new TargetModal(app, noteTargets(plugin.settings), (t) => {
				const folder = t.folder;
				if (folder === null) return;
				new TitleModal(app, `New note in ${t.label.toLowerCase()}`, (title) => andOpen('New note', () => createNote(plugin, folder, title, () => ({})))).open();
			}).open(),
	});
	plugin.addCommand({
		id: 'new-multipage-post',
		name: 'New multipage post in…',
		// only with the feature Multipage content
		checkCallback: (checking) => {
			if (!plugin.settings.features.multipage) return false;
			if (!checking) {
				new TargetModal(app, noteTargets(plugin.settings).filter((t) => t.area === 'content'), (t) => {
					const base = homeFolder(plugin.settings, 'content', t.name);
					if (base === null) return;
					new TitleModal(app, `New multipage post in ${t.label.toLowerCase()}`, (title) => andOpen('New multipage post', () => createMultipagePost(plugin, base, title))).open();
				}).open();
			}
			return true;
		},
	});
	plugin.addCommand({
		id: 'new-child-page',
		name: 'New page below this one',
		checkCallback: (checking) => {
			const parent = cmsNote(plugin, app.workspace.getActiveFile());
			if (parent === null || childPlacement(plugin, parent) === null) return false;
			if (!checking) new TitleModal(app, 'New page below this one', (title) => andOpen('New page below this one', () => createChildPage(plugin, parent, title))).open();
			return true;
		},
	});
	plugin.addCommand({
		id: 'new-next-chapter',
		name: 'New chapter after this one',
		checkCallback: (checking) => {
			const current = cmsNote(plugin, app.workspace.getActiveFile());
			if (!plugin.settings.features.multipage || current === null || (current.kind !== 'page' && current.kind !== 'content')) return false;
			if (!checking) new TitleModal(app, 'New chapter after this one', (title) => andOpen('New chapter after this one', () => createNextChapter(plugin, current, title))).open();
			return true;
		},
	});
	plugin.addCommand({
		id: 'new-media-note',
		name: 'Describe this attachment (media note)',
		checkCallback: (checking) => {
			const file = app.workspace.getActiveFile();
			if (!isAttachment(file)) return false;
			if (!checking) andOpen('Describe this attachment', () => createMediaNote(plugin, file));
			return true;
		},
	});
	plugin.registerEvent(
		app.workspace.on('file-menu', (menu, file) => {
			if (!isAttachment(file)) return;
			menu.addItem((item) =>
				item
					.setTitle('Describe in a media note')
					.setIcon('image')
					.onClick(action('notes', 'Describe in a media note', async () => openFile(app, await createMediaNote(plugin, file)))),
			);
		}),
	);
}
