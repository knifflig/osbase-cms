import { Plugin } from 'obsidian';
import { copy, DEFAULT_SETTINGS, type SupabaseCmsSettings, SupabaseCmsSettingTab } from './settings';
import { REMOVAL_SQL, SETUP_SQL } from './sql';

export default class SupabaseCmsPlugin extends Plugin {
	settings: SupabaseCmsSettings = DEFAULT_SETTINGS;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.addCommand({
			id: 'copy-setup-sql',
			name: 'Copy database setup SQL',
			callback: () => copy(SETUP_SQL, 'setup SQL'),
		});
		this.addCommand({
			id: 'copy-removal-sql',
			name: 'Copy database removal SQL',
			callback: () => copy(REMOVAL_SQL, 'removal SQL'),
		});

		this.addSettingTab(new SupabaseCmsSettingTab(this.app, this));
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, (await this.loadData()) as Partial<SupabaseCmsSettings> | null);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
