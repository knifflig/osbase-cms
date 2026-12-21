/**
 * The website preview: one frame, kept loaded, that shows the page of a note (src/features/website/preview.ts
 * says where the website comes from). Its state ({file, address, beside}) is a view state like any other,
 * so back/forward and the saved layout keep working. Going to another page changes only the frame's
 * fragment, through `location.replace` (no history entry): the app's hash router moves without a reload. On desktop the frame is
 * another origin, so the view knows only the addresses it set, not links followed inside the page.
 *
 * Built on Obsidian's ItemView with an iframe; checked and not used: the core plugin Web viewer (no way
 * to set only the fragment, a second tab per page, and not on every phone).
 */
import { ItemView, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import { updateLeafHeader } from '../../adapters/internals';
import { pageTitle } from '../../core/website/preview';
import { addressOfHash, type AppConfig, configFragment, frameFragment } from '../../core/website/url';
import type { FrameSource } from '../../features/website/preview';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { action, runAction } from '../action';

export const WEBSITE_VIEW = 'osbase-cms-website';

const log = logger('website');

/** What the frame may do: the website's own scripts, forms and links that open elsewhere. */
export const FRAME_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

export interface WebsiteViewState {
	/** The note (vault path) the preview was opened for, or last followed. */
	file: string | null;
	/** The website address shown. */
	address: string | null;
	/** The preview beside the notes, which follows the open note. */
	beside: boolean;
}

/** The parts of a same-origin frame's window the view uses. */
interface FrameWindow {
	location: { hash: string; replace(url: string): void };
	document?: { title: string; head: Node };
	addEventListener?: (type: string, cb: () => void) => void;
	MutationObserver?: typeof MutationObserver;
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

	/** Whether the frame's page can be read (a blob: page on mobile). */
	get sameOrigin(): boolean {
		return this.source?.sameOrigin === true;
	}

	protected onOpen(): Promise<void> {
		this.contentEl.addClass('osbase-cms-website');
		this.addAction('refresh-ccw', 'Reload', action('website', 'Reload website', () => this.reload()));
		this.addAction('pencil-line', 'Edit note', action('website', 'Edit note', () => this.edit(this)));
		this.stopConfig = this.plugin.website.onConfig((config) => void this.renew(config));
		return Promise.resolve();
	}

	protected onClose(): Promise<void> {
		this.run++;
		this.stopConfig?.();
		this.stopConfig = null;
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
		await this.show(await this.plugin.website.addressOf(file));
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
		const frame = this.contentEl.createEl('iframe', { attr: { sandbox: FRAME_SANDBOX, title: 'Website preview' } });
		frame.addEventListener('load', () => this.watch(frame));
		const address = this.address ?? this.plugin.website.home();
		frame.src = `${got.source.base}${frameFragment(address, got.config)}`;
		this.frame = frame;
		this.setTitle();
		log.debug('The website preview shows {address}.', { address, sameOrigin: got.source.sameOrigin });
	}

	private release(): void {
		this.source?.release();
		this.source = null;
		this.frame = null;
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

	/** Moves the frame to an address (the app's hash router follows the fragment). */
	private go(address: string): void {
		const w = this.window();
		if (this.source?.sameOrigin === true && w?.location.hash === `#${address}`) return;
		this.setFragment(`#${address}`);
		if (this.source?.sameOrigin !== true) this.setTitle();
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

	/** A loaded frame: a same-origin one tells its address and title as they change. */
	private watch(frame: HTMLIFrameElement): void {
		if (frame !== this.frame || !this.sameOrigin) return;
		const w = this.window();
		const doc = w?.document;
		if (w === null || doc === undefined) return;
		const sync = () => {
			const address = addressOfHash(w.location.hash);
			if (address !== null) this.address = address;
			this.setTitle(doc.title);
		};
		w.addEventListener?.('hashchange', sync);
		if (w.MutationObserver !== undefined) new w.MutationObserver(sync).observe(doc.head, { childList: true, subtree: true, characterData: true });
		sync();
	}

	/** The tab's title: the page's title when it can be read, else the note's name. */
	private setTitle(documentTitle?: string): void {
		const fromPage = documentTitle === undefined ? '' : pageTitle(documentTitle);
		const note = this.file === null ? null : this.app.vault.getFileByPath(this.file);
		const title = fromPage !== '' ? fromPage : (note?.basename ?? 'Website');
		if (title === this.title) return;
		this.title = title;
		updateLeafHeader(this.leaf);
	}
}
