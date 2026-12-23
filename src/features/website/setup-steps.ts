/**
 * The setup helper's checks and fixes (the page: src/ui/views/status.ts; the order and the next-step
 * rule: src/core/website/setup.ts). Every check goes through the existing adapters: which plugins are
 * installed and on (src/adapters/internals.ts), SupaBase Jump's settings and sign-in, the site's key
 * (`cms_site_key`, ./site-key.ts) and one call of `cms_shell` through Jump's client (src/adapters/jump.ts), so no Jump table is touched;
 * when the database has no home page, the home note in the vault (src/adapters/vault.ts); and, while a
 * custom app is in use, whether its release can be used (WebsitePreview.checkCustomApp: the optional
 * last step).
 */
import { Notice, type TFile } from 'obsidian';
import { enablePluginAndSave, openPluginPage, openSettingsTab, pluginState } from '../../adapters/internals';
import { getJumpStatus, hasJumpClient, JUMP_ID, jumpAccessToken, readShell } from '../../adapters/jump';
import { linkedNote, openFile, writeFrontmatterAndIndex } from '../../adapters/vault';
import { customAppActive } from '../../core/settings/defaults';
import { mainLanguage } from '../../core/settings/names';
import { SETUP_SQL } from '../../core/sql/bundle';
import { registerSiteSql } from '../../core/sql/register';
import { isDraft } from '../../core/website/absent';
import { apiVersionOf, type AppCheck, customAppCheck, homeCheck, type HomeNote, type SetupFix, type SetupProgress, setupProgress, shellChecks, type StepCheck, UNREACHABLE } from '../../core/website/setup';
import { siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { copySql } from '../setup/setup';
import { autosetup, hasDefaultHome } from '../structure/manage';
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
		// no home page in the database: the vault tells a missing one from a draft
		const database = shellChecks(shell, REQUIRED_API).map((c): StepCheck => {
			if (c.id === 'site' && found.state === 'unregistered') return { id: 'site', ok: false, hint: 'unregistered' };
			return c.id === 'site' && c.hint === 'no-home' ? homeCheck(this.homeState()) : c;
		});
		const all = [...checks, { id: 'connected', ok: true } as StepCheck, ...database];
		if (database.some((c) => !c.ok)) return all;
		const active = customAppActive(this.plugin.settings.website);
		const custom = customAppCheck(active, active ? await this.customApp(fresh) : null);
		return custom === null ? all : [...all, custom];
	}

	/** The main language's home page, as its Home page setting links it; null when there is none. */
	private homeNote(): TFile | null {
		const { app, settings } = this.plugin;
		const lang = settings.site.languages.find((l) => l.code === mainLanguage(settings));
		return lang === undefined ? null : linkedNote(app, lang.home);
	}

	/**
	 * Whether the home page is in the vault, whether Autosetup creates it if not (only while the Home
	 * page setting is the default), and whether it is a draft (its properties, through the metadataCache).
	 */
	private homeState(): HomeNote {
		const file = this.homeNote();
		if (file === null) return hasDefaultHome(this.plugin.settings, mainLanguage(this.plugin.settings)) ? 'missing' : 'not-set';
		const frontmatter = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
		return isDraft(frontmatter['draft'], 'page') ? 'draft' : 'published';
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

	/**
	 * Runs a fix (`app-check` is the view's Check again, not one). Throws PluginEnableError,
	 * InternalApiError, the errors of Autosetup, FrontmatterError and FileOpenError.
	 */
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
			case 'home-setting':
				openSettingsTab(app, this.plugin.manifest.id);
				return;
			case 'publish-home': {
				const home = this.homeNote();
				if (home === null) return;
				// the check that follows reads the draft property from the metadataCache: wait until it has the new one
				await writeFrontmatterAndIndex(app, home, (fm) => {
					fm['draft'] = false;
				});
				log.info('Published the home page {path}.', { path: home.path });
				new Notice(`Published your home page ${home.path}. Give SupaBase Jump a moment to sync it.`);
				return;
			}
			case 'open-home': {
				const home = this.homeNote();
				// in a tab of its own: the setup helper stays, to check again
				if (home !== null) await openFile(app, home, true);
				return;
			}
			case 'delivered-app':
				this.plugin.settings.website.useCustomApp = false;
				await this.plugin.saveSettings();
				log.info('Turned off the custom app {repo}: the preview uses the app osBase CMS delivers.', { repo: this.plugin.settings.website.app });
				return;
		}
	}
}
