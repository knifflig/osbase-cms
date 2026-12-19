import { type App, Notice, PluginSettingTab, type SettingDefinitionItem } from 'obsidian';
import { getJumpStatus } from './jump';
import type SupabaseCmsPlugin from './main';
import { registerSiteSql } from './register';
import { DEFAULT_CONTENT_ROOT } from './schema/properties';
import { REMOVAL_SQL, SETUP_SQL } from './sql';

export interface SupabaseCmsSettings {
	/** Vault folder that holds the CMS content; notes outside of it are ignored. */
	contentRoot: string;
}

export const DEFAULT_SETTINGS: SupabaseCmsSettings = {
	contentRoot: DEFAULT_CONTENT_ROOT,
};

export function copy(text: string, what: string): void {
	navigator.clipboard.writeText(text).then(
		() => new Notice(`${what} copied. Paste it into the SQL editor of your database.`),
		() => new Notice(`Could not copy the ${what}.`),
	);
}

/** Declarative settings (Obsidian 1.13 `getSettingDefinitions`), so they show up in settings search. */
export class SupabaseCmsSettingTab extends PluginSettingTab {
	plugin: SupabaseCmsPlugin;

	constructor(app: App, plugin: SupabaseCmsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const jump = getJumpStatus(this.app);
		const status = !jump.enabled
			? 'Not found. Install and set up the sync plugin first.'
			: jump.vaultId === null
				? 'Enabled, but it has no vault ID yet. Finish its setup first.'
				: `Connected vault: ${jump.vaultId}`;

		return [
			{ name: 'Sync plugin', desc: status },
			{
				name: 'Content folder',
				desc: 'Notes in this folder are content. Posts go to its "posts" folder, pages to "pages".',
				control: { type: 'folder', key: 'contentRoot', defaultValue: DEFAULT_CONTENT_ROOT, placeholder: DEFAULT_CONTENT_ROOT },
			},
			{
				type: 'group',
				heading: 'Database',
				items: [
					{
						name: 'Copy setup SQL',
						desc: 'Step 1: creates the content model. Safe to run again after an update.',
						action: () => copy(SETUP_SQL, 'setup SQL'),
					},
					{
						name: 'Copy registration SQL',
						desc: 'Step 2: makes this vault a site with the content folder above.',
						disabled: () => getJumpStatus(this.app).vaultId === null,
						action: () => {
							const vaultId = getJumpStatus(this.app).vaultId;
							if (vaultId !== null) copy(registerSiteSql(vaultId, this.plugin.settings.contentRoot), 'registration SQL');
						},
					},
					{
						name: 'Copy removal SQL',
						desc: 'Deletes the content model from the database. Your synced notes stay untouched.',
						action: () => copy(REMOVAL_SQL, 'removal SQL'),
					},
				],
			},
		];
	}
}
