/**
 * The setup helper's checks and fixes (the page: src/ui/views/status.ts; the order and the next-step
 * rule: src/core/website/setup.ts). Every check goes through the existing adapters: which plugins are
 * installed and on (src/adapters/internals.ts), SupaBase Jump's settings and sign-in, the site's key
 * (`cms_site_key`, ./site-key.ts) and one call of `cms_shell` through Jump's client (src/adapters/jump.ts), so no Jump table is touched; and, while a
 * custom app is in use, whether its release can be used (WebsitePreview.checkCustomApp: the optional
 * last step).
 */
import { Notice } from 'obsidian';
import { enablePluginAndSave, openPluginPage, openSettingsTab, pluginState } from '../../adapters/internals';
import { getJumpStatus, hasJumpClient, JUMP_ID, jumpAccessToken, readShell } from '../../adapters/jump';
import { customAppActive } from '../../core/settings/defaults';
import { SETUP_SQL } from '../../core/sql/bundle';
import { registerSiteSql } from '../../core/sql/register';
import { apiVersionOf, type AppCheck, customAppCheck, type SetupFix, type SetupProgress, setupProgress, shellChecks, type StepCheck, UNREACHABLE } from '../../core/website/setup';
import { siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { copySql } from '../setup/setup';
import { autosetup } from '../structure/manage';
import type { SiteKeys } from './site-key';

const log = logger('website');

/** The website API version the setup SQL this plugin ships creates. */
export const REQUIRED_API = apiVersionOf(SETUP_SQL);

const JUMP_NAME = 'SupaBase Jump';

export class WebsiteSetup {
	/** The step and hint logged last, so a check repeated while nothing changed logs nothing. */
	private logged: string | null = null;

	constructor(
		private readonly plugin: OsbaseCmsPlugin,
		/** The key the vault's site is registered under (asked anew on every check, so a site registered meanwhile is found). */
		private readonly siteKeys: SiteKeys,
	) {}

	/**
	 * Checks the steps in order up to the first that is not done. Never throws: a check that throws is
	 * an unreachable result (logged at warning, with the error's name only: its message may hold a URL).
	 * `fresh` (Check again): the custom app is checked anew, not taken from its last check.
	 */
	async check(fresh = false): Promise<SetupProgress> {
		let progress: SetupProgress;
		try {
			progress = setupProgress(await this.checks(fresh));
		} catch (e) {
			log.warning('Could not check the website setup.', { error: e instanceof Error ? e.name : typeof e });
			this.logged = null;
			return UNREACHABLE;
		}
		const step = progress.steps.find((s) => s.status === 'current');
		const key = step === undefined ? null : `${step.id}:${step.hint ?? ''}`;
		if (key !== this.logged) {
			if (step !== undefined) log.info('The website is not set up: {step} is not done.', { step: step.id, hint: step.hint });
			else if (this.logged !== null) log.info('The website is set up.');
			this.logged = key;
		}
		return progress;
	}

	private async checks(fresh: boolean): Promise<StepCheck[]> {
		const { app } = this.plugin;
		const plugin = pluginState(app, JUMP_ID);
		if (!plugin.installed) return [{ id: 'installed', ok: false }];
		const checks: StepCheck[] = [{ id: 'installed', ok: true }];
		if (!plugin.enabled) return [...checks, { id: 'enabled', ok: false }];
		checks.push({ id: 'enabled', ok: true });
		const jump = getJumpStatus(app);
		const hint = jump.supabaseUrl === null ? 'no-url' : jump.anonKey === null ? 'no-key' : jump.vaultId === null ? 'no-vault-id' : jump.syncConfig === false ? 'sync-off' : null;
		if (hint !== null || jump.vaultId === null) return [...checks, { id: 'connected', ok: false, hint: hint ?? 'no-vault-id' }];
		const found = (await jumpAccessToken(app)) === null ? null : await this.siteKeys.lookup(jump.vaultId, true);
		// not registered: cms_shell is still asked for the API version, under the key made from the vault id
		const shell = found === null ? null : await readShell(app, found.state === 'unregistered' ? siteKey(jump.vaultId) : found.key);
		if (found === null || shell === null) return [...checks, { id: 'connected', ok: false, hint: 'signed-out' }];
		// ... but a site at that key is not this vault's (it may be a stranger's): the site step is to register
		const database = shellChecks(shell, REQUIRED_API).map((c): StepCheck => (c.id === 'site' && found.state === 'unregistered' ? { id: 'site', ok: false, hint: 'unregistered' } : c));
		const all = [...checks, { id: 'connected', ok: true } as StepCheck, ...database];
		if (database.some((c) => !c.ok)) return all;
		const active = customAppActive(this.plugin.settings.website);
		const custom = customAppCheck(active, active ? await this.customApp(fresh) : null);
		return custom === null ? all : [...all, custom];
	}

	/**
	 * The custom app's last check, or a new one (`fresh`, or none done for this repository yet). The
	 * Publishing settings show the same answer (WebsitePreview.customApp).
	 */
	private async customApp(fresh: boolean): Promise<AppCheck | null> {
		const known = this.plugin.website.customApp;
		// Not this round: on the first open the check downloads the release's zip, and the website's
		// load (WebsitePreview.source) downloads it again to unpack it.
		let status = !fresh && known?.state === 'done' ? known : await this.plugin.website.checkCustomApp();
		// the repository changed while it was checked: that check ends with the new one still running; its answer counts
		while (status?.state === 'checking') status = await this.plugin.website.checkCustomApp();
		if (status === null) return null;
		return status.ok ? { ok: true } : { ok: false, reason: status.reason };
	}

	/**
	 * What the checks of the first three steps read, without asking the database: when it changes, a
	 * page that waits for the user checks again (Obsidian has no event when a plugin is turned on).
	 */
	localKey(): string {
		const { app } = this.plugin;
		try {
			const p = pluginState(app, JUMP_ID);
			const j = getJumpStatus(app);
			return JSON.stringify([p.installed, p.enabled, j.supabaseUrl !== null, j.anonKey !== null, j.vaultId, j.syncConfig, hasJumpClient(app)]);
		} catch (e) {
			// SupaBase Jump's state can't be read just now: a key of its own, so the page checks (and says so)
			return `unreadable: ${e instanceof Error ? e.name : typeof e}`;
		}
	}

	/** Runs a fix (`app-check` is the view's Check again, not one). Throws PluginEnableError, InternalApiError, the errors of Autosetup. */
	async fix(fix: SetupFix): Promise<void> {
		const { app } = this.plugin;
		switch (fix) {
			case 'install':
				openPluginPage(JUMP_ID);
				return;
			case 'enable':
				await enablePluginAndSave(app, JUMP_ID, JUMP_NAME);
				log.info('Turned on {plugin}.', { plugin: JUMP_NAME });
				return;
			case 'jump-settings':
				openSettingsTab(app, JUMP_ID);
				return;
			case 'setup-sql':
				await copySql(app, SETUP_SQL, 'setup SQL');
				return;
			case 'register-sql': {
				const vaultId = getJumpStatus(app).vaultId;
				if (vaultId !== null) await copySql(app, registerSiteSql(vaultId), 'registration SQL');
				return;
			}
			case 'autosetup':
				new Notice(await autosetup(this.plugin));
				return;
			case 'delivered-app':
				this.plugin.settings.website.useCustomApp = false;
				await this.plugin.saveSettings();
				log.info('Turned off the custom app {repo}: the preview uses the app osBase CMS delivers.', { repo: this.plugin.settings.website.app });
				return;
		}
	}
}
