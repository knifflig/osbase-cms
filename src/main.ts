/**
 * The plugin's lifecycle: logging first, then the settings, then the features. Each part lives in
 * its own folder (docs/architecture.md, "Code layout"): pure rules in src/core, Obsidian and Jump
 * access in src/adapters, use cases with their commands in src/features, shared UI in src/ui and
 * the logger in src/log.
 */
import { Notice, Plugin } from 'obsidian';
import { pluginState } from './adapters/internals';
import { getJumpStatus } from './adapters/jump';
import { deviceId, vaultLogIO } from './adapters/logfiles';
import { SettingsError } from './core/errors';
import { FEATURES } from './core/features';
import { DEFAULT_SETTINGS } from './core/settings/defaults';
import { normalizeSettings } from './core/settings/normalize';
import type { CmsSettings } from './core/settings/types';
import { registerCheckCommands } from './features/check/commands';
import { registerDashboardCommands } from './features/dashboard/commands';
import { registerLog } from './features/log/commands';
import { registerNoteCommands } from './features/notes/commands';
import { registerSetupCommands } from './features/setup/commands';
import { registerStructureCommands } from './features/structure/commands';
import { createMissingFolders } from './features/structure/manage';
import { logger } from './log/logger';
import { errorData } from './log/record';
import { LogRuntime } from './log/runtime';
import { FileSink, FLUSH_MS } from './log/sinks/file';
import { runAction } from './ui/action';
import { PLUGIN_POLL_MS, SupabaseCmsSettingTab } from './ui/settings/tab';

const log = logger('settings');
const PRUNE_MS = 6 * 60 * 60 * 1000;

export default class SupabaseCmsPlugin extends Plugin {
	settings: CmsSettings = structuredClone(DEFAULT_SETTINGS);
	logs!: LogRuntime;
	private tab: SupabaseCmsSettingTab | null = null;

	async onload(): Promise<void> {
		const session = Date.now().toString(36);
		const dir = `${this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/logs`;
		const file = new FileSink(vaultLogIO(this.app), dir, deviceId(this.app), session, (e) => logger('log').warning(e.message, { error: errorData(e) }));
		this.logs = new LogRuntime(file);
		this.logs.apply(DEFAULT_SETTINGS.logging);
		try {
			await this.loadSettings();
			this.logs.apply(this.settings.logging);
			this.registerInterval(window.setInterval(() => void this.logs.file.flush(), FLUSH_MS));
			this.registerInterval(window.setInterval(() => void this.prune(), PRUNE_MS));
			this.app.workspace.onLayoutReady(() => {
				void this.prune();
				this.checkJump();
				this.checkFeatures();
			});

			registerLog(this);
			registerSetupCommands(this);
			registerNoteCommands(this);
			registerStructureCommands(this);
			registerCheckCommands(this);
			registerDashboardCommands(this);
			this.tab = new SupabaseCmsSettingTab(this.app, this);
			this.addSettingTab(this.tab);
			// the Features page shows other plugins' state; Obsidian has no event when a plugin is turned on or off
			const tab = this.tab;
			this.registerInterval(window.setInterval(() => tab.refreshPlugins(), PLUGIN_POLL_MS));
			log.debug('Loaded {version} (session {session}).', { version: this.manifest.version, session });
		} catch (e) {
			log.fatal('SupaBase CMS could not start: {reason}', { reason: e instanceof Error ? e.message : String(e), error: errorData(e), notified: true });
			new Notice(`${this.manifest.name} could not start. Details are in the log; try reloading the plugin.`);
		}
	}

	onunload(): void {
		void this.logs.close();
	}

	/**
	 * Settings of any older version or edited by hand become complete version-3 settings; saved back if
	 * they changed. Unreadable settings: the defaults, and the file stays as it is until the next change.
	 */
	async loadSettings(): Promise<void> {
		let raw: unknown;
		try {
			raw = await this.loadData();
		} catch (e) {
			const err = new SettingsError('load', e);
			log.error(err.message, { code: err.code, error: errorData(err), notified: true });
			new Notice(err.userMessage);
			this.settings = structuredClone(DEFAULT_SETTINGS);
			return;
		}
		this.settings = normalizeSettings(raw);
		if (JSON.stringify(raw) !== JSON.stringify(this.settings)) {
			log.debug('Settings normalized; saving them back.', { firstRun: raw === null });
			await runAction('settings', 'Save settings', () => this.saveSettings());
		}
		// first run: create the folders of the default pages, content base and collections
		if (raw === null) this.app.workspace.onLayoutReady(() => void runAction('structure', 'Create missing folders', () => createMissingFolders(this)));
	}

	/** data.json changed on disk, e.g. synced from another device. */
	async onExternalSettingsChange(): Promise<void> {
		await runAction('settings', 'Reload settings', async () => {
			this.settings = normalizeSettings(await this.loadData());
			this.logs.apply(this.settings.logging);
			log.debug('Settings changed on disk; reloaded.');
			this.tab?.update();
		});
	}

	/** Saves the settings and applies the logging part. Throws SettingsError. */
	async saveSettings(): Promise<void> {
		try {
			await this.saveData(this.settings);
		} catch (e) {
			throw new SettingsError('save', e);
		}
		this.logs.apply(this.settings.logging);
	}

	private async prune(): Promise<void> {
		await this.logs.file.flush();
		const removed = await this.logs.file.prune(this.settings.logging.fileDays);
		if (removed.length > 0) logger('log').info('Deleted {count} log files older than {days} days.', { count: removed.length, days: this.settings.logging.fileDays });
	}

	/** Warns once per start for each optional feature that is on while a plugin it requires is not enabled. */
	private checkFeatures(): void {
		for (const f of FEATURES) {
			if (f.mandatory || !this.settings.features[f.id]) continue;
			for (const p of f.complements.filter((c) => c.required && !pluginState(this.app, c.id).enabled)) {
				logger('settings').warning('{feature} is on, but the plugin it needs, {plugin}, is not enabled.', { feature: f.name, plugin: p.name });
			}
		}
	}

	/** Warns once per start if SupaBase Jump is missing or does not sync the settings. */
	private checkJump(): void {
		const jump = getJumpStatus(this.app);
		const jumpLog = logger('jump');
		if (!jump.enabled) jumpLog.warning('SupaBase Jump is not enabled; the database gets no notes or settings.');
		else if (jump.vaultId === null) jumpLog.warning('SupaBase Jump has no vault ID yet; finish its setup.');
		else if (jump.syncConfig === false) jumpLog.warning("SupaBase Jump does not sync settings and plugins; the database can't read the CMS settings.");
		else jumpLog.debug('SupaBase Jump syncs vault {vault}.', { vault: jump.vaultId });
	}
}
