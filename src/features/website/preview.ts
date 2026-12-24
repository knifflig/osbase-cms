/**
 * The website preview's use case: where the frame loads the website from, what it is told (the
 * configuration in its fragment, src/core/website/url.ts), and which page belongs to which note. The
 * view (src/ui/views/website.ts) shows it; src/ui/website.ts places it beside a note or in its tab.
 *
 *  - Desktop: the build in this computer's cache, served by a local server on 127.0.0.1 on a port fixed
 *    per vault (src/adapters/website-server.ts); the frame's source is that origin.
 *  - Mobile: the build in the app's cache folder (the plugin's folder without Capacitor's Filesystem),
 *    loaded from a blob: page whose <base href> is that folder (src/adapters/website-host.ts).
 *
 * The Supabase URL, the publishable key and the vault id come from SupaBase Jump (the site key is the one
 * the vault is registered under: ./site-key.ts), and so does the editor's
 * access token while Jump is signed in (src/adapters/jump.ts): the frame shows drafts without a second
 * sign-in, and gets a new token shortly before the old one expires (Jump is asked again every minute
 * while it is signed out, so a later sign-in reaches open previews; they reload for it, as the app
 * takes a renewed token only when it was lent one at start). Only while a preview is open. The note ↔ address lookup
 * (public.cms_note_paths, read through Jump's sign-in) is loaded once and refreshed on a miss, at most
 * every LOOKUP_REFRESH_MS.
 */
import { getJumpStatus, jumpAccessToken, readNotePaths } from '../../adapters/jump';
import { type BuildStore, buildStore, pageUrl, probeIsolation, readVaultFolder, revokePage, usesLocalServer } from '../../adapters/website-host';
import { type ConfigSource, startWebsiteServer, type WebsiteServer } from '../../adapters/website-server';
import { WebsiteHostError, WebsiteSetupError } from '../../core/errors';
import { appRepo, customAppActive } from '../../core/settings/defaults';
import { themeCss } from '../../core/settings/theme-css';
import { NotePaths } from '../../core/website/lookup';
import { portCandidates } from '../../core/website/port';
import { mayRefresh, tokenRefreshDelay, withBase } from '../../core/website/preview';
import { type AppConfig, homePath, localOrigin, servedConfig } from '../../core/website/url';
import { logger } from '../../log/logger';
import { errorData } from '../../log/record';
import type OsbaseCmsPlugin from '../../main';
import type { BuildInfo } from './build-info';
import { checkCustomApp, type CustomAppCheck, prepareBuild } from './build';
import { WebsiteSetup } from './setup-steps';
import { SiteKeys } from './site-key';

const log = logger('website');

export type StartServer = (root: string, ports: readonly number[], config: ConfigSource) => Promise<WebsiteServer>;

/** Where a frame loads the website from. */
export interface FrameSource {
	/** The URL the fragment is put after: the local server's origin with `/`, or a blob: page. */
	base: string;
	/**
	 * The frame must get an opaque origin (sandbox without allow-same-origin): a blob: page would
	 * otherwise share Obsidian's origin, and any script of the build could reach the app and SupaBase
	 * Jump's client. The local server's origin (desktop) is its own, so it keeps it (the sign-in lives there).
	 * False on mobile only when the probe found that the website can't run that way (see isolated()).
	 */
	opaque: boolean;
	/** Frees what the source holds (a blob: URL); call it when the frame goes. */
	release(): void;
}

/** A listener for new configurations (a new access token). */
type ConfigListener = (config: AppConfig) => void;

/** A listener for a new theme (its CSS). */
type ThemeListener = (css: string) => void;

/** The plugin's folder in the vault's config folder. */
function pluginDir(plugin: OsbaseCmsPlugin): string {
	return plugin.manifest.dir ?? `${plugin.app.vault.configDir}/plugins/${plugin.manifest.id}`;
}

/**
 * The custom app's state as the Publishing settings show it: being checked, or the last check's answer,
 * for the repository it was made for.
 */
export type CustomAppStatus = { repo: string; state: 'checking' } | ({ repo: string; state: 'done' } & CustomAppCheck);

/** What addressOf answers when the addresses of the notes could not be read. */
export const LOOKUP_FAILED: unique symbol = Symbol('lookup failed');

/** The addresses of the notes as read (or known before), and whether reading them failed just now. */
interface PathsRead {
	paths: NotePaths | null;
	failed: boolean;
}

export class WebsitePreview {
	private server: WebsiteServer | null = null;
	/** The folder the running server was started for. */
	private root: string | null = null;
	/** The last queued prepare: they run one after another (see serial). */
	private queue: Promise<unknown> = Promise.resolve();
	/** Set by stop() (plugin unload): a server that comes up afterwards is closed at once. */
	private stopped = false;
	/** The configuration as /config.json serves it: never the access token. */
	private served: AppConfig | null = null;
	/** When the access token given last expires (seconds since 1970). */
	private expiresAt: number | null = null;
	private lastToken: string | null = null;
	/** The site key the frames were given last (config). */
	private lastSite: string | null = null;
	private listeners = new Set<ConfigListener>();
	private timer: number | null = null;
	private lookup: { site: string; paths: NotePaths; at: number } | null = null;
	private loading: Promise<PathsRead> | null = null;
	/** The key this vault's site is registered under (asked once per vault id). */
	readonly siteKeys: SiteKeys;
	/** The setup helper's checks and fixes. */
	readonly setup: WebsiteSetup;
	private themeListeners = new Set<ThemeListener>();
	private settingsListeners = new Set<() => void>();
	/** The theme's CSS sent to the listeners last (null: none sent yet). */
	private lastTheme: string | null = null;
	/** The custom app's state (checkCustomApp); null until it was checked. */
	private appStatus: CustomAppStatus | null = null;
	private appCheck: Promise<CustomAppStatus | null> | null = null;

	constructor(
		private readonly plugin: OsbaseCmsPlugin,
		private readonly info: BuildInfo,
		private readonly start: StartServer = startWebsiteServer,
		/** Where a release is unpacked (src/adapters/website-host.ts by default). */
		private readonly store: () => BuildStore = () => buildStore(plugin.app, pluginDir(plugin)),
		private readonly now: () => number = () => Date.now(),
		/** Whether an opaque frame runs the website on this device (src/adapters/website-host.ts). */
		private readonly probe: (store: BuildStore, dir: string) => Promise<{ isolated: boolean; reason: string }> = (store, dir) => probeIsolation(store, dir),
	) {
		this.siteKeys = new SiteKeys(plugin.app);
		this.setup = new WebsiteSetup(plugin, this.siteKeys);
	}

	/** The probe's answer, asked once per plugin load on mobile, before the first preview. */
	private isolation: Promise<boolean> | null = null;

	/**
	 * Whether mobile frames get an opaque origin. Decided once, by a probe, and kept for the plugin's
	 * lifetime: a frame that is slow or fails to start never changes it. Only when the probe's module
	 * script does not run without an origin (CORS on capacitor:// or app://, unverified on iOS) do the
	 * frames get Obsidian's origin, so the preview works at all; that is logged as a warning.
	 */
	private isolated(store: BuildStore, dir: string): Promise<boolean> {
		this.isolation ??= this.probe(store, dir).then(({ isolated, reason }) => {
			if (isolated) log.debug('Website previews run with an origin of their own: {reason}.', { reason });
			else {
				log.warning('Website previews on this device run with Obsidian\'s origin: the website did not run without one.', { where: store.where });
				log.debug('Why the website preview is not isolated: {reason}.', { reason, where: store.where });
			}
			return isolated;
		});
		return this.isolation;
	}

	// --- the custom app ---------------------------------------------------------------------

	/** The custom app's state for the repository now in the settings; null when none is in use or it was not checked yet. */
	get customApp(): CustomAppStatus | null {
		const w = this.plugin.settings.website;
		return customAppActive(w) && this.appStatus?.repo === w.app ? this.appStatus : null;
	}

	/**
	 * Checks whether the custom app's release for this plugin version can be used (./build.ts,
	 * checkCustomApp); `changed` is called when the check starts and when it ends. A check already
	 * running for the same repository is joined. Null when no custom app is in use. Never throws.
	 */
	checkCustomApp(changed: () => void = () => undefined): Promise<CustomAppStatus | null> {
		const w = this.plugin.settings.website;
		if (!customAppActive(w)) return Promise.resolve(null);
		const repo = w.app;
		if (this.appCheck !== null && this.appStatus?.repo === repo && this.appStatus.state === 'checking') return this.appCheck;
		this.appStatus = { repo, state: 'checking' };
		changed();
		const run = checkCustomApp({ repo, version: this.plugin.manifest.version, store: this.store() }).then((check) => {
			// a newer check (another repository) replaced this one meanwhile: keep its state
			if (this.appStatus?.repo !== repo || this.appStatus.state !== 'checking') return this.appStatus;
			this.appStatus = { repo, state: 'done', ...check };
			if (this.appCheck === run) this.appCheck = null;
			changed();
			return this.appStatus;
		});
		this.appCheck = run;
		return run;
	}

	/** The running server's port, if one runs. */
	get port(): number | null {
		return this.server?.port ?? null;
	}

	/**
	 * Runs `fn` after every earlier prepare has finished, so two quick opens never start two servers
	 * (the second would take the next port and lose the sign-in's origin) or unpack into one folder at once.
	 */
	private serial<T>(fn: () => Promise<T>): Promise<T> {
		const run = this.queue.then(fn, fn);
		this.queue = run.catch(() => undefined);
		return run;
	}

	// --- configuration ------------------------------------------------------------------------

	/**
	 * What the frame is told: SupaBase Jump's Supabase URL, publishable key and site, the hash router,
	 * the plugin's version (the app's footer shows it), and Jump's access token while it is signed in. Throws WebsiteSetupError('supabase').
	 */
	async config(): Promise<AppConfig> {
		const jump = getJumpStatus(this.plugin.app);
		if (jump.supabaseUrl === null) throw new WebsiteSetupError('supabase', 'Supabase URL');
		if (jump.anonKey === null) throw new WebsiteSetupError('supabase', 'Anon key');
		if (jump.vaultId === null) throw new WebsiteSetupError('supabase', 'vault ID');
		const token = await jumpAccessToken(this.plugin.app);
		const site = await this.siteKeys.key(jump.vaultId);
		// the database says the vault is no site: the key made from its vault id may be someone else's
		if (site === null) throw new WebsiteSetupError('unregistered');
		const config: AppConfig = { supabaseUrl: jump.supabaseUrl.replace(/\/+$/, ''), key: jump.anonKey, site, preview: true, router: 'hash', pluginVersion: this.plugin.manifest.version };
		if (token !== null) config.accessToken = token.accessToken;
		this.served = servedConfig(config);
		this.expiresAt = token?.expiresAt ?? null;
		this.lastToken = token?.accessToken ?? null;
		this.lastSite = site;
		this.schedule();
		return config;
	}

	/** The site's home address (the main language's home page). */
	home(): string {
		return homePath(this.plugin.settings);
	}

	/** Calls `listener` with every configuration that carries a new access token or site key; returns the stop function. */
	onConfig(listener: ConfigListener): () => void {
		this.listeners.add(listener);
		if (this.timer === null) this.schedule();
		return () => {
			this.listeners.delete(listener);
			if (this.listeners.size > 0 || this.timer === null) return;
			window.clearTimeout(this.timer);
			this.timer = null;
		};
	}

	private schedule(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
		if (this.stopped || this.listeners.size === 0) return;
		this.timer = window.setTimeout(() => void this.refreshToken(), tokenRefreshDelay(this.expiresAt, this.now()));
	}

	/** Asks Jump for its token and the site's key again and gives every frame the configuration if either changed. */
	async refreshToken(): Promise<void> {
		this.timer = null;
		if (this.stopped) return;
		const before = this.lastToken;
		const beforeSite = this.lastSite;
		let config: AppConfig;
		try {
			config = await this.config();
		} catch (e) {
			// SupaBase Jump was set up differently meanwhile: the frames keep their token; look again later
			log.warning('Could not renew the website preview sign-in: {reason}', { reason: e instanceof Error ? e.message : String(e), error: errorData(e) });
			this.schedule();
			return;
		}
		if (this.lastToken === before && this.lastSite === beforeSite) return;
		log.debug('The website preview gets a renewed sign-in.', { signedIn: this.lastToken !== null, site: this.lastSite });
		for (const l of this.listeners) l(config);
	}

	// --- the theme ----------------------------------------------------------------------------

	/** The status pages' theme CSS (themeCss of the settings' theme), as the settings have it now. */
	themeCss(): string {
		return themeCss(this.plugin.settings.theme);
	}

	/** Calls `listener` with the theme's CSS whenever the settings were saved or changed on disk with another theme; returns the unsubscribe. */
	onTheme(listener: ThemeListener): () => void {
		this.themeListeners.add(listener);
		return () => this.themeListeners.delete(listener);
	}

	/** Calls `listener` whenever the settings were saved or changed on disk; returns the unsubscribe. */
	onSettings(listener: () => void): () => void {
		this.settingsListeners.add(listener);
		return () => this.settingsListeners.delete(listener);
	}

	/** The settings were saved or reloaded: open status pages get the theme, if it changed, and hear of it. */
	settingsChanged(): void {
		const css = this.themeCss();
		if (css !== this.lastTheme) {
			this.lastTheme = css;
			for (const l of this.themeListeners) l(css);
		}
		for (const l of this.settingsListeners) l();
	}

	// --- note ↔ address -------------------------------------------------------------------------

	private async paths(site: string, refresh: boolean): Promise<PathsRead> {
		const known = this.lookup?.site === site ? this.lookup : null;
		if (known !== null && !(refresh && mayRefresh(known.at, this.now()))) return { paths: known.paths, failed: false };
		this.loading ??= this.load(site, known?.paths ?? null).finally(() => {
			this.loading = null;
		});
		return this.loading;
	}

	private async load(site: string, known: NotePaths | null): Promise<PathsRead> {
		try {
			const rows = await readNotePaths(this.plugin.app, site);
			if (rows === null) {
				log.debug("SupaBase Jump is not signed in: the website preview does not know the notes' addresses.");
				return { paths: known, failed: false };
			}
			this.lookup = { site, paths: new NotePaths(rows), at: this.now() };
			log.debug('Read the addresses of {count} notes of {site}.', { count: rows.length, site });
			return { paths: this.lookup.paths, failed: false };
		} catch (e) {
			log.warning('Could not read the addresses of the notes: {reason}', { reason: e instanceof Error ? e.message : String(e), error: errorData(e) });
			return { paths: known, failed: true };
		}
	}

	private async site(): Promise<string | null> {
		const id = getJumpStatus(this.plugin.app).vaultId;
		return id === null ? null : this.siteKeys.key(id);
	}

	/**
	 * The address of a note (vault path); null when it has none (the view says why: ./absent.ts);
	 * LOOKUP_FAILED when the addresses could not be read just now, so it can't tell (the view says it
	 * can't load and offers Try again).
	 */
	async addressOf(file: string): Promise<string | null | typeof LOOKUP_FAILED> {
		const site = await this.site();
		if (site === null) return null;
		const known = (await this.paths(site, false)).paths?.addressOf(file) ?? null;
		if (known !== null) return known;
		const fresh = await this.paths(site, true);
		return fresh.paths?.addressOf(file) ?? (fresh.failed ? LOOKUP_FAILED : null);
	}

	/** The note (vault path) of an address; null when none is known. */
	async noteAt(address: string): Promise<string | null> {
		const site = await this.site();
		if (site === null) return null;
		return (await this.paths(site, false)).paths?.noteAt(address) ?? (await this.paths(site, true)).paths?.noteAt(address) ?? null;
	}

	// --- the build --------------------------------------------------------------------------

	/** The folder of the website build, downloaded first if needed (also scripts/release-check.sh uses it). */
	prepare(): Promise<string> {
		return this.serial(async () => (await this.prepareNow()).dir);
	}

	private async prepareNow(): Promise<{ dir: string; store: BuildStore }> {
		const { manifest, settings } = this.plugin;
		const store = this.store();
		// only a development build reads website-dev/ (its website for phones)
		const devFolder = `${pluginDir(this.plugin)}/website-dev`;
		const dev = this.info.devDist === '' ? undefined : { folder: devFolder, read: () => readVaultFolder(this.plugin.app, devFolder) };
		const dir = await prepareBuild({ store, version: manifest.version, repo: appRepo(settings.website), info: this.info, dev });
		return { dir, store };
	}

	/**
	 * Where a new frame loads the website from: the local server on desktop, a blob: page on mobile;
	 * null when the plugin was unloaded meanwhile. Throws WebsiteSetupError, WebsiteBuildError,
	 * WebsiteServerError, WebsiteHostError.
	 */
	source(): Promise<FrameSource | null> {
		return this.serial(async () => {
			if (this.stopped || !this.plugin.settings.website.previews) return null;
			if (usesLocalServer()) {
				const origin = await this.serve();
				return origin === null ? null : { base: `${origin}/`, opaque: false, release: () => undefined };
			}
			const { dir, store } = await this.prepareNow();
			const html = await store.readText(`${dir}/index.html`);
			if (html === null) throw new WebsiteHostError('read the page', store.where === 'vault' ? 'vault' : 'cache');
			const url = pageUrl(withBase(html, await store.folderUrl(dir)));
			const opaque = await this.isolated(store, dir);
			log.debug('The website preview loads from {where}.', { where: store.where, opaque });
			return { base: url, opaque, release: () => revokePage(url) };
		});
	}

	/**
	 * The website's origin on this computer, for a browser (desktop): starts the local server when none
	 * runs; null on mobile, with Previews off or after unload. Throws as source().
	 */
	localOrigin(): Promise<string | null> {
		return this.serial(async () => {
			if (this.stopped || !this.plugin.settings.website.previews || !usesLocalServer()) return null;
			return this.serve();
		});
	}

	/**
	 * Serves the build on this computer (started once, kept until unload); returns its origin, or null
	 * when the plugin was unloaded while it started (the new server is closed again).
	 */
	private async serve(): Promise<string | null> {
		const { settings } = this.plugin;
		const seed = getJumpStatus(this.plugin.app).vaultId ?? this.plugin.app.vault.getName();
		const { dir: root } = await this.prepareNow();
		if (this.stopped || !this.plugin.settings.website.previews) return null;
		if (this.server !== null && this.root !== root) await this.closeServer();
		if (this.server === null) {
			const server = await this.start(root, portCandidates(settings.website.port, seed), () => this.served);
			if (this.stopped || !settings.website.previews) {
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

	/**
	 * Previews turned off: stops the local server and the token timer, after any prepare still running,
	 * so a server that was starting is closed too. Turned on again, the next preview starts them anew.
	 */
	suspend(): Promise<void> {
		return this.serial(async () => {
			if (this.timer !== null) window.clearTimeout(this.timer);
			this.timer = null;
			this.listeners.clear();
			const running = this.server !== null;
			await this.closeServer();
			if (running) log.info('Previews are off: the website on this computer stopped.');
		});
	}

	/** Stops the server and the token timer for good (plugin unload), also a server still starting. */
	async stop(): Promise<void> {
		this.stopped = true;
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = null;
		this.listeners.clear();
		await this.closeServer();
	}
}
