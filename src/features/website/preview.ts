/**
 * "Open website": the website app, served from this computer, in a Web viewer tab. The page gets the
 * Supabase URL (SupaBase Jump's), the publishable key (the settings) and the site key in its URL
 * fragment, and loads everything else from the CMS itself, live updates included, so the plugin never
 * talks to the page.
 *
 * Desktop: a local server on 127.0.0.1 (src/adapters/website-server.ts) on a port fixed per vault.
 * Mobile: not yet; the way for iOS is to come, and goes in `serve` (it returns the origin to open).
 */
import { Platform } from 'obsidian';
import { getJumpStatus } from '../../adapters/jump';
import { openInWebviewer, webviewerState } from '../../adapters/webviewer';
import { startWebsiteServer, type WebsiteServer } from '../../adapters/website-server';
import { WebsiteSetupError } from '../../core/errors';
import { portCandidates } from '../../core/website/port';
import { homePath, localOrigin, previewUrl, siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import type { BuildInfo } from './build-info';
import { prepareBuild } from './build';

const log = logger('website');

export type StartServer = (root: string, ports: readonly number[]) => Promise<WebsiteServer>;

export class WebsitePreview {
	private server: WebsiteServer | null = null;
	/** The folder the running server was started for. */
	private root: string | null = null;

	constructor(
		private readonly plugin: OsbaseCmsPlugin,
		private readonly info: BuildInfo,
		private readonly start: StartServer = startWebsiteServer,
	) {}

	/** The running server's port, if one runs. */
	get port(): number | null {
		return this.server?.port ?? null;
	}

	/** Opens the website in Web viewer. Throws WebsiteSetupError, WebsiteBuildError, WebsiteServerError. */
	async open(): Promise<void> {
		const { app, settings } = this.plugin;
		if (!Platform.isDesktopApp) throw new WebsiteSetupError('mobile');
		const key = settings.website.publishableKey;
		if (key === '') throw new WebsiteSetupError('key');
		const jump = getJumpStatus(app);
		if (jump.supabaseUrl === null) throw new WebsiteSetupError('supabase', 'Supabase URL');
		if (jump.vaultId === null) throw new WebsiteSetupError('supabase', 'vault ID');
		if (webviewerState(app) === 'off') throw new WebsiteSetupError('webviewer');

		const origin = await this.serve(jump.vaultId);
		const port = Number(new URL(origin).port);
		const config = { supabaseUrl: jump.supabaseUrl.replace(/\/+$/, ''), key, site: siteKey(jump.vaultId), preview: true };
		await openInWebviewer(app, previewUrl(port, homePath(settings), config), origin);
		log.debug('Opened the website of {site} at {origin}.', { site: config.site, origin });
	}

	/** The folder of the website build, downloaded first if needed (also scripts/release-check.sh uses it). */
	async prepare(): Promise<string> {
		const { app, manifest, settings } = this.plugin;
		return prepareBuild(app, {
			pluginDir: manifest.dir ?? `${app.vault.configDir}/plugins/${manifest.id}`,
			version: manifest.version,
			repo: settings.website.releaseRepo,
			info: this.info,
		});
	}

	/** Serves the build on this computer (started once, kept until unload); returns its origin. */
	private async serve(vaultId: string): Promise<string> {
		const { settings } = this.plugin;
		const root = await this.prepare();
		if (this.server !== null && this.root !== root) await this.stop();
		if (this.server === null) {
			this.server = await this.start(root, portCandidates(settings.website.port, vaultId));
			this.root = root;
			log.info('The website runs at {origin}.', { origin: localOrigin(this.server.port) });
		}
		if (settings.website.port !== this.server.port) {
			// the origin keeps the website's sign-in: the same port next time
			settings.website.port = this.server.port;
			await this.plugin.saveSettings();
		}
		return localOrigin(this.server.port);
	}

	/** Stops the server (plugin unload). */
	async stop(): Promise<void> {
		const s = this.server;
		this.server = null;
		this.root = null;
		if (s !== null) await s.close();
	}
}
