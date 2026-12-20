/** Commands that add content bases and collections and create the configured folders. */
import { Notice } from 'obsidian';
import { action, runAction } from '../../ui/action';
import { NameModal } from '../../ui/modals/name';
import type SupabaseCmsPlugin from '../../main';
import { addCollection, addContentBase, createMissingFolders } from './manage';

export const BASE_HINT = 'Also the name of its folder and the first part of its addresses.';
export const COLLECTION_HINT = 'Also the name of its folder. Its entries are the notes in that folder.';

export function registerStructureCommands(plugin: SupabaseCmsPlugin): void {
	const { app } = plugin;
	plugin.addCommand({
		id: 'create-content-base',
		name: 'Create content base',
		callback: () =>
			new NameModal(app, 'New content base', BASE_HINT, plugin.settings.content.bases.map((b) => b.name), (name) => {
				void runAction('structure', 'Create content base', async () => {
					await addContentBase(plugin, name);
					new Notice(`Content base ${name} created.`);
				});
			}).open(),
	});
	plugin.addCommand({
		id: 'create-collection',
		name: 'Create collection',
		callback: () =>
			new NameModal(app, 'New collection', COLLECTION_HINT, plugin.settings.collections.items.map((c) => c.name), (name) => {
				void runAction('structure', 'Create collection', async () => {
					await addCollection(plugin, name);
					new Notice(`Collection ${name} created.`);
				});
			}).open(),
	});
	plugin.addCommand({
		id: 'create-missing-folders',
		name: 'Create missing folders',
		callback: action('structure', 'Create missing folders', async () => new Notice(await createMissingFolders(plugin))),
	});
}
