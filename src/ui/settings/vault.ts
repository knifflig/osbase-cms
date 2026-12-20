/** Settings rows about the vault and the database: Jump's state, vault actions, optional plugins, SQL. */
import { Notice, type SettingDefinitionItem } from 'obsidian';
import { folderNotesMismatch, pluginState } from '../../adapters/internals';
import { getJumpStatus } from '../../adapters/jump';
import { registerSiteSql } from '../../core/sql/register';
import { REMOVAL_SQL, SETUP_SQL } from '../../core/sql/bundle';
import { createDashboard } from '../../features/dashboard/commands';
import { copySql, setTypes } from '../../features/setup/setup';
import { createMissingFolders } from '../../features/structure/manage';
import { action } from '../action';
import type { SupabaseCmsSettingTab } from './tab';

/** Community plugins that work on the same properties: id, name, what they add. */
const OPTIONAL: ReadonlyArray<readonly [string, string, string]> = [
	['pretty-properties', 'Pretty Properties', 'Shows cover, banner and icon in the note.'],
	['obsidian-front-matter-title-plugin', 'Front Matter Title', 'Shows title instead of the file name.'],
	['breadcrumbs', 'Breadcrumbs', 'Shows up, next and prev as trail and chapter navigation.'],
	['bases-cms', 'Bases CMS', 'Shows the dashboard as cards with bulk publish.'],
	['folder-notes', 'Folder notes', 'Opens the start page of a multipage post when you click its folder.'],
];

export function syncRow(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	const jump = getJumpStatus(tab.app);
	const status = !jump.enabled
		? 'Not found. Install and set up SupaBase Jump first.'
		: jump.vaultId === null
			? 'Enabled, but it has no vault ID yet. Finish its setup first.'
			: jump.syncConfig === false
				? `Connected vault: ${jump.vaultId}. Turn on "Sync settings, themes and plugins" in SupaBase Jump: the database reads these settings from there.`
				: `Connected vault: ${jump.vaultId}`;
	return { name: 'Sync plugin', desc: status };
}

export function vaultGroup(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	const plugin = tab.plugin;
	return {
		type: 'group',
		heading: 'Vault',
		items: [
			{ name: 'Create dashboard', desc: 'CMS.base at the vault root, with a view per content base and collection, pages, drafts and scheduled notes.', action: action('dashboard', 'Create dashboard', () => createDashboard(plugin)) },
			{ name: 'Set property types', desc: 'Shows dates, checkboxes, lists and numbers with the right editor in the properties view, your own properties included.', action: action('setup', 'Set property types', () => setTypes(plugin)) },
			{
				name: 'Create missing folders',
				desc: "Creates every folder these settings name (with a folder per menu), each language's home page if its Home page setting still links the default note and it does not exist, and the draft footer pages when the footer folder is new.",
				action: action('structure', 'Create missing folders', async () => new Notice(await createMissingFolders(plugin))),
			},
		],
	};
}

export function optionalGroup(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	return {
		type: 'group',
		heading: 'Optional plugins',
		items: OPTIONAL.map(([id, name, adds]) => {
			const state = pluginState(tab.app, id);
			const wrong = id === 'folder-notes' && state.enabled ? (folderNotesMismatch(tab.app) ?? []) : [];
			const status = `${state.enabled ? 'Enabled' : state.installed ? 'Installed, not enabled' : 'Not installed'}. ${adds}`;
			return {
				name,
				desc: wrong.length === 0 ? status : `${status} Change its settings: ${wrong.join('; ')}.`,
				status: wrong.length === 0 ? null : ('warning' as const),
			};
		}),
	};
}

export function databaseGroup(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	return {
		type: 'group',
		heading: 'Database',
		items: [
			{ name: 'Copy setup SQL', desc: 'Step 1: creates the content model. Safe to run again after an update.', action: action('setup', 'Copy setup SQL', () => copySql(SETUP_SQL, 'setup SQL')) },
			{
				name: 'Copy registration SQL',
				desc: 'Step 2: makes this vault a site. The database then reads these settings.',
				disabled: () => getJumpStatus(tab.app).vaultId === null,
				action: action('setup', 'Copy registration SQL', async () => {
					const vaultId = getJumpStatus(tab.app).vaultId;
					if (vaultId !== null) await copySql(registerSiteSql(vaultId), 'registration SQL');
				}),
			},
			{ name: 'Copy removal SQL', desc: 'Deletes the content model from the database. Your synced notes stay untouched.', action: action('setup', 'Copy removal SQL', () => copySql(REMOVAL_SQL, 'removal SQL')) },
		],
	};
}
