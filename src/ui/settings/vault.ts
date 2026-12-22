/**
 * Settings page "Sync plugin": SupaBase Jump's state, the account it syncs with, its plugin row and
 * the database steps. The CMS works without it; connecting a database is the step up to syncing with
 * other devices and putting a website on top, so the page shows the way there without blocking.
 *
 * Like the Other features page, the entry shows the plugin's state only as a Lucide badge at the start of its
 * description: the settings API has no icon on a sub-page's entry, and its displayValue takes text only
 * (checked 1.13–1.16 typings).
 */
import type { SettingDefinitionItem } from 'obsidian';
import { type PluginLamp, pluginState } from '../../adapters/internals';
import { getJumpStatus, JUMP_ID, type JumpStatus } from '../../adapters/jump';
import { registerSiteSql } from '../../core/sql/register';
import { REMOVAL_SQL, SETUP_SQL } from '../../core/sql/bundle';
import { showSql } from '../../features/setup/setup';
import { action } from '../action';
import { lampDescription, pluginRow } from './features';
import type { OsbaseCmsSettingTab } from './tab';

export type SyncState = 'not-installed' | 'not-enabled' | 'not-set-up' | 'no-settings-sync' | 'connected';

/** Where the connection to the database stands. */
export function syncState(jump: JumpStatus, installed: boolean): SyncState {
	if (!jump.enabled) return installed ? 'not-enabled' : 'not-installed';
	if (jump.vaultId === null) return 'not-set-up';
	return jump.syncConfig === false ? 'no-settings-sync' : 'connected';
}

/** The state in words: the badge's label for screen readers (the entry shows only the badge). */
const VALUE: Record<SyncState, string> = {
	'not-installed': 'Not connected',
	'not-enabled': 'Not connected',
	'not-set-up': 'Not set up',
	'no-settings-sync': 'Settings not synced',
	connected: 'Connected',
};

/** What to do next, in one or two sentences. */
export function syncText(state: SyncState, jump: JumpStatus): string {
	switch (state) {
		case 'not-installed':
			return 'You can use the CMS in this vault right away. To sync with other devices and put a website on top, install SupaBase Jump and connect your Supabase project.';
		case 'not-enabled':
			return 'SupaBase Jump is installed but turned off. Turn it on to sync with your database.';
		case 'not-set-up':
			return 'SupaBase Jump is on, but not set up yet. Finish its setup to connect your Supabase project.';
		case 'no-settings-sync':
			return `Connected vault: ${jump.vaultId ?? ''}. Turn on "Sync settings, themes and plugins" in SupaBase Jump so your website gets these settings.`;
		case 'connected':
			return `Connected vault: ${jump.vaultId ?? ''}.`;
	}
}

/** The badge of the Sync plugin entry, like the features': connected, on the way, or not there yet. */
export function syncLamp(state: SyncState): PluginLamp {
	return state === 'connected' ? 'badge-check' : state === 'not-installed' ? 'badge-plus' : 'badge';
}

function entryDesc(state: SyncState): DocumentFragment {
	return lampDescription(syncLamp(state), `SupaBase Jump: ${VALUE[state].toLowerCase()}`, 'Use the SupaBase Jump plugin to sync your vault to all your devices and publish directly to your website.');
}

export function syncPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const jump = () => getJumpStatus(tab.app);
	const installed = () => pluginState(tab.app, JUMP_ID).installed;
	const state = () => syncState(jump(), installed());
	const j = jump();
	return {
		type: 'page',
		name: 'Sync plugin',
		desc: entryDesc(state()),
		status: () => (state() === 'not-set-up' || state() === 'no-settings-sync' ? 'warning' : null),
		items: [
			{ name: 'Status', desc: syncText(state(), j) },
			...(j.enabled
				? [
						{ name: 'Signed in as', desc: j.email ?? 'Not signed in.' },
						{ name: 'This device', desc: j.deviceName ?? 'No name set in SupaBase Jump.' },
						{ name: 'Last sync', desc: j.lastSync === null ? 'Not synced yet.' : new Date(j.lastSync).toLocaleString() },
					]
				: []),
			{
				type: 'group',
				heading: 'Plugin',
				items: [pluginRow(tab, { id: JUMP_ID, name: 'SupaBase Jump', adds: 'Syncs your vault, these settings included, with your own Supabase project. Your website reads its pages from there.', required: false })],
			},
			databaseGroup(tab),
		],
	};
}

export function databaseGroup(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	return {
		type: 'group',
		heading: 'Database',
		items: [
			{ name: 'Show setup SQL', desc: 'Step 1: prepares your Supabase database for your website. Safe to run again after an update.', action: action('setup', 'Show setup SQL', () => showSql(tab.app, SETUP_SQL, 'setup SQL')) },
			{
				name: 'Show registration SQL',
				desc: 'Step 2: makes this vault a website in the database, using these settings. Needs SupaBase Jump set up.',
				disabled: () => getJumpStatus(tab.app).vaultId === null,
				action: action('setup', 'Show registration SQL', () => {
					const vaultId = getJumpStatus(tab.app).vaultId;
					if (vaultId !== null) showSql(tab.app, registerSiteSql(vaultId), 'registration SQL');
				}),
			},
			{ name: 'Show removal SQL', desc: 'Removes the CMS from your database. Your synced notes stay as they are.', action: action('setup', 'Show removal SQL', () => showSql(tab.app, REMOVAL_SQL, 'removal SQL')) },
		],
	};
}
