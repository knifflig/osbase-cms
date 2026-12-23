/**
 * Autosetup scripts for complementary plugins: each sets another plugin up to work with the CMS. The
 * Other features page shows an Autosetup button on a plugin's row; it is greyed out while the plugin has no
 * script here or is not enabled. A script changes only the settings it names
 * (src/adapters/internals.ts, configurePlugin) and says what it did.
 *
 * To add one: a PluginSetup under the plugin's id (src/core/features.ts). Own code: Obsidian has no
 * way for one plugin to configure another.
 */
import { configurePlugin, folderNotesMismatch } from '../../adapters/internals';
import { BASES_CMS, FOLDER_NOTES, FRONT_MATTER_TITLE } from '../../core/features';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { repairDashboardFile } from '../dashboard/commands';

const log = logger('setup');

export interface PluginSetup {
	/** What the script changes, shown on the plugin's row. */
	desc: string;
	/** Runs it; returns a sentence for the notice. Throws a CmsError. */
	run: (plugin: OsbaseCmsPlugin) => Promise<string>;
}

const on = { enabled: true };

/**
 * Front Matter Title (4.5.0, settings checked in its PluginHelper.createDefaultSettings): the note's
 * `title` property (the CMS's title) everywhere Obsidian shows a note's name. Left off: `alias`
 * (writes aliases into notes) and `noteLink` (rewrites links in notes).
 */
export const FRONT_MATTER_TITLE_SETUP: Record<string, unknown> = {
	templates: { common: { main: 'title' } },
	features: { explorer: on, tab: on, header: on, graph: on, bookmarks: on, search: on, suggest: on, inlineTitle: on, canvas: on, backlink: on, windowFrame: on },
};

/** Folder notes (1.8.29): a folder note named exactly like its folder, inside it (what the CMS reads). */
export const FOLDER_NOTES_SETUP: Record<string, unknown> = {
	folderNoteName: '{{folder_name}}',
	newFolderNoteName: '{{folder_name}}',
	storageLocation: 'insideFolder',
};

export const PLUGIN_SETUPS: Readonly<Record<string, PluginSetup>> = {
	[FRONT_MATTER_TITLE]: {
		desc: "Shows each note's title property instead of its file name in the file explorer, tabs, search, links and graph.",
		run: async (plugin) => {
			await configurePlugin(plugin.app, FRONT_MATTER_TITLE, FRONT_MATTER_TITLE_SETUP, 'Front Matter Title');
			log.info('Set up {plugin}.', { plugin: 'Front Matter Title' });
			return 'Front Matter Title now shows the title property of your notes.';
		},
	},
	[FOLDER_NOTES]: {
		desc: 'Names folder notes like their folder and keeps them inside it, the way multipage posts need them.',
		run: async (plugin) => {
			if (folderNotesMismatch(plugin.app)?.length === 0) return 'Folder notes is already set up.';
			await configurePlugin(plugin.app, FOLDER_NOTES, FOLDER_NOTES_SETUP, 'Folder notes');
			log.info('Set up {plugin}.', { plugin: 'Folder notes' });
			return 'Folder notes now names folder notes like their folder.';
		},
	},
	[BASES_CMS]: {
		desc: 'Shows the views of the dashboard, CMS.base, as cards. Your own changes to it stay.',
		run: (plugin) => repairDashboardFile(plugin),
	},
};

export function pluginSetup(id: string): PluginSetup | null {
	return PLUGIN_SETUPS[id] ?? null;
}
