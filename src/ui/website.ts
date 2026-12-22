/**
 * Where the website preview (./views/website.ts) opens, and its commands and buttons:
 *  - the globe in the header of every note: "Show on website", in the default place (Settings →
 *    Publishing → Preview; a phone or tablet always uses the note's tab);
 *  - beside (desktop): one split to the right, reused, that follows the note opened in the editor; the
 *    note keeps the focus. It stays a preview: its view has `navigation` off, so Obsidian never opens a
 *    file into it (the file explorer, the quick switcher and links take another tab: the
 *    note's, through Workspace.getUnpinnedLeaf, which skips views without navigation, as it does for
 *    Obsidian's own linked panes; checked in 1.13–1.15). A note that an open still puts where the
 *    preview is moves to the left (redirect): one opened into its leaf (another plugin's openFile) goes
 *    into the note's tab (a new tab beside it when that one is pinned); a tab Obsidian has just made in
 *    the preview's tab group (Cmd/Ctrl-click while the preview was active, or every note tab on the
 *    left pinned) becomes a new tab beside the note's. The preview shows it and the note gets the
 *    focus. Tabs the user put into the preview's tab group stay: a plain tab switch fires file-open
 *    too. All of it in the preview's own window (a pop-out window works the same);
 *  - in the tab: the note's tab turns into its page and back ("Edit note"), so back/forward step between them;
 *  - "Open website" (id open-website, kept from earlier versions): the home page in a preview tab.
 * Every action runs through runAction. With Previews off (website.previews) there is none of this: no
 * globes, the commands are unavailable, open previews close and the local server stops; turned on
 * again, it all comes back without a reload (apply). Previews off also closes preview tabs Obsidian has
 * not loaded yet (deferred views restored from the layout): apply goes through every leaf of the type.
 */
import { MarkdownView, Platform, TFile, type WorkspaceLeaf } from 'obsidian';
import { hasNoBackHistory, tabIndex } from '../adapters/internals';
import { WebsiteNoNoteError } from '../core/errors';
import { effectivePlace } from '../core/website/preview';
import { logger } from '../log/logger';
import type OsbaseCmsPlugin from '../main';
import { action, runAction } from './action';
import { closePreviewLeaf, WEBSITE_VIEW, WebsiteView, type WebsiteViewState } from './views/website';

const log = logger('website');

export const OPEN_WEBSITE = 'open-website';
export const SHOW_ON_WEBSITE = 'show-on-website';
export const SWITCH_WEBSITE_TAB = 'switch-website-tab';
export const SHOW_WEBSITE_BESIDE = 'show-website-beside';

export class WebsitePlaces {
	/** The header buttons added to note views, removed again on unload. */
	private buttons = new Map<MarkdownView, HTMLElement>();
	/** The tab on the left the preview beside belongs to: the note shown last outside the preview's tab group. */
	private noteTab: WorkspaceLeaf | null = null;
	/** The preview beside's leaf, kept to notice a note opened into it. */
	private besideLeaf: WorkspaceLeaf | null = null;
	/** The notes a redirect moves: their file-open events (its own moves) are not followed. */
	private readonly redirecting = new Set<string>();
	/** The leaves that showed something at the last layout change (snapshot). */
	private readonly known = new Set<WorkspaceLeaf>();

	constructor(private readonly plugin: OsbaseCmsPlugin) {}

	private get workspace() {
		return this.plugin.app.workspace;
	}

	private previews(): WebsiteView[] {
		return this.workspace.getLeavesOfType(WEBSITE_VIEW).flatMap((l) => (l.view instanceof WebsiteView ? [l.view] : []));
	}

	/** The preview beside the notes, if one is open. */
	besideView(): WebsiteView | null {
		const view = this.previews().find((v) => v.beside) ?? null;
		if (view !== null) this.besideLeaf = view.leaf;
		return view;
	}

	private place(): 'beside' | 'tab' {
		return effectivePlace(this.plugin.settings.website.place, Platform.isMobile);
	}

	/** "Show on website" for a tab (the active one by default): in the default place. */
	async show(leaf: WorkspaceLeaf | null = this.workspace.getMostRecentLeaf()): Promise<void> {
		if (leaf === null) return this.showBeside(null);
		if (leaf.view instanceof WebsiteView) return this.edit(leaf.view);
		if (this.place() === 'beside') return this.showBeside(leaf);
		return this.switchTab(leaf);
	}

	/** The preview in the split to the right, showing the note of `leaf`; the note keeps the focus. */
	async showBeside(leaf: WorkspaceLeaf | null): Promise<void> {
		const file = leaf?.view instanceof MarkdownView ? leaf.view.file : null;
		const preview = this.besideView();
		if (preview === null) {
			const split = this.workspace.getLeaf('split', 'vertical');
			await split.setViewState({ type: WEBSITE_VIEW, state: { file: file?.path ?? null, address: null, beside: true } satisfies WebsiteViewState, active: false });
		} else {
			if (file !== null) await preview.follow(file.path);
			await this.workspace.revealLeaf(preview.leaf);
		}
		if (leaf !== null) {
			if (leaf.view instanceof MarkdownView) this.noteTab = leaf;
			this.workspace.setActiveLeaf(leaf, { focus: true });
		}
	}

	/** This tab: a note becomes its page, a page its note. */
	async switchTab(leaf: WorkspaceLeaf | null = this.workspace.getMostRecentLeaf()): Promise<void> {
		if (leaf === null) return;
		if (leaf.view instanceof WebsiteView) return this.edit(leaf.view);
		const file = leaf.view instanceof MarkdownView ? leaf.view.file : null;
		await leaf.setViewState({ type: WEBSITE_VIEW, state: { file: file?.path ?? null, address: null, beside: false } satisfies WebsiteViewState, active: true });
	}

	/** "Open website": the home page in a preview tab (one that is open already, else a new one). */
	async openHome(): Promise<void> {
		const home = this.plugin.website.home();
		const open = this.previews().find((v) => !v.beside);
		if (open !== undefined) {
			await open.show(home);
			await this.workspace.revealLeaf(open.leaf);
			return;
		}
		await this.workspace.getLeaf('tab').setViewState({ type: WEBSITE_VIEW, state: { file: null, address: home, beside: false } satisfies WebsiteViewState, active: true });
	}

	/**
	 * "Edit note": the note of the page the preview shows (the note it was opened for when the page has
	 * none known); beside, in the notes' tab, else in the preview's own tab. Throws WebsiteNoNoteError.
	 */
	async edit(view: WebsiteView): Promise<void> {
		const address = view.address;
		const path = (address === null ? null : await this.plugin.website.noteAt(address)) ?? view.file;
		const file = path === null ? null : this.plugin.app.vault.getFileByPath(path);
		if (!(file instanceof TFile)) throw new WebsiteNoNoteError(address ?? '');
		if (view.beside) {
			await this.openLeft(view.leaf, file);
			return;
		}
		await view.leaf.setViewState({ type: 'markdown', state: { file: file.path, mode: 'source' }, active: true });
	}

	/**
	 * The leaves of the window `leaf` is in (the main area, or a pop-out window), as Obsidian iterates
	 * them: the main area without the sidebars.
	 */
	private windowLeaves(leaf: WorkspaceLeaf): WorkspaceLeaf[] {
		const container = leaf.getContainer();
		const found: WorkspaceLeaf[] = [];
		const add = (l: WorkspaceLeaf) => {
			if (l.getContainer() === container) found.push(l);
		};
		if (container === this.workspace.rootSplit) this.workspace.iterateRootLeaves(add);
		else this.workspace.iterateAllLeaves(add);
		return found;
	}

	/** Whether a leaf is still open in its window (Obsidian has no call that says a leaf was closed). */
	private isOpen(leaf: WorkspaceLeaf): boolean {
		return this.windowLeaves(leaf).includes(leaf);
	}

	/** A leaf in the preview's tab group (the split on the right), the preview's own leaf included. */
	private besidePreview(leaf: WorkspaceLeaf, preview: WorkspaceLeaf): boolean {
		return leaf === preview || leaf.parent === preview.parent;
	}

	/** The note's tab the preview beside belongs to, in the preview's window: the one shown last, else the first note outside the preview's split. */
	private leftNoteTab(preview: WorkspaceLeaf): WorkspaceLeaf | null {
		const leaves = this.windowLeaves(preview);
		const kept = this.noteTab;
		if (kept !== null && kept.view instanceof MarkdownView && !this.besidePreview(kept, preview) && leaves.includes(kept)) return kept;
		return leaves.find((l) => l.view instanceof MarkdownView && !this.besidePreview(l, preview)) ?? null;
	}

	/**
	 * Opens a note on the left of the preview beside (`preview`, its leaf): in the note's tab, or in a
	 * new tab right after it when that one is pinned or `newTab` (the open asked for a new tab), or in a
	 * new split left of the preview when there is no note; the note gets the focus. The new tab is made
	 * in the note's tab group directly (createLeafInParent), so the pinned note is never made active and
	 * no file-open fires for it.
	 */
	private async openLeft(preview: WorkspaceLeaf, file: TFile, newTab = false): Promise<WorkspaceLeaf> {
		const left = this.leftNoteTab(preview);
		let leaf: WorkspaceLeaf;
		if (left === null) leaf = this.workspace.createLeafBySplit(preview, 'vertical', true);
		else if (newTab || left.getViewState().pinned === true) {
			const index = tabIndex(left);
			// past the end (-1): Obsidian puts it last
			leaf = this.workspace.createLeafInParent(left.parent, index < 0 ? -1 : index + 1);
		} else leaf = left;
		await leaf.openFile(file);
		this.noteTab = leaf;
		this.workspace.setActiveLeaf(leaf, { focus: true });
		return leaf;
	}

	/**
	 * Beside: the preview follows a note opened elsewhere. A note opened into the preview's leaf, or
	 * into a tab Obsidian has just made in its tab group, moves to the left first (redirect).
	 */
	follow(file: TFile | null): void {
		if (file === null || file.extension !== 'md' || this.redirecting.has(file.path)) return;
		const stray = this.strayNote(file);
		if (stray !== null) {
			void runAction('website', 'Show on website', () => this.redirect(stray, file));
			return;
		}
		const preview = this.besideView();
		if (preview === null) return;
		const active = this.workspace.getMostRecentLeaf();
		if (active?.view instanceof MarkdownView && !this.besidePreview(active, preview.leaf)) this.noteTab = active;
		if (preview.file === file.path) return;
		void runAction('website', 'Show on website', () => preview.follow(file.path));
	}

	/**
	 * The leaves that showed something at the last layout change (Obsidian sends it 10 ms after a
	 * change, file-open on the next tick: a tab made for an open is not among them yet). Also
	 * remembers the preview beside's leaf, to notice a note opened into it.
	 */
	snapshot(): void {
		this.known.clear();
		this.workspace.iterateAllLeaves((l) => {
			if (l.getViewState().type !== 'empty') this.known.add(l);
		});
		this.besideView();
	}

	/**
	 * A note that an open just put where the preview beside is (desktop only): the preview's own leaf
	 * turned into the note, or a tab Obsidian has just made in the preview's tab group (not there at the
	 * last layout change, nothing to go back to: a click with Cmd/Ctrl while the preview was active, or
	 * every note tab on the left pinned). A tab the user put into that group is never one, and when the
	 * preview shares its tab group with such tabs (say, it was dragged among the notes), nothing is.
	 */
	private strayNote(file: TFile): WorkspaceLeaf | null {
		if (Platform.isMobile) return null;
		const preview = this.besideView();
		const own = this.besideLeaf;
		// the preview's own leaf became the note: no preview beside is left, but its leaf is still open
		if (preview === null) return own !== null && own.view instanceof MarkdownView && own.view.file === file && this.isOpen(own) ? own : null;
		const group = this.windowLeaves(preview.leaf).filter((l) => l !== preview.leaf && l.parent === preview.leaf.parent);
		if (group.some((l) => this.known.has(l))) return null;
		return group.find((l) => l.view instanceof MarkdownView && l.view.file === file && hasNoBackHistory(l)) ?? null;
	}

	/**
	 * Moves a note opened where the preview beside is to the left: the preview's own leaf turns back
	 * into the preview, a tab made in its group closes (the note then opens in a new tab on the left,
	 * as that open asked for one); the note opens on the left and has the focus, and the preview shows
	 * it. While it runs, file-open of that note is not followed (no loop); any other note is, also
	 * while the page's address is still looked up.
	 */
	private async redirect(stray: WorkspaceLeaf, file: TFile): Promise<void> {
		this.redirecting.add(file.path);
		try {
			const preview = this.besideView();
			let shown: Promise<void>;
			if (preview === null) {
				// the view looks the page up as it opens
				shown = stray.setViewState({ type: WEBSITE_VIEW, state: { file: file.path, address: null, beside: true } satisfies WebsiteViewState, active: false });
			} else {
				stray.detach();
				shown = preview.file === file.path ? Promise.resolve() : preview.follow(file.path);
				await this.workspace.revealLeaf(preview.leaf);
			}
			log.debug('A note opened beside the preview moves to the left.');
			await this.openLeft(preview?.leaf ?? stray, file, preview !== null);
			await shown;
		} finally {
			this.redirecting.delete(file.path);
		}
	}

	/** Whether previews are on (Settings → Publishing → Previews). */
	get enabled(): boolean {
		return this.plugin.settings.website.previews;
	}

	/**
	 * Follows Previews: on, the globes are there; off, they go, open previews close (a preview that took a
	 * note's tab turns back into the note) and the local server stops.
	 */
	async apply(): Promise<void> {
		if (this.enabled) {
			this.decorate();
			return;
		}
		this.undecorate();
		// every preview tab, also one Obsidian has not loaded yet (its view is a placeholder, not a WebsiteView)
		for (const leaf of this.workspace.getLeavesOfType(WEBSITE_VIEW)) await closePreviewLeaf(this.plugin, leaf);
		await this.plugin.website.suspend();
	}

	/** A globe in the header of every note view that has none yet (none while previews are off). */
	decorate(): void {
		if (!this.enabled) return;
		const open = new Set<MarkdownView>();
		this.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) return;
			open.add(view);
			if (!this.buttons.has(view)) this.buttons.set(view, view.addAction('globe', 'Show on website', action('website', 'Show on website', () => this.show(leaf))));
		});
		// views closed since: forget them, so they can be freed
		for (const view of [...this.buttons.keys()]) if (!open.has(view)) this.buttons.delete(view);
	}

	/** How many note views have a globe (for tests). */
	get decorated(): number {
		return this.buttons.size;
	}

	/** Takes the header buttons off again (plugin unload). */
	undecorate(): void {
		for (const el of this.buttons.values()) el.remove();
		this.buttons.clear();
	}
}

/** A command that is there only while previews are on. */
function previewCommand(places: WebsitePlaces, name: string, fn: () => Promise<void>, available: () => boolean = () => true): (checking: boolean) => boolean {
	return (checking) => {
		if (!places.enabled || !available()) return false;
		if (!checking) void runAction('website', name, fn);
		return true;
	};
}

export function registerWebsite(plugin: OsbaseCmsPlugin): WebsitePlaces {
	const places = new WebsitePlaces(plugin);
	plugin.registerView(WEBSITE_VIEW, (leaf) => new WebsiteView(leaf, plugin, (view) => places.edit(view)));
	plugin.addCommand({ id: SHOW_ON_WEBSITE, name: 'Show on website', checkCallback: previewCommand(places, 'Show on website', () => places.show()) });
	plugin.addCommand({ id: SWITCH_WEBSITE_TAB, name: 'Switch this tab between note and website', checkCallback: previewCommand(places, 'Switch tab', () => places.switchTab()) });
	plugin.addCommand({
		id: SHOW_WEBSITE_BESIDE,
		name: 'Show on website beside the note',
		checkCallback: previewCommand(places, 'Show on website', () => places.showBeside(plugin.app.workspace.getMostRecentLeaf()), () => !Platform.isMobile),
	});
	plugin.addCommand({ id: OPEN_WEBSITE, name: 'Open website', checkCallback: previewCommand(places, 'Open website', () => places.openHome()) });
	// previews saved in the layout while they were off close at once
	plugin.app.workspace.onLayoutReady(() => {
		places.snapshot();
		void runAction('website', 'Apply previews', () => places.apply());
	});
	plugin.registerEvent(
		plugin.app.workspace.on('layout-change', () => {
			places.decorate();
			places.snapshot();
		}),
	);
	plugin.registerEvent(plugin.app.workspace.on('file-open', (file) => places.enabled && places.follow(file)));
	plugin.register(() => places.undecorate());
	return places;
}
