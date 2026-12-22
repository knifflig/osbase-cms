/**
 * Where the website preview (./views/website.ts) opens, and its commands and buttons:
 *  - the globe in the ribbon and in the header of every note: "Show on website", in the default place
 *    (Settings → Website → Preview in Obsidian; a phone or tablet always uses the note's tab);
 *  - beside (desktop): one split to the right, reused, that follows the note opened in the editor; the
 *    note keeps the focus;
 *  - in the tab: the note's tab turns into its page and back ("Edit note"), so back/forward step between them;
 *  - "Open website" (id open-website, kept from earlier versions): the home page in a preview tab.
 * Every action runs through runAction.
 */
import { MarkdownView, Platform, TFile, type WorkspaceLeaf } from 'obsidian';
import { WebsiteNoNoteError } from '../core/errors';
import { effectivePlace } from '../core/website/preview';
import type OsbaseCmsPlugin from '../main';
import { action, runAction } from './action';
import { WEBSITE_VIEW, WebsiteView, type WebsiteViewState } from './views/website';

export const OPEN_WEBSITE = 'open-website';
export const SHOW_ON_WEBSITE = 'show-on-website';
export const SWITCH_WEBSITE_TAB = 'switch-website-tab';
export const SHOW_WEBSITE_BESIDE = 'show-website-beside';

export class WebsitePlaces {
	/** The header buttons added to note views, removed again on unload. */
	private buttons = new Map<MarkdownView, HTMLElement>();

	constructor(private readonly plugin: OsbaseCmsPlugin) {}

	private get workspace() {
		return this.plugin.app.workspace;
	}

	private previews(): WebsiteView[] {
		return this.workspace.getLeavesOfType(WEBSITE_VIEW).flatMap((l) => (l.view instanceof WebsiteView ? [l.view] : []));
	}

	/** The preview beside the notes, if one is open. */
	besideView(): WebsiteView | null {
		return this.previews().find((v) => v.beside) ?? null;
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
		if (leaf !== null) this.workspace.setActiveLeaf(leaf, { focus: true });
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
			const leaf = this.noteLeaf() ?? this.workspace.getLeaf('tab');
			await leaf.openFile(file);
			this.workspace.setActiveLeaf(leaf, { focus: true });
			return;
		}
		await view.leaf.setViewState({ type: 'markdown', state: { file: file.path, mode: 'source' }, active: true });
	}

	/** The tab of the most recent note in the main area. */
	private noteLeaf(): WorkspaceLeaf | null {
		const recent = this.workspace.getMostRecentLeaf();
		if (recent?.view instanceof MarkdownView) return recent;
		return this.workspace.getLeavesOfType('markdown')[0] ?? null;
	}

	/** Beside: the preview follows a note opened elsewhere. */
	follow(file: TFile | null): void {
		if (file === null || file.extension !== 'md') return;
		const preview = this.besideView();
		if (preview === null || preview.file === file.path) return;
		void runAction('website', 'Show on website', () => preview.follow(file.path));
	}

	/** A globe in the header of every note view that has none yet. */
	decorate(): void {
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

export function registerWebsite(plugin: OsbaseCmsPlugin): WebsitePlaces {
	const places = new WebsitePlaces(plugin);
	plugin.registerView(WEBSITE_VIEW, (leaf) => new WebsiteView(leaf, plugin, (view) => places.edit(view)));
	plugin.addRibbonIcon('globe', 'Show on website', action('website', 'Show on website', () => places.show()));
	plugin.addCommand({ id: SHOW_ON_WEBSITE, name: 'Show on website', callback: action('website', 'Show on website', () => places.show()) });
	plugin.addCommand({ id: SWITCH_WEBSITE_TAB, name: 'Switch this tab between note and website', callback: action('website', 'Switch tab', () => places.switchTab()) });
	plugin.addCommand({
		id: SHOW_WEBSITE_BESIDE,
		name: 'Show on website beside the note',
		checkCallback: (checking) => {
			if (Platform.isMobile) return false;
			if (!checking) void runAction('website', 'Show on website', () => places.showBeside(plugin.app.workspace.getMostRecentLeaf()));
			return true;
		},
	});
	plugin.addCommand({ id: OPEN_WEBSITE, name: 'Open website', callback: action('website', 'Open website', () => places.openHome()) });
	plugin.app.workspace.onLayoutReady(() => places.decorate());
	plugin.registerEvent(plugin.app.workspace.on('layout-change', () => places.decorate()));
	plugin.registerEvent(plugin.app.workspace.on('file-open', (file) => places.follow(file)));
	plugin.register(() => places.undecorate());
	return places;
}
