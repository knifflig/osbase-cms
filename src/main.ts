import { Plugin } from 'obsidian';
import { registerCommands } from './commands';
import { type CmsSettings, DEFAULT_SETTINGS, normalizeSettings } from './config';
import { createMissingFolders } from './manage';
import { copy, SupabaseCmsSettingTab } from './settings';
import { REMOVAL_SQL, SETUP_SQL } from './sql';

export default class SupabaseCmsPlugin extends Plugin {
	settings: CmsSettings = structuredClone(DEFAULT_SETTINGS);
	private tab: SupabaseCmsSettingTab | null = null;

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

		registerCommands(this);
		this.tab = new SupabaseCmsSettingTab(this.app, this);
		this.addSettingTab(this.tab);
	}

	/** Settings of any older version or edited by hand become complete version-3 settings; saved back if they changed. */
	async loadSettings(): Promise<void> {
		const raw: unknown = await this.loadData();
		this.settings = normalizeSettings(raw);
		if (JSON.stringify(raw) !== JSON.stringify(this.settings)) await this.saveSettings();
		// first run: create the folders of the default pages, content base and collections
		if (raw === null) this.app.workspace.onLayoutReady(() => void createMissingFolders(this));
	}

	/** data.json changed on disk, e.g. synced from another device. */
	async onExternalSettingsChange(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.tab?.update();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
