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
 * Whether the website runs that way is decided once per plugin load by a probe, before the first
 * preview (WebsitePreview.isolated); a view never changes it, however slow its page. Desktop frames load
 * from the local server, an origin of their own, and keep it: the website's sign-in lives in its storage.
 *
 * When the website can't show the note, a status page (./status.ts) takes the frame's place: the setup
 * helper while SupaBase Jump or the database is not set up (checked live: on open, on Check again, when
 * Jump's state or the settings change and every SETUP_RECHECK_MS while the page is open; it loads the
 * website by itself once every step is done), "not on the website" for a note without an address, and "can't load" when
 * the website could not be loaded or Supabase did not answer (the setup check or the address lookup).
 * A loaded frame stays loaded behind a page, hidden. A closed view starts nothing more. The pages live in
 * a shadow root with the website app's design and the theme of the settings (./status-shadow.ts): a
 * saved theme restyles an open page, and light or dark follows Obsidian's (css-change).
 *
 * The header: the title "osBase CMS Preview" (HEADER_TITLE; the tab shows the page's title), no back and
 * forward buttons (styles.css), and the buttons Reload, Edit note and, on desktop, Open in browser (the page
 * shown, on the local server, in the system's browser).
 *
 * With Previews off (Settings → Publishing) a preview does not open: a tab restored from the layout or
 * from history turns back into its note, or closes (closePreviewLeaf).
 *
 * Built on Obsidian's ItemView with an iframe; checked and not used: the core plugin Web viewer (no way
 * to set only the fragment, a second tab per page, and not on every phone).
 */
import { ItemView, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import { openSettingsTab, setViewHeaderTitle, updateLeafHeader } from '../../adapters/internals';
import { usesLocalServer } from '../../adapters/website-host';
import { type CmsError, WebsitePreviewsOffError } from '../../core/errors';
import { locate } from '../../core/location/locate';
import type { AbsentReason } from '../../core/website/absent';
import { FRAME_SANDBOX, OPAQUE_SANDBOX, pageTitle, routeMessage } from '../../core/website/preview';
import { isUnreachable, type SetupFix, type SetupProgress, type SetupStepId } from '../../core/website/setup';
import { type AppConfig, browserUrl, configFragment, frameFragment } from '../../core/website/url';
import { checkNote } from '../../features/check/check';
import { FindingsModal } from '../../features/check/findings-modal';
import { absenceOf } from '../../features/website/absent';
import { type FrameSource, LOOKUP_FAILED } from '../../features/website/preview';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { action, runAction } from '../action';
import { ABSENT_ICON, absentText, renderSetup, renderStatus, setupLiveText, type StatusButton, UNREACHABLE_TEXT } from './status';
import { StatusShadow } from './status-shadow';

export const WEBSITE_VIEW = 'osbase-cms-website';

/** The title in the preview's header (the tab shows the page's title). */
export const HEADER_TITLE = 'osBase CMS Preview';

/** On the view's container of the preview beside (styles.css hides its back and forward buttons). */
export const BESIDE_CLASS = 'osbase-cms-beside';

const log = logger('website');

/** How often the setup helper looks whether SupaBase Jump's state changed (no database call). */
export const SETUP_WATCH_MS = 2000;
/** How often the setup helper checks again while it is open, the database included. */
export const SETUP_RECHECK_MS = 15_000;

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

/** A view state's file and beside, whatever view holds it (a WebsiteView, or the placeholder of a tab Obsidian has not loaded yet). */
export function previewState(state: unknown): { file: string | null; beside: boolean } {
	const s = (typeof state === 'object' && state !== null ? state : {}) as Partial<Record<keyof WebsiteViewState, unknown>>;
	return { file: typeof s.file === 'string' ? s.file : null, beside: s.beside === true };
}

/**
 * Previews are off: a preview tab turns back into the note it was opened for (a preview beside the
 * notes, or one without a note that still exists, closes). Works on any leaf of WEBSITE_VIEW, also one
 * Obsidian has not loaded yet: its state comes from leaf.getViewState().
 */
export async function closePreviewLeaf(plugin: OsbaseCmsPlugin, leaf: WorkspaceLeaf, state: unknown = leaf.getViewState().state): Promise<void> {
	const { file, beside } = previewState(state);
	if (!beside && file !== null && plugin.app.vault.getFileByPath(file) !== null) {
		await leaf.setViewState({ type: 'markdown', state: { file, mode: 'source' } });
	} else leaf.detach();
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
	private stopMessages: (() => void) | null = null;
	/** The note shown as "not on the website" (it has no address), or null. */
	private absent: string | null = null;
	/** The status page's element (the shadow root's host), while one is shown. */
	private statusEl: HTMLElement | null = null;
	/** The status page's shadow root: the website's design and the theme. */
	private shadow: StatusShadow | null = null;
	private stopTheme: (() => void) | null = null;
	private stopSettings: (() => void) | null = null;
	/** The setup helper is shown: its watch runs, and a check that finds every step done loads the website. */
	private setupShown = false;
	private setupKey = '';
	/** The setup helper's Check again: busy while a check runs. */
	private checkButton: HTMLElement | null = null;
	/** The steps done when the setup helper was drawn last (null: not drawn yet). */
	private setupDone: SetupStepId[] | null = null;
	private checking: Promise<void> | null = null;
	/** The running check began as Check again: it checks the custom app anew. */
	private checkingFresh = false;
	/** Check again came while an automatic check ran: a check of its own follows that one. */
	private freshNext: Promise<void> | null = null;
	/** Check again was pressed while a check ran: its result is said and focused as a manual one. */
	private manual = false;
	private stopWatch: (() => void) | null = null;
	/** The view was closed: a check, load or fix still running does nothing more. */
	private closed = false;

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

	/** Previews are off: the view reverts on the next tick (not inside Obsidian's own open or setState); true if so. */
	private revertIfOff(): boolean {
		if (this.plugin.settings.website.previews) return false;
		this.closed = true;
		if (this.reverting) return true;
		this.reverting = true;
		const leaf = this.leaf;
		// the state is read when the timer fires: setState (after onOpen) has set the note by then
		hostWindow(this.contentEl).setTimeout(() => void runAction('website', 'Close preview', () => (leaf.view === this ? closePreviewLeaf(this.plugin, leaf, this.getState()) : undefined)), 0);
		return true;
	}

	/** revertIfOff scheduled the revert already. */
	private reverting = false;

	protected onOpen(): Promise<void> {
		if (this.revertIfOff()) return Promise.resolve();
		this.closed = false;
		this.contentEl.addClass('osbase-cms-website');
		this.addAction('refresh-ccw', 'Reload', action('website', 'Reload website', () => this.reload()));
		this.addAction('pencil-line', 'Edit note', action('website', 'Edit note', () => this.edit(this)));
		// added last: Obsidian puts each new header button first, so this one is left of Edit note and Reload
		if (usesLocalServer()) this.addAction('external-link', 'Open in browser', action('website', 'Open in browser', () => this.openInBrowser()));
		setViewHeaderTitle(this, HEADER_TITLE);
		this.stopConfig = this.plugin.website.onConfig((config) => void this.renew(config));
		this.stopTheme = this.plugin.website.onTheme((css) => this.shadow?.setTheme(css));
		// a setting the steps read changed (Use custom app, its repository): the setup helper checks again
		this.stopSettings = this.plugin.website.onSettings(() => {
			if (this.setupShown) void this.recheck(false);
		});
		this.registerEvent(this.app.workspace.on('css-change', () => this.shadow?.setDark(this.dark())));
		const win = hostWindow(this.contentEl);
		const onMessage = (e: MessageEvent) => this.onMessage(e);
		win.addEventListener('message', onMessage);
		this.stopMessages = () => win.removeEventListener('message', onMessage);
		return Promise.resolve();
	}

	protected onClose(): Promise<void> {
		this.closed = true;
		this.run++;
		this.unwatchSetup();
		this.setupShown = false;
		this.checking = null;
		this.checkingFresh = false;
		this.freshNext = null;
		this.manual = false;
		this.stopSettings?.();
		this.stopSettings = null;
		this.stopConfig?.();
		this.stopConfig = null;
		this.stopTheme?.();
		this.stopTheme = null;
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
		// beside, the preview stays one: Obsidian opens no file into a view without navigation (src/ui/website.ts)
		this.navigation = !this.beside;
		// beside, its header has no back and forward buttons (styles.css): the page moves in the frame, and the tab has no history
		this.containerEl.toggleClass(BESIDE_CLASS, this.beside);
		if (this.revertIfOff()) {
			await super.setState(state, result);
			return;
		}
		if (typeof s.address === 'string' && s.address !== '') await this.show(s.address);
		else if (this.file !== null) await this.follow(this.file);
		else await this.show(this.plugin.website.home());
		await super.setState(state, result);
	}

	/** Follows a note: its page, or a page that says why it has none. */
	async follow(file: string): Promise<void> {
		this.file = file;
		const address = await this.plugin.website.addressOf(file);
		// another note was opened while this one's address was looked up: that one wins
		if (this.file !== file || this.closed) return;
		if (address === LOOKUP_FAILED) this.showLookupFailed(file);
		else if (address === null) await this.showAbsent(file);
		else await this.show(address);
	}

	/** Shows an address: moves the loaded frame, or loads one (a load in progress shows the latest address). */
	async show(address: string): Promise<void> {
		this.address = address;
		this.absent = null;
		if (this.loading !== null) return this.loading;
		if (this.frame !== null) {
			this.hideStatus();
			this.go(address);
			return;
		}
		await this.startLoad();
	}

	/** A note without an address: the page that says why (after the setup helper, if setup is not done). */
	private async showAbsent(file: string): Promise<void> {
		this.absent = file;
		this.address = null;
		if (this.loading !== null) return this.loading;
		if (this.frame !== null) {
			this.renderAbsent(file);
			return;
		}
		await this.startLoad();
	}

	/** The addresses could not be read: can't load, and Try again looks the note up again. */
	private showLookupFailed(file: string): void {
		this.absent = file;
		this.address = null;
		// a load still running would draw over this page
		this.run++;
		this.renderError(null, UNREACHABLE_TEXT);
	}

	/**
	 * Opens the page shown in the system's browser (desktop), from the local preview server: its
	 * address in the hash router's form, without the access token; the home page while a status page is
	 * shown. It works while Obsidian runs. The target `_external` makes Obsidian's window-open handler
	 * hand the URL straight to shell.openExternal (checked in 1.15.1, as its own "Open in default
	 * browser" does); without it the core Web viewer may open it in a tab. Throws
	 * WebsitePreviewsOffError when there is no local server (Previews off).
	 */
	async openInBrowser(): Promise<void> {
		const address = this.statusEl === null && this.address !== null ? this.address : this.plugin.website.home();
		const origin = await this.plugin.website.localOrigin();
		if (origin === null) throw new WebsitePreviewsOffError();
		const url = browserUrl(origin, address);
		log.debug('The website preview opens {address} in the browser.', { address });
		window.open(url, '_external');
	}

	/** Loads again from the start (new build, new configuration); a note without an address is looked up again. */
	async reload(): Promise<void> {
		this.release();
		if (this.absent !== null) await this.follow(this.absent);
		else await this.startLoad();
	}

	private startLoad(): Promise<void> {
		if (this.closed) return Promise.resolve();
		const loading = this.loadFrame().finally(() => {
			if (this.loading === loading) this.loading = null;
		});
		this.loading = loading;
		return loading;
	}

	private async loadFrame(): Promise<void> {
		if (this.closed) return;
		const run = ++this.run;
		this.unwatchSetup();
		const progress = await this.plugin.website.setup.check();
		if (run !== this.run || this.closed) return;
		// offline, or the database failed: not a step to take, but something to try again
		if (isUnreachable(progress)) {
			this.renderError(null, UNREACHABLE_TEXT);
			return;
		}
		if (!progress.ready) {
			this.renderSetupPage(progress);
			this.watchSetup();
			return;
		}
		if (this.absent !== null) {
			this.renderAbsent(this.absent);
			return;
		}
		let failure: CmsError | null = null;
		const got = await runAction('website', 'Show on website', async () => ({ source: await this.plugin.website.source(), config: await this.plugin.website.config() }), (e) => (failure = e));
		if (run !== this.run || this.closed) {
			got?.source?.release();
			return;
		}
		if (got === undefined || got.source === null) {
			this.renderError(failure);
			return;
		}
		this.contentEl.empty();
		this.statusEl = null;
		this.shadow = null;
		this.release();
		this.source = got.source;
		this.config = got.config;
		const opaque = got.source.opaque;
		const frame = this.contentEl.createEl('iframe', { attr: { sandbox: opaque ? OPAQUE_SANDBOX : FRAME_SANDBOX, title: 'Website preview' } });
		const address = this.address ?? this.plugin.website.home();
		this.address = address;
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
		if (this.frame === null) {
			// the setup helper waits for the sign-in
			if (this.setupShown) await this.recheck(false);
			return;
		}
		if (had !== has) {
			log.debug('SupaBase Jump signed {how}: the website preview reloads.', { how: has ? 'in' : 'out' });
			await this.reload();
			return;
		}
		if (this.config !== null && this.config.vaultId !== config.vaultId) {
			// another site: the app's loaded menus and routes are the old site's
			log.debug("SupaBase Jump's vault id changed to {vault}: the website preview reloads.", { vault: config.vaultId });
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

	// --- the status page ------------------------------------------------------------------------

	/** Obsidian shows its dark theme. */
	private dark(): boolean {
		return (this.contentEl.ownerDocument.body as HTMLElement | null)?.classList.contains('theme-dark') === true;
	}

	/**
	 * The element a status page is drawn in, inside the status page's shadow root (made once and kept
	 * while status pages follow each other, with the theme of the settings and Obsidian's light or
	 * dark): the frame, if loaded, is hidden behind it.
	 */
	private statusHost(): HTMLElement {
		this.frame?.toggle(false);
		// without a loaded frame the page is all there is (a frame given up by reload goes too)
		if (this.frame === null) {
			for (const el of Array.from(this.contentEl.children)) if (el !== this.statusEl) el.remove();
		}
		if (this.statusEl === null || this.shadow === null) {
			this.statusEl = this.contentEl.createDiv({ cls: 'osbase-cms-website-status' });
			this.shadow = new StatusShadow(this.statusEl);
		}
		this.shadow.setTheme(this.plugin.website.themeCss());
		this.shadow.setDark(this.dark());
		this.setupShown = false;
		return this.shadow.page;
	}

	private hideStatus(): void {
		this.unwatchSetup();
		this.statusEl?.remove();
		this.statusEl = null;
		this.shadow = null;
		this.frame?.toggle(true);
	}

	private renderError(error: CmsError | null, text?: string): void {
		renderStatus(this.statusHost(), 'error', {
			icon: 'cloud-off',
			title: "The website can't load",
			text: text ?? error?.userMessage ?? 'Try again in a moment.',
			buttons: [{ text: 'Try again', icon: 'refresh-cw', cta: true, run: action('website', 'Reload website', () => this.reload()) }],
		});
	}

	private renderAbsent(path: string): void {
		const { app, settings } = this.plugin;
		const absence = absenceOf(app, settings, path);
		const name = app.vault.getFileByPath(path)?.basename ?? path.replace(/^.*\//, '').replace(/\.md$/i, '');
		const main = this.absentAction(absence.reason, path);
		const home: StatusButton = { text: 'Home page', icon: 'home', run: action('website', 'Show home page', () => this.show(this.plugin.website.home())) };
		renderStatus(this.statusHost(), 'absent', { icon: ABSENT_ICON[absence.reason], title: name, text: absentText(absence), buttons: main === null ? [{ ...home, cta: true }] : [main, home] });
		this.setTitle();
	}

	/** The one action that helps with a reason, if there is one. */
	private absentAction(reason: AbsentReason, path: string): StatusButton | null {
		const { app, settings } = this.plugin;
		const openSettings: StatusButton = { text: 'Open CMS settings', icon: 'settings', cta: true, run: action('website', 'Open CMS settings', () => openSettingsTab(app, this.plugin.manifest.id)) };
		switch (reason) {
			case 'outside':
			case 'unregistered':
				return openSettings;
			case 'no-page': {
				// media entries never get a page: no setting changes that
				const loc = locate(path, settings);
				const media = loc?.area === 'collection' && settings.collections.items.some((c) => c.name === loc.name && c.kind === 'media');
				return media ? null : openSettings;
			}
			case 'issues':
				return {
					text: 'Show issues',
					icon: 'list-checks',
					cta: true,
					run: action('website', 'Show issues', () => {
						const file = app.vault.getFileByPath(path);
						if (file !== null) new FindingsModal(app, `Check: ${file.basename}`, checkNote(app, file, settings)).open();
					}),
				};
			case 'not-synced':
				return { text: 'Check again', icon: 'refresh-cw', cta: true, run: action('website', 'Check again', () => this.follow(path)) };
		}
	}

	private renderSetupPage(progress: SetupProgress, live?: string, focus = false): void {
		const before = this.setupDone;
		const host = this.statusHost();
		this.setupShown = true;
		this.setupKey = JSON.stringify(progress.steps);
		this.setupDone = progress.steps.filter((s) => s.status === 'done').map((s) => s.id);
		const fresh = before === null ? [] : this.setupDone.filter((id) => !before.includes(id));
		const { check } = renderSetup(host, progress, { fix: (f) => void this.fix(f), check: () => void this.recheck(true) }, { live, fresh });
		this.checkButton = check;
		if (focus) check.focus();
	}

	private async fix(fix: SetupFix): Promise<void> {
		if (this.closed) return;
		await runAction('website', 'Set up the website', () => this.plugin.website.setup.fix(fix));
		if (this.closed) return;
		await this.recheck(false);
	}

	/**
	 * Checks the steps again while the setup helper is shown: redraws it when something changed (always
	 * after Check again, which says the result), loads the website when every step is done, and says it
	 * can't load when Supabase did not answer. An automatic check joins a running one; Check again
	 * joins a running Check again, and after an automatic one (which took the custom app's last answer)
	 * runs a check of its own, which checks the custom app anew. Never rejects (the watch calls it
	 * without waiting).
	 */
	private recheck(manual: boolean): Promise<void> {
		if (this.closed) return Promise.resolve();
		if (manual) {
			this.checkButton?.addClass('is-checking');
			this.checkButton?.setAttr('aria-busy', 'true');
		}
		if (this.checking !== null) {
			if (!manual || this.checkingFresh) return this.checking;
			this.freshNext ??= this.checking.then(() => {
				this.freshNext = null;
				return this.recheck(true);
			});
			return this.freshNext;
		}
		this.manual = manual;
		this.checkingFresh = manual;
		this.checking = this.checkNow()
			.catch((e: unknown) => log.warning('Could not check the website setup again.', { error: e instanceof Error ? e.name : typeof e }))
			.finally(() => {
				this.checking = null;
				this.checkingFresh = false;
				this.manual = false;
			});
		return this.checking;
	}

	private async checkNow(): Promise<void> {
		if (this.closed || !this.setupShown) return;
		const run = this.run;
		const button = this.checkButton;
		let progress: SetupProgress;
		try {
			// Check again checks the custom app anew too
			progress = await this.plugin.website.setup.check(this.manual);
		} finally {
			button?.removeClass('is-checking');
			button?.setAttr('aria-busy', 'false');
		}
		if (this.closed || !this.setupShown || run !== this.run) return;
		const manual = this.manual;
		this.manual = false;
		if (isUnreachable(progress)) {
			this.unwatchSetup();
			this.renderError(null, UNREACHABLE_TEXT);
			return;
		}
		if (progress.ready) {
			this.unwatchSetup();
			this.setupShown = false;
			log.debug('Every setup step is done: the website preview loads.');
			if (this.absent !== null) await this.follow(this.absent);
			else await this.startLoad();
			return;
		}
		if (manual || JSON.stringify(progress.steps) !== this.setupKey) this.renderSetupPage(progress, setupLiveText(progress), manual);
	}

	/** While the setup helper is open: checks again when Jump's state changes, the window gets the focus, and now and then. */
	private watchSetup(): void {
		this.unwatchSetup();
		const win = hostWindow(this.contentEl);
		let key = this.plugin.website.setup.localKey();
		let last = Date.now();
		const timer = win.setInterval(() => {
			const now = this.plugin.website.setup.localKey();
			if (now !== key || Date.now() - last >= SETUP_RECHECK_MS) {
				key = now;
				last = Date.now();
				void this.recheck(false);
			}
		}, SETUP_WATCH_MS);
		const onFocus = () => void this.recheck(false);
		win.addEventListener('focus', onFocus);
		this.stopWatch = () => {
			win.clearInterval(timer);
			win.removeEventListener('focus', onFocus);
		};
	}

	private unwatchSetup(): void {
		this.stopWatch?.();
		this.stopWatch = null;
	}
}
