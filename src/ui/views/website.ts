/**
 * The website preview: one frame, kept loaded, that shows the page of a note (src/features/website/preview.ts
 * says where the website comes from). Its state ({file, address, beside}) is a view state like any other,
 * so back/forward and the saved layout keep working. Going to another page changes only the frame's
 * fragment, through `location.replace` (no history entry): the app's hash router moves without a reload.
 *
 * The plugin never reads the frame's document. The app tells it its route and title after each
 * navigation with a message (`{type: 'osbase-cms:route', path, title}`, preview mode only), taken only
 * from this frame's window and only in exactly that shape; the tab title and Edit note use it.
 *
 * Isolation: a mobile frame is a blob: page, which would share Obsidian's origin; so it gets no
 * allow-same-origin (an opaque origin) and its scripts can't reach the app or SupaBase Jump's client.
 * Unverified on iOS: module scripts from capacitor:// may need CORS under an opaque origin. So when an
 * opaque frame posts no route within ROUTE_WAIT_MS of loading, the view logs a warning and reloads it
 * once with allow-same-origin (the way the spike ran). Desktop frames load from the local server, an
 * origin of their own, and keep it: the website's sign-in lives in its storage.
 *
 * Built on Obsidian's ItemView with an iframe; checked and not used: the core plugin Web viewer (no way
 * to set only the fragment, a second tab per page, and not on every phone).
 */
import { ItemView, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import { updateLeafHeader } from '../../adapters/internals';
import { pageTitle, ROUTE_WAIT_MS, routeMessage } from '../../core/website/preview';
import { type AppConfig, configFragment, frameFragment } from '../../core/website/url';
import type { FrameSource } from '../../features/website/preview';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { action, runAction } from '../action';

export const WEBSITE_VIEW = 'osbase-cms-website';

const log = logger('website');

/** What an opaque frame may do: the website's own scripts, forms and links that open elsewhere. */
export const OPAQUE_SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';
/** The same with the frame's own origin (the local server's; on mobile only the fallback). */
export const FRAME_SANDBOX = `allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox`;

export interface WebsiteViewState {
	/** The note (vault path) the preview was opened for, or last followed. */
	file: string | null;
	/** The website address shown. */
	address: string | null;
	/** The preview beside the notes, which follows the open note. */
	beside: boolean;
}

/** The one call on the frame's window, allowed across origins. */
interface FrameWindow {
	location: { replace(url: string): void };
}

/** The window the view's element lives in (a pop-out window has its own). */
function hostWindow(el: HTMLElement): Window {
	return el.ownerDocument.defaultView ?? window;
}

export class WebsiteView extends ItemView {
	file: string | null = null;
	address: string | null = null;
	beside = false;
	private frame: HTMLIFrameElement | null = null;
	private source: FrameSource | null = null;
	private config: AppConfig | null = null;
	private title = 'Website';
	/** Counts loads: a load that finds a newer one started discards its result (the latest wins). */
	private run = 0;
	private loading: Promise<void> | null = null;
	private stopConfig: (() => void) | null = null;
	/** The address sent to the frame or posted by it last. */
	private shown: string | null = null;
	/** A route message came from the current frame. */
	private heard = false;
	/** An opaque frame posted nothing: this view's frames keep their origin from now on (the fallback). */
	private ownOrigin = false;
	private waiting: number | null = null;
	private stopMessages: (() => void) | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: OsbaseCmsPlugin,
		/** Opens the note of the page shown (src/ui/website.ts). */
		private readonly edit: (view: WebsiteView) => Promise<void>,
	) {
		super(leaf);
		this.navigation = true;
	}

	getViewType(): string {
		return WEBSITE_VIEW;
	}

	getIcon(): string {
		return 'globe';
	}

	getDisplayText(): string {
		return this.title;
	}

	protected onOpen(): Promise<void> {
		this.contentEl.addClass('osbase-cms-website');
		this.addAction('refresh-ccw', 'Reload', action('website', 'Reload website', () => this.reload()));
		this.addAction('pencil-line', 'Edit note', action('website', 'Edit note', () => this.edit(this)));
		this.stopConfig = this.plugin.website.onConfig((config) => void this.renew(config));
		const win = hostWindow(this.contentEl);
		const onMessage = (e: MessageEvent) => this.onMessage(e);
		win.addEventListener('message', onMessage);
		this.stopMessages = () => win.removeEventListener('message', onMessage);
		return Promise.resolve();
	}

	protected onClose(): Promise<void> {
		this.run++;
		this.stopConfig?.();
		this.stopConfig = null;
		this.stopMessages?.();
		this.stopMessages = null;
		this.release();
		return Promise.resolve();
	}

	getState(): Record<string, unknown> {
		return { file: this.file, address: this.address, beside: this.beside } satisfies WebsiteViewState;
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const s = (typeof state === 'object' && state !== null ? state : {}) as Partial<WebsiteViewState>;
		if (typeof s.file === 'string') this.file = s.file;
		if (s.beside === true) this.beside = true;
		const address = typeof s.address === 'string' && s.address !== '' ? s.address : this.file !== null ? await this.plugin.website.addressOf(this.file) : this.plugin.website.home();
		await this.show(address);
		await super.setState(state, result);
	}

	/** Follows a note: its page, or the home page when it has none. */
	async follow(file: string): Promise<void> {
		this.file = file;
		const address = await this.plugin.website.addressOf(file);
		// another note was opened while this one's address was looked up: that one wins
		if (this.file !== file) return;
		await this.show(address);
	}

	/** Shows an address: moves the loaded frame, or loads one (a load in progress shows the latest address). */
	async show(address: string): Promise<void> {
		this.address = address;
		if (this.loading !== null) return this.loading;
		if (this.frame !== null) {
			this.go(address);
			return;
		}
		await this.startLoad();
	}

	/** Loads the frame again from the start (new build, new configuration). */
	async reload(): Promise<void> {
		this.release();
		await this.startLoad();
	}

	private startLoad(): Promise<void> {
		const loading = this.loadFrame().finally(() => {
			if (this.loading === loading) this.loading = null;
		});
		this.loading = loading;
		return loading;
	}

	private async loadFrame(): Promise<void> {
		const run = ++this.run;
		const got = await runAction('website', 'Show on website', async () => ({ source: await this.plugin.website.source(), config: await this.plugin.website.config() }));
		if (run !== this.run) {
			got?.source?.release();
			return;
		}
		this.contentEl.empty();
		if (got === undefined || got.source === null) {
			this.contentEl.createDiv({ cls: 'osbase-cms-website-empty', text: 'The website could not be shown. Reload to try again.' });
			return;
		}
		this.release();
		this.source = got.source;
		this.config = got.config;
		const opaque = got.source.opaque && !this.ownOrigin;
		const frame = this.contentEl.createEl('iframe', { attr: { sandbox: opaque ? OPAQUE_SANDBOX : FRAME_SANDBOX, title: 'Website preview' } });
		if (opaque) frame.addEventListener('load', () => this.awaitRoute(frame));
		const address = this.address ?? this.plugin.website.home();
		this.heard = false;
		this.shown = address;
		frame.src = `${got.source.base}${frameFragment(address, got.config)}`;
		this.frame = frame;
		this.setTitle();
		log.debug('The website preview shows {address}.', { address, opaque });
	}

	private release(): void {
		this.source?.release();
		this.source = null;
		this.frame = null;
		if (this.waiting !== null) window.clearTimeout(this.waiting);
		this.waiting = null;
	}

	/** An opaque frame that posts no route in time: its scripts may not load without an origin; reload with one. */
	private awaitRoute(frame: HTMLIFrameElement): void {
		if (this.waiting !== null || this.heard) return;
		this.waiting = window.setTimeout(() => {
			this.waiting = null;
			if (frame !== this.frame || this.heard) return;
			log.warning('The website preview posted no route within {ms} ms without an origin of its own; it reloads with one.', { ms: ROUTE_WAIT_MS });
			log.debug('Website preview fallback: allow-same-origin for this view from now on.', { address: this.address });
			this.ownOrigin = true;
			void this.reload();
		}, ROUTE_WAIT_MS);
	}

	/** A message to the view's window: the route of this view's frame, and nothing else. */
	private onMessage(e: MessageEvent): void {
		const w = this.frame?.contentWindow;
		if (w === null || w === undefined || e.source !== w) return;
		const route = routeMessage(e.data);
		if (route === null) return;
		this.heard = true;
		this.address = route.path;
		this.shown = route.path;
		this.setTitle(route.title);
	}

	private window(): FrameWindow | null {
		return (this.frame?.contentWindow as unknown as FrameWindow | null | undefined) ?? null;
	}

	/**
	 * A new sign-in: a renewed token goes to the page in a fragment of its own (`#cms=…`, which keeps the
	 * page's route); a token lent or taken back since the frame started needs a reload, as the app reads
	 * whether it has one at start.
	 */
	private async renew(config: AppConfig): Promise<void> {
		const had = this.config?.accessToken !== undefined;
		const has = config.accessToken !== undefined;
		if (this.frame === null) return;
		if (had !== has) {
			log.debug('SupaBase Jump signed {how}: the website preview reloads.', { how: has ? 'in' : 'out' });
			await this.reload();
			return;
		}
		this.config = config;
		this.setFragment(configFragment(config));
	}

	/** Moves the frame to an address (the app's hash router follows the fragment); its title follows with the route message. */
	private go(address: string): void {
		if (address === this.shown) return;
		this.shown = address;
		this.setFragment(`#${address}`);
		if (!this.heard) this.setTitle();
	}

	/**
	 * Sets the frame's fragment with `location.replace` and the same URL before it (allowed for a
	 * cross-origin frame too): a navigation within the document that adds no history entry, so Back does
	 * not show the same page twice. A frame without a window yet gets a new src.
	 */
	private setFragment(fragment: string): void {
		if (this.frame === null || this.source === null) return;
		const url = `${this.source.base}${fragment}`;
		const w = this.window();
		if (w !== null) w.location.replace(url);
		else this.frame.src = url;
	}

	/** The tab's title: the page's title when the app told it, else the note's name. */
	private setTitle(documentTitle?: string): void {
		const fromPage = documentTitle === undefined ? '' : pageTitle(documentTitle);
		const note = this.file === null ? null : this.app.vault.getFileByPath(this.file);
		const title = fromPage !== '' ? fromPage : (note?.basename ?? 'Website');
		if (title === this.title) return;
		this.title = title;
		updateLeafHeader(this.leaf);
	}
}
