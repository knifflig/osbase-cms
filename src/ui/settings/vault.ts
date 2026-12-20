/** Settings rows about the database: SupaBase Jump's state and the SQL to copy. */
import type { SettingDefinitionItem } from 'obsidian';
import { getJumpStatus } from '../../adapters/jump';
import { registerSiteSql } from '../../core/sql/register';
import { REMOVAL_SQL, SETUP_SQL } from '../../core/sql/bundle';
import { copySql } from '../../features/setup/setup';
import { action } from '../action';
import type { SupabaseCmsSettingTab } from './tab';

export function syncRow(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	const jump = getJumpStatus(tab.app);
	const status = !jump.enabled
		? 'Not found. Install and set up SupaBase Jump first.'
		: jump.vaultId === null
			? 'Turned on, but not set up yet. Finish its setup first.'
			: jump.syncConfig === false
				? `Connected vault: ${jump.vaultId}. Turn on "Sync settings, themes and plugins" in SupaBase Jump so your website gets these settings.`
				: `Connected vault: ${jump.vaultId}`;
	return { name: 'Sync plugin', desc: status };
}

export function databaseGroup(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	return {
		type: 'group',
		heading: 'Database',
		items: [
			{ name: 'Copy setup SQL', desc: 'Step 1: prepares your Supabase database for your website. Safe to run again after an update.', action: action('setup', 'Copy setup SQL', () => copySql(SETUP_SQL, 'setup SQL')) },
			{
				name: 'Copy registration SQL',
				desc: 'Step 2: makes this vault a website in the database, using these settings.',
				disabled: () => getJumpStatus(tab.app).vaultId === null,
				action: action('setup', 'Copy registration SQL', async () => {
					const vaultId = getJumpStatus(tab.app).vaultId;
					if (vaultId !== null) await copySql(registerSiteSql(vaultId), 'registration SQL');
				}),
			},
			{ name: 'Copy removal SQL', desc: 'Removes the CMS from your database. Your synced notes stay as they are.', action: action('setup', 'Copy removal SQL', () => copySql(REMOVAL_SQL, 'removal SQL')) },
		],
	};
}
