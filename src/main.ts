/**
 * The plugin's lifecycle: logging first, then the settings, then the features. Each part lives in
 * its own folder (docs: Architecture → Building block view): pure rules in src/core, Obsidian and Jump
 * access in src/adapters, use cases with their commands in src/features, shared UI in src/ui and
 * the logger in src/log.
 */
import { renameSettingPaths } from './core/settings/paths';
import { Notice, Plugin } from 'obsidian';
import { routeAttachments } from './adapters/attachments';
import { pluginState } from './adapters/internals';
import { getJumpStatus } from './adapters/jump';
import { deviceId, vaultLogIO } from './adapters/logfiles';
import { SettingsError } from './core/errors';
import { FEATURES } from './core/features';
import { DEFAULT_SETTINGS } from './core/settings/defaults';
import { normalizeSettings } from './core/settings/normalize';
import type { CmsSettings } from './core/settings/types';
import { registerCheckCommands } from './features/check/commands';
import { DASHBOARD, registerDashboardCommands } from './features/dashboard/commands';
import { registerLog } from './features/log/commands';
import { registerNoteCommands } from './features/notes/commands';
import { registerSetupCommands } from './features/setup/commands';
import { registerStructureCommands } from './features/structure/commands';
import { autosetupMade, madeText } from './features/structure/manage';
import { BUILD_INFO } from './features/website/build-info';
import { CustomCssWatcher } from './features/website/custom-css';
import { WebsitePreview } from './features/website/preview';
import { logger } from './log/logger';
import { errorData } from './log/record';
import { LogRuntime } from './log/runtime';
import { FileSink, FLUSH_MS } from './log/sinks/file';
import { runAction } from './ui/action';
import { PLUGIN_POLL_MS, OsbaseCmsSettingTab } from './ui/settings/tab';
import { registerWebsite, type WebsitePlaces } from './ui/website';

const log = logger('settings');
const PRUNE_MS = 6 * 60 * 60 * 1000;

export default class OsbaseCmsPlugin extends Plugin {
	settings: CmsSettings = structuredClone(DEFAULT_SETTINGS);
	logs!: LogRuntime;
	/** CMS.base as last read, for the settings' warning that it needs a repair (null: no dashboard). */
	dashboardText: string | null = null;
	/** The website preview's source, configuration and lookup; its local server stops on unload. */
	website = new WebsitePreview(this, BUILD_INFO);
	/** Copies the custom CSS file into the settings (theme.customCssSource `file`); stops on unload. */
	customCss = new CustomCssWatcher(this, () => this.tab?.update());
	/** The preview's globes and commands; they follow Settings → Publishing → Previews (apply). */
	places: WebsitePlaces | null = null;
	private tab: OsbaseCmsSettingTab | null = null;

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
				void this.readDashboard();
				this.registerEvent(this.app.vault.on('modify', (f) => f.path === DASHBOARD && void this.readDashboard()));
				this.registerEvent(this.app.vault.on('create', (f) => f.path === DASHBOARD && void this.readDashboard()));
				this.registerEvent(this.app.vault.on('delete', (f) => f.path === DASHBOARD && void this.readDashboard()));
				this.registerEvent(this.app.vault.on('rename', (f, old) => (f.path === DASHBOARD || old === DASHBOARD) && void this.readDashboard()));
				// vault paths in the settings (menu targets, home pages, favicon, logo, cover) follow a rename
				this.registerEvent(this.app.vault.on('rename', (f, old) => void this.followRename(old, f.path)));
				this.customCss.start();
				void this.prune();
				this.checkJump();
				this.checkFeatures();
			});

			const unroute = routeAttachments(this.app, () => this.settings);
			if (unroute !== null) this.register(unroute);
			registerLog(this);
			registerSetupCommands(this);
			registerNoteCommands(this);
			registerStructureCommands(this);
			registerCheckCommands(this);
			registerDashboardCommands(this);
			this.places = registerWebsite(this);
			this.register(() => void this.website.stop());
			this.register(() => this.customCss.stop());
			this.tab = new OsbaseCmsSettingTab(this.app, this);
			this.addSettingTab(this.tab);
			// the Other features page shows other plugins' state; Obsidian has no event when a plugin is turned on or off
			const tab = this.tab;
			this.registerInterval(window.setInterval(() => tab.refreshPlugins(), PLUGIN_POLL_MS));
			log.debug('Loaded {version} (session {session}).', { version: this.manifest.version, session });
		} catch (e) {
			log.fatal('osBase CMS could not start: {reason}', { reason: e instanceof Error ? e.message : String(e), error: errorData(e), notified: true });
			new Notice(`${this.manifest.name} could not start. Details are in the log; try reloading the plugin.`);
		}
	}

	onunload(): void {
		void this.logs.close();
	}

	/**
	 * Settings of any older version or edited by hand become complete version-4 settings; saved back if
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
		// first run: create the folders of the default pages, content base and collections, and say so
		// only if it made something (a vault that has them all gets no "Everything is set up.")
		if (raw === null) {
			this.app.workspace.onLayoutReady(() =>
				void runAction('structure', 'Autosetup', async () => {
					const made = await autosetupMade(this);
					if (made.folders > 0 || made.pages.length > 0) new Notice(madeText(made.folders, made.pages));
				}),
			);
		}
	}

	/** data.json changed on disk, e.g. synced from another device. */
	async onExternalSettingsChange(): Promise<void> {
		await runAction('settings', 'Reload settings', async () => {
			this.settings = normalizeSettings(await this.loadData());
			this.logs.apply(this.settings.logging);
			this.website.settingsChanged();
			// no copy of the custom CSS file here: the other device made it, and copying back would send the settings to and fro
			await this.places?.apply();
			log.debug('Settings changed on disk; reloaded.');
			this.tab?.update();
		});
	}

	/** Updates the settings' vault paths after a rename; saves only if one changed. */
	async followRename(from: string, to: string): Promise<void> {
		const changed = renameSettingPaths(this.settings, from, to);
		if (changed === 0) return;
		logger('settings').info('Updated {count} paths in the settings after {from} became {to}.', { count: changed, from, to });
		await this.saveSettings();
		this.tab?.update();
	}

	/** Saves the settings and applies the logging part. Throws SettingsError. */
	async saveSettings(): Promise<void> {
		try {
			await this.saveData(this.settings);
		} catch (e) {
			throw new SettingsError('save', e);
		}
		this.logs.apply(this.settings.logging);
		this.website.settingsChanged();
	}

	private async readDashboard(): Promise<void> {
		const file = this.app.vault.getFileByPath(DASHBOARD);
		this.dashboardText = file === null ? null : await this.app.vault.cachedRead(file);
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

	/** Notes once per start whether SupaBase Jump is missing; warns if it is set up halfway. */
	private checkJump(): void {
		const jump = getJumpStatus(this.app);
		const jumpLog = logger('jump');
		// the CMS works without SupaBase Jump: connecting a database is an upgrade, not a requirement
		if (!jump.enabled) jumpLog.info('SupaBase Jump is not enabled; the CMS works in this vault only until you connect a database.');
		else if (jump.vaultId === null) jumpLog.warning('SupaBase Jump has no vault ID yet; finish its setup.');
		else if (jump.syncConfig === false) jumpLog.warning("SupaBase Jump does not sync settings and plugins; the database can't read the CMS settings.");
		else jumpLog.debug('SupaBase Jump syncs vault {vault}.', { vault: jump.vaultId });
	}
}
