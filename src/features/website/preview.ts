/**
 * "Open website": the website app, served from this computer, in a Web viewer tab. The page gets the
 * Supabase URL (SupaBase Jump's), the publishable key (the settings) and the site key in its URL
 * fragment, and loads everything else from the CMS itself, live updates included, so the plugin never
 * talks to the page.
 *
 * Desktop: a local server on 127.0.0.1 (src/adapters/website-server.ts) on a port fixed per vault.
 * Mobile: not yet; the way for iOS is to come, and goes in `serve` (it returns the origin to open).
 */
import { Platform, type WorkspaceLeaf } from 'obsidian';
import { getJumpStatus } from '../../adapters/jump';
import { openInWebviewer, webviewerState } from '../../adapters/webviewer';
import { websiteCacheDir } from '../../adapters/website-files';
import { type ConfigSource, startWebsiteServer, type WebsiteServer } from '../../adapters/website-server';
import { WebsiteSetupError } from '../../core/errors';
import { portCandidates } from '../../core/website/port';
import { type AppConfig, homePath, localOrigin, previewUrl, siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import type { BuildInfo } from './build-info';
import { prepareBuild } from './build';

const log = logger('website');

export type StartServer = (root: string, ports: readonly number[], config: ConfigSource) => Promise<WebsiteServer>;

export class WebsitePreview {
	private server: WebsiteServer | null = null;
	/** The folder the running server was started for. */
	private root: string | null = null;
	/** The last queued open or prepare: they run one after another (see serial). */
	private queue: Promise<unknown> = Promise.resolve();
	/** Set by stop() (plugin unload): a server that comes up afterwards is closed at once. */
	private stopped = false;
	/** The Web viewer tab opened last (a new tab knows its URL only once its page has loaded). */
	private leaf: WorkspaceLeaf | null = null;
	/** The app's configuration of the last open, served at /config.json (holds the publishable key: never logged). */
	private config: AppConfig | null = null;

	constructor(
		private readonly plugin: OsbaseCmsPlugin,
		private readonly info: BuildInfo,
		private readonly start: StartServer = startWebsiteServer,
		/** The folder of a release's build; the computer's cache by default (src/adapters/website-files.ts). */
		private readonly cacheDir: (repo: string, version: string) => string = websiteCacheDir,
	) {}

	/** The running server's port, if one runs. */
	get port(): number | null {
		return this.server?.port ?? null;
	}

	/**
	 * Runs `fn` after every earlier open and prepare has finished, so two quick clicks never start two
	 * servers (the second would take the next port and lose the sign-in's origin) or unpack into the
	 * same folder at once.
	 */
	private serial<T>(fn: () => Promise<T>): Promise<T> {
		const run = this.queue.then(fn, fn);
		this.queue = run.catch(() => undefined);
		return run;
	}

	/** Opens the website in Web viewer. Throws WebsiteSetupError, WebsiteBuildError, WebsiteServerError. */
	open(): Promise<void> {
		return this.serial(() => this.openNow());
	}

	private async openNow(): Promise<void> {
		const { app, settings } = this.plugin;
		if (this.stopped) return;
		if (!Platform.isDesktopApp) throw new WebsiteSetupError('mobile');
		const key = settings.website.publishableKey;
		if (key === '') throw new WebsiteSetupError('key');
		const jump = getJumpStatus(app);
		if (jump.supabaseUrl === null) throw new WebsiteSetupError('supabase', 'Supabase URL');
		if (jump.vaultId === null) throw new WebsiteSetupError('supabase', 'vault ID');
		if (webviewerState(app) === 'off') throw new WebsiteSetupError('webviewer');

		const origin = await this.serve(jump.vaultId);
		// the plugin was unloaded meanwhile: nothing to show
		if (origin === null) return;
		const port = Number(new URL(origin).port);
		const config = { supabaseUrl: jump.supabaseUrl.replace(/\/+$/, ''), key, site: siteKey(jump.vaultId), preview: true };
		this.config = config;
		this.leaf = await openInWebviewer(app, previewUrl(port, homePath(settings), config), origin, this.leaf);
		log.debug('Opened the website of {site} at {origin}.', { site: config.site, origin });
	}

	/** The folder of the website build, downloaded first if needed (also scripts/release-check.sh uses it). */
	prepare(): Promise<string> {
		return this.serial(() => this.prepareNow());
	}

	private prepareNow(): Promise<string> {
		const { manifest, settings } = this.plugin;
		const repo = settings.website.releaseRepo;
		return prepareBuild({ dir: this.info.devDist === '' ? this.cacheDir(repo, manifest.version) : '', version: manifest.version, repo, info: this.info });
	}

	/**
	 * Serves the build on this computer (started once, kept until unload); returns its origin, or null
	 * when the plugin was unloaded while it started (the new server is closed again).
	 */
	private async serve(vaultId: string): Promise<string | null> {
		const { settings } = this.plugin;
		const root = await this.prepareNow();
		if (this.stopped) return null;
		if (this.server !== null && this.root !== root) await this.closeServer();
		if (this.server === null) {
			const server = await this.start(root, portCandidates(settings.website.port, vaultId), () => this.config);
			if (this.stopped) {
				await server.close();
				return null;
			}
			this.server = server;
			this.root = root;
			log.info('The website runs at {origin}.', { origin: localOrigin(server.port) });
		}
		if (settings.website.port !== this.server.port) {
			// the origin keeps the website's sign-in: the same port next time
			settings.website.port = this.server.port;
			await this.plugin.saveSettings();
		}
		return localOrigin(this.server.port);
	}

	private async closeServer(): Promise<void> {
		const s = this.server;
		this.server = null;
		this.root = null;
		if (s !== null) await s.close();
	}

	/** Stops the server for good (plugin unload), also one still starting. */
	async stop(): Promise<void> {
		this.stopped = true;
		this.leaf = null;
		await this.closeServer();
	}
}
