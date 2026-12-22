/**
 * The setup helper's checks and fixes (the page: src/ui/views/status.ts; the order and the next-step
 * rule: src/core/website/setup.ts). Every check goes through the existing adapters: which plugins are
 * installed and on (src/adapters/internals.ts), SupaBase Jump's settings and sign-in, and one call of
 * `cms_shell` through Jump's client (src/adapters/jump.ts), so no Jump table is touched.
 */
import { Notice } from 'obsidian';
import { enablePluginAndSave, openPluginPage, openSettingsTab, pluginState } from '../../adapters/internals';
import { getJumpStatus, hasJumpClient, JUMP_ID, jumpAccessToken, readShell } from '../../adapters/jump';
import { SETUP_SQL } from '../../core/sql/bundle';
import { registerSiteSql } from '../../core/sql/register';
import { apiVersionOf, type SetupFix, type SetupProgress, setupProgress, shellChecks, type StepCheck, UNREACHABLE } from '../../core/website/setup';
import { siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { showSql } from '../setup/setup';
import { autosetup } from '../structure/manage';

const log = logger('website');

/** The website API version the setup SQL this plugin ships creates. */
export const REQUIRED_API = apiVersionOf(SETUP_SQL);

const JUMP_NAME = 'SupaBase Jump';

export class WebsiteSetup {
	/** The step and hint logged last, so a check repeated while nothing changed logs nothing. */
	private logged: string | null = null;

	constructor(private readonly plugin: OsbaseCmsPlugin) {}

	/**
	 * Checks the steps in order up to the first that is not done. Never throws: a check that throws is
	 * an unreachable result (logged at warning, with the error's name only: its message may hold a URL).
	 */
	async check(): Promise<SetupProgress> {
		let progress: SetupProgress;
		try {
			progress = setupProgress(await this.checks());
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

	private async checks(): Promise<StepCheck[]> {
		const { app } = this.plugin;
		const plugin = pluginState(app, JUMP_ID);
		if (!plugin.installed) return [{ id: 'installed', ok: false }];
		const checks: StepCheck[] = [{ id: 'installed', ok: true }];
		if (!plugin.enabled) return [...checks, { id: 'enabled', ok: false }];
		checks.push({ id: 'enabled', ok: true });
		const jump = getJumpStatus(app);
		const hint = jump.supabaseUrl === null ? 'no-url' : jump.anonKey === null ? 'no-key' : jump.vaultId === null ? 'no-vault-id' : jump.syncConfig === false ? 'sync-off' : null;
		if (hint !== null || jump.vaultId === null) return [...checks, { id: 'connected', ok: false, hint: hint ?? 'no-vault-id' }];
		const shell = (await jumpAccessToken(app)) === null ? null : await readShell(app, siteKey(jump.vaultId));
		if (shell === null) return [...checks, { id: 'connected', ok: false, hint: 'signed-out' }];
		return [...checks, { id: 'connected', ok: true }, ...shellChecks(shell, REQUIRED_API)];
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

	/** Runs a fix. Throws PluginEnableError, InternalApiError, the errors of Autosetup. */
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
				showSql(app, SETUP_SQL, 'setup SQL');
				return;
			case 'register-sql': {
				const vaultId = getJumpStatus(app).vaultId;
				if (vaultId !== null) showSql(app, registerSiteSql(vaultId), 'registration SQL');
				return;
			}
			case 'autosetup':
				new Notice(await autosetup(this.plugin));
				return;
		}
	}
}
