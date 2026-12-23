/**
 * An in-memory stand-in for the parts of the Obsidian API the plugin uses, for the integration tests
 * (vitest aliases `obsidian` to this file). Behaviour follows Obsidian 1.15 where the plugin relies on
 * it: create fails on a taken path or a missing folder, processFrontMatter fails on invalid YAML,
 * renameFile moves a folder with its contents.
 *
 * Notes are held as frontmatter objects plus a body; `getFileCache` reads them back. Test helpers
 * (`MockApp.note`, `Notice.shown`, `Modal.opened`, …) let tests set up a vault and look at the UI.
 */

// --- files ------------------------------------------------------------------------------------

export function normalizePath(path: string): string {
	const p = path.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
	return p === '' ? '/' : p;
}

export abstract class TAbstractFile {
	parent: TFolder | null = null;
	constructor(public path: string) {}
	get name(): string {
		return this.path.slice(this.path.lastIndexOf('/') + 1);
	}
}

export class TFile extends TAbstractFile {
	stat = { ctime: 0, mtime: 0, size: 0 };
	get extension(): string {
		const dot = this.name.lastIndexOf('.');
		return dot < 0 ? '' : this.name.slice(dot + 1);
	}
	get basename(): string {
		const dot = this.name.lastIndexOf('.');
		return dot < 0 ? this.name : this.name.slice(0, dot);
	}
}

export class TFolder extends TAbstractFile {
	/** The vault the folder is in (set by Vault), for its children. */
	vault: Vault | null = null;
	get children(): TAbstractFile[] {
		return this.vault === null ? [] : [...this.vault.entries.values()].filter((f) => f.parent === this);
	}
	isRoot(): boolean {
		return this.path === '/';
	}
}

/** The config folder's files (DataAdapter). */
export class MemoryAdapter {
	files = new Map<string, string>();
	folders = new Set<string>();
	/** Paths whose writes fail (a full disk, a locked file). */
	failing = new Set<string>();

	async exists(path: string): Promise<boolean> {
		return this.files.has(path) || this.folders.has(path);
	}
	async mkdir(path: string): Promise<void> {
		this.folders.add(path);
	}
	async append(path: string, text: string): Promise<void> {
		if (this.failing.has(path) || [...this.failing].some((f) => path.startsWith(f + '/'))) throw new Error(`EACCES: ${path}`);
		this.files.set(path, (this.files.get(path) ?? '') + text);
	}
	async read(path: string): Promise<string> {
		const t = this.files.get(path);
		if (t === undefined) throw new Error(`ENOENT: ${path}`);
		return t;
	}
	async readBinary(path: string): Promise<ArrayBuffer> {
		const bytes = this.binaries.get(path) ?? (this.files.has(path) ? new TextEncoder().encode(this.files.get(path)) : undefined);
		if (bytes === undefined) throw new Error(`ENOENT: ${path}`);
		return bytes.slice().buffer;
	}
	async stat(path: string): Promise<{ size: number } | null> {
		const t = this.files.get(path);
		return t === undefined ? null : { size: t.length };
	}
	async list(dir: string): Promise<{ files: string[]; folders: string[] }> {
		const parent = (p: string) => p.slice(0, p.lastIndexOf('/'));
		return { files: [...this.files.keys()].filter((p) => parent(p) === dir), folders: [...this.folders].filter((p) => parent(p) === dir) };
	}
	async remove(path: string): Promise<void> {
		if (this.failing.has(path)) throw new Error(`EBUSY: ${path}`);
		this.files.delete(path);
	}
	/** Binary files (writeBinary), by path. */
	binaries = new Map<string, Uint8Array>();
	async write(path: string, text: string): Promise<void> {
		if ([...this.failing].some((f) => path === f || path.startsWith(f + '/'))) throw new Error(`EACCES: ${path}`);
		this.files.set(path, text);
	}
	async writeBinary(path: string, data: ArrayBuffer): Promise<void> {
		if ([...this.failing].some((f) => path === f || path.startsWith(f + '/'))) throw new Error(`EACCES: ${path}`);
		this.binaries.set(path, new Uint8Array(data));
		this.files.set(path, new TextDecoder().decode(data));
	}
	/** Every path below a folder (files and folders). */
	private below(dir: string): string[] {
		return [...this.files.keys(), ...this.folders].filter((p) => p.startsWith(dir + '/'));
	}
	async rmdir(path: string, _recursive: boolean): Promise<void> {
		for (const p of this.below(path)) {
			this.files.delete(p);
			this.binaries.delete(p);
			this.folders.delete(p);
		}
		this.folders.delete(path);
	}
	async rename(from: string, to: string): Promise<void> {
		for (const p of this.below(from)) {
			const n = to + p.slice(from.length);
			const text = this.files.get(p);
			const bytes = this.binaries.get(p);
			if (text !== undefined) this.files.set(n, text);
			if (bytes !== undefined) this.binaries.set(n, bytes);
			if (this.folders.has(p)) this.folders.add(n);
			this.files.delete(p);
			this.binaries.delete(p);
			this.folders.delete(p);
		}
		this.folders.delete(from);
		this.folders.add(to);
	}
	getResourcePath(path: string): string {
		return `app://local/vault/${path}?1700000000`;
	}
}

interface Note {
	frontmatter: Record<string, unknown> | undefined;
	body: string;
	embeds: Array<{ link: string; original: string }>;
	/** processFrontMatter fails, as on invalid YAML. */
	badYaml?: boolean;
}

export class Vault {
	configDir = '.obsidian';
	getName(): string {
		return 'Test vault';
	}
	adapter = new MemoryAdapter();
	entries = new Map<string, TAbstractFile>();
	notes = new Map<string, Note>();
	/** Paths where create fails (characters the platform refuses). */
	refuse = new Set<string>();
	private handlers = new Map<string, ((...args: unknown[]) => unknown)[]>();

	constructor() {
		const root = new TFolder('/');
		root.vault = this;
		this.entries.set('/', root);
	}

	/** Vault events (create, modify, delete, rename), as Obsidian's Events. */
	on(name: string, cb: (...args: never[]) => unknown): { name: string; cb: unknown } {
		const list = this.handlers.get(name) ?? [];
		list.push(cb as (...args: unknown[]) => unknown);
		this.handlers.set(name, list);
		return { name, cb };
	}
	offref(ref: { name: string; cb: unknown }): void {
		this.handlers.set(ref.name, (this.handlers.get(ref.name) ?? []).filter((h) => h !== ref.cb));
	}
	trigger(name: string, ...args: unknown[]): void {
		for (const h of this.handlers.get(name) ?? []) h(...args);
	}
	async modify(file: TFile, body: string): Promise<void> {
		this.notes.set(file.path, parseNote(body));
		this.trigger('modify', file);
	}
	async process(file: TFile, fn: (text: string) => string): Promise<string> {
		const text = fn(await this.read(file));
		await this.modify(file, text);
		return text;
	}
	async cachedRead(file: TFile): Promise<string> {
		return this.read(file);
	}
	/** Obsidian's own attachment path (internal API): the vault root, as "Default location" vault root. */
	async getAvailablePathForAttachments(name: string, extension: string, _note: TFile | null): Promise<string> {
		let path = `${name}.${extension}`;
		for (let i = 1; this.entries.has(path); i++) path = `${name} ${i}.${extension}`;
		return path;
	}

	getAbstractFileByPath(path: string): TAbstractFile | null {
		return this.entries.get(normalizePath(path)) ?? null;
	}
	getFileByPath(path: string): TFile | null {
		const f = this.getAbstractFileByPath(path);
		return f instanceof TFile ? f : null;
	}
	getFolderByPath(path: string): TFolder | null {
		const f = this.getAbstractFileByPath(path);
		return f instanceof TFolder ? f : null;
	}
	getRoot(): TFolder {
		return this.entries.get('/') as TFolder;
	}
	/** Obsidian's Vault.recurseChildren: the folder, then every file and folder below it. */
	static recurseChildren(root: TFolder, cb: (file: TAbstractFile) => unknown): void {
		cb(root);
		for (const c of root.children) {
			if (c instanceof TFolder) Vault.recurseChildren(c, cb);
			else cb(c);
		}
	}
	getFiles(): TFile[] {
		return [...this.entries.values()].filter((f): f is TFile => f instanceof TFile);
	}
	getMarkdownFiles(): TFile[] {
		return this.getFiles().filter((f) => f.extension === 'md');
	}
	private parentOf(path: string): TFolder {
		const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '/';
		const folder = this.getFolderByPath(dir);
		if (folder === null) throw new Error(`ENOENT: no folder ${dir}`);
		return folder;
	}
	async createFolder(path: string): Promise<TFolder> {
		const p = normalizePath(path);
		if (this.entries.has(p)) throw new Error('Folder already exists.');
		const parts = p.split('/');
		for (let i = 1; i < parts.length; i++) {
			const sub = parts.slice(0, i).join('/');
			if (!this.entries.has(sub)) await this.createFolder(sub);
		}
		const folder = new TFolder(p);
		folder.vault = this;
		folder.parent = this.parentOf(p);
		this.entries.set(p, folder);
		return folder;
	}
	async create(path: string, body: string): Promise<TFile> {
		const p = normalizePath(path);
		if (this.entries.has(p)) throw new Error('File already exists.');
		if (this.refuse.has(p)) throw new Error(`EINVAL: ${p}`);
		const file = new TFile(p);
		file.parent = this.parentOf(p);
		this.entries.set(p, file);
		this.notes.set(p, parseNote(body));
		this.trigger('create', file);
		return file;
	}
	/** Files made with createBinary, by path. */
	binaries = new Map<string, Uint8Array>();
	async createBinary(path: string, data: ArrayBuffer): Promise<TFile> {
		const p = normalizePath(path);
		if (this.entries.has(p)) throw new Error('File already exists.');
		if (this.refuse.has(p)) throw new Error(`EINVAL: ${p}`);
		const file = new TFile(p);
		file.parent = this.parentOf(p);
		this.entries.set(p, file);
		this.binaries.set(p, new Uint8Array(data));
		this.trigger('create', file);
		return file;
	}
	async read(file: TFile): Promise<string> {
		const n = this.notes.get(file.path);
		return n === undefined ? '' : serialize(n);
	}
	getResourcePath(file: TFile): string {
		return `app://local/${file.path}`;
	}
	/** Moves a file or a folder with everything in it. */
	rename(file: TAbstractFile, to: string): void {
		const from = file.path;
		const target = normalizePath(to);
		if (this.entries.has(target)) throw new Error('Destination file already exists!');
		for (const [p, f] of [...this.entries]) {
			if (p !== from && !p.startsWith(from + '/')) continue;
			const np = target + p.slice(from.length);
			this.entries.delete(p);
			f.path = np;
			this.entries.set(np, f);
			const note = this.notes.get(p);
			if (note !== undefined) {
				this.notes.delete(p);
				this.notes.set(np, note);
			}
		}
		file.parent = this.parentOf(target);
	}
}

/** `---\nkey: value\n---\nbody`: a small YAML subset (scalars and quoted strings), enough for the plugin's own notes. */
function parseNote(text: string): Note {
	const m = /^---\n([\s\S]*?)\n?---\n?([\s\S]*)$/.exec(text);
	if (m === null) return { frontmatter: undefined, body: text, embeds: embedsOf(text) };
	const fm: Record<string, unknown> = {};
	for (const line of (m[1] ?? '').split('\n')) {
		const kv = /^([^:]+):\s*(.*)$/.exec(line);
		if (kv === null) continue;
		const raw = (kv[2] ?? '').trim();
		fm[kv[1]!.trim()] = raw === '' ? null : raw === 'true' ? true : raw === 'false' ? false : /^".*"$/.test(raw) ? raw.slice(1, -1) : raw;
	}
	return { frontmatter: fm, body: m[2] ?? '', embeds: embedsOf(m[2] ?? '') };
}

function embedsOf(body: string): Note['embeds'] {
	return [...body.matchAll(/!\[\[([^\]|#]+)[^\]]*\]\]/g)].map((x) => ({ link: x[1]!, original: x[0] }));
}

function serialize(n: Note): string {
	if (n.frontmatter === undefined) return n.body;
	return `---\n${Object.entries(n.frontmatter).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n${n.body}`;
}

export class MetadataCache {
	unresolvedLinks: Record<string, Record<string, number>> = {};
	/**
	 * As real Obsidian: processFrontMatter returns before the cache has read the note again. While
	 * true, the cache keeps a note's old properties after processFrontMatter until `index()` reads
	 * them and triggers `changed` (false: the cache is always up to date).
	 */
	lag = false;
	/** Old properties of the notes written while `lag` is on, until `index()`. */
	private stale = new Map<string, Record<string, unknown> | undefined>();
	private handlers = new Map<string, ((...args: unknown[]) => unknown)[]>();
	constructor(private vault: Vault) {}

	getFileCache(file: TFile): { frontmatter?: Record<string, unknown>; embeds?: Note['embeds'] } | null {
		const n = this.vault.notes.get(file.path);
		if (n === undefined) return null;
		if (this.stale.has(file.path)) return { frontmatter: this.stale.get(file.path), embeds: n.embeds };
		return { frontmatter: n.frontmatter, embeds: n.embeds };
	}
	/** Called by processFrontMatter before it changes a note. */
	written(file: TFile, before: Record<string, unknown> | undefined): void {
		if (this.lag && !this.stale.has(file.path)) this.stale.set(file.path, before === undefined ? undefined : structuredClone(before));
	}
	/** Reads the notes written while `lag` is on and triggers `changed` for each. */
	index(): void {
		const paths = [...this.stale.keys()];
		this.stale.clear();
		for (const path of paths) {
			const file = this.vault.getFileByPath(path);
			if (file !== null) this.trigger('changed', file, '', this.getFileCache(file));
		}
	}
	on(name: string, cb: (...args: never[]) => unknown): { name: string; cb: unknown } {
		const list = this.handlers.get(name) ?? [];
		list.push(cb as (...args: unknown[]) => unknown);
		this.handlers.set(name, list);
		return { name, cb };
	}
	offref(ref: { name: string; cb: unknown }): void {
		this.handlers.set(ref.name, (this.handlers.get(ref.name) ?? []).filter((h) => h !== ref.cb));
	}
	trigger(name: string, ...args: unknown[]): void {
		for (const h of this.handlers.get(name) ?? []) h(...args);
	}
	/** How many handlers listen to an event (tests check that none is left behind). */
	listeners(name: string): number {
		return (this.handlers.get(name) ?? []).length;
	}
	getFirstLinkpathDest(linkpath: string, _source: string): TFile | null {
		const l = linkpath.trim();
		return (
			this.vault.getFileByPath(l) ??
			this.vault.getFileByPath(`${l}.md`) ??
			this.vault.getFiles().find((f) => f.basename === l || f.name === l) ??
			null
		);
	}
	fileToLinktext(file: TFile, _source: string, omitMd = true): string {
		// as Obsidian: the shortest unique name; notes are compared without .md, other files with their extension
		const key = (f: TFile) => (f.extension === 'md' ? f.basename : f.name);
		const unique = this.vault.getFiles().filter((f) => key(f) === key(file)).length === 1;
		const text = unique ? file.name : file.path;
		return omitMd ? text.replace(/\.md$/, '') : text;
	}
}

export class FileManager {
	constructor(private vault: Vault, private cache?: MetadataCache) {}

	async processFrontMatter(file: TFile, fn: (fm: Record<string, unknown>) => void): Promise<void> {
		const n = this.vault.notes.get(file.path);
		if (n === undefined) throw new Error(`ENOENT: ${file.path}`);
		if (n.badYaml === true) throw new Error('YAMLParseError: bad indentation');
		this.cache?.written(file, n.frontmatter);
		const fm = n.frontmatter ?? {};
		fn(fm);
		n.frontmatter = fm;
	}
	async renameFile(file: TAbstractFile, to: string): Promise<void> {
		this.vault.rename(file, to);
	}
}

export class Workspace {
	activeFile: TFile | null = null;
	opened: string[] = [];
	/** openFile fails (e.g. the view type is not available). */
	failOpen = false;
	handlers = new Map<string, Array<(...args: unknown[]) => void>>();
	containerEl = new El('div');

	getActiveFile(): TFile | null {
		return this.activeFile;
	}
	revealed: WorkspaceLeaf[] = [];
	/** How each new leaf was asked for: 'tab', 'split:vertical', … */
	made: string[] = [];
	/** The leaf made active last (setActiveLeaf, or setViewState with active: true). */
	active: WorkspaceLeaf | null = null;
	/** The main window's container (Workspace.rootSplit); a pop-out window has one of its own. */
	rootSplit = new WorkspaceContainer();
	/** The main area's first tab group; a split makes a new one, a new tab joins the active leaf's. */
	rootGroup = new TabGroup(this.rootSplit);
	/** The file the last file-open told (Obsidian's lastActiveFile). */
	private lastActiveFile: TFile | null = null;
	/** Counts activations: a leaf's activeTime, as Obsidian's. */
	private clock = 0;
	getLeaf(where?: 'tab' | 'split' | boolean, direction?: string): WorkspaceLeaf {
		this.made.push(where === 'split' ? `split:${direction ?? ''}` : String(where ?? 'tab'));
		const near = this.active?.parent ?? this.rootGroup;
		const group = where === 'split' ? new TabGroup(near.container) : near;
		const leaf = new WorkspaceLeaf(this, group);
		this.leaves.push(leaf);
		return leaf;
	}
	/** As Obsidian's createLeafBySplit: a new leaf in a new tab group beside `leaf`. */
	createLeafBySplit(near: WorkspaceLeaf, direction = 'vertical', before = false): WorkspaceLeaf {
		this.made.push(`split:${direction}${before ? ':before' : ''}`);
		const leaf = new WorkspaceLeaf(this, new TabGroup(near.parent.container));
		this.leaves.push(leaf);
		return leaf;
	}
	/** As Obsidian's createLeafInParent (1.15): a new leaf at `index` of a tab group (past the end: last), made active. */
	createLeafInParent(parent: TabGroup, index: number): WorkspaceLeaf {
		this.made.push(`in-parent:${index}`);
		const leaf = new WorkspaceLeaf(this, parent, index);
		this.leaves.push(leaf);
		this.setActiveLeaf(leaf);
		return leaf;
	}
	/** As Obsidian's openPopoutLeaf: a new leaf in a tab group of a new pop-out window. */
	openPopoutLeaf(): WorkspaceLeaf {
		this.made.push('window');
		const leaf = new WorkspaceLeaf(this, new TabGroup(new WorkspaceContainer()));
		this.leaves.push(leaf);
		return leaf;
	}
	/**
	 * As Obsidian's getUnpinnedLeaf (1.15): the active leaf if it can navigate, else the most recent leaf
	 * that can and is its group's current tab, else a new leaf in the most recent leaf's group; made active.
	 */
	getUnpinnedLeaf(): WorkspaceLeaf {
		let leaf = this.active !== null && !this.active.detached && this.active.canNavigate() ? this.active : null;
		// it looks in the active leaf's window only
		const container = this.active?.getContainer() ?? this.rootSplit;
		const inside = this.leaves.filter((l) => !l.detached && !l.side && l.getContainer() === container);
		if (leaf === null) {
			for (const l of inside) {
				if (!l.canNavigate() || l.parent.current() !== l) continue;
				if (leaf === null || leaf.activeTime < l.activeTime) leaf = l;
			}
		}
		if (leaf === null) {
			this.made.push('unpinned');
			leaf = new WorkspaceLeaf(this, this.mostRecent(inside)?.parent ?? this.rootGroup);
			this.leaves.push(leaf);
		}
		this.setActiveLeaf(leaf);
		return leaf;
	}
	/**
	 * A click on a file in the file explorer, as Obsidian's (1.15): getLeaf(false), or with Cmd/Ctrl
	 * getLeaf(true) (a new tab in the most recent leaf's tab group, made active as with "Focus new
	 * tabs"), openFile, the most recent leaf focused.
	 */
	async clickInExplorer(file: TFile, o: { newTab?: boolean } = {}): Promise<void> {
		let leaf: WorkspaceLeaf;
		if (o.newTab === true) {
			this.made.push('tab');
			const group = this.getMostRecentLeaf()?.parent ?? this.rootGroup;
			leaf = new WorkspaceLeaf(this, group);
			this.leaves.push(leaf);
			this.setActiveLeaf(leaf);
		} else leaf = this.getUnpinnedLeaf();
		await leaf.openFile(file);
		const recent = this.getMostRecentLeaf();
		if (recent !== null) this.setActiveLeaf(recent, { focus: true });
	}
	/** The visible leaf (its group's current tab) with the highest activeTime, else the first. */
	private mostRecent(leaves: WorkspaceLeaf[]): WorkspaceLeaf | null {
		let found: WorkspaceLeaf | null = null;
		for (const l of leaves) if (l.parent.current() === l && (found === null || found.activeTime < l.activeTime)) found = l;
		return found ?? leaves[0] ?? null;
	}
	/** As Obsidian's (1.15): of the main area and the pop-out windows (not the sidebars). */
	getMostRecentLeaf(): WorkspaceLeaf | null {
		return this.mostRecent(this.leaves.filter((l) => !l.detached && !l.side));
	}
	/**
	 * As Obsidian's (1.15): makes a leaf active (again: nothing), then active-leaf-change and, when the
	 * active file changed, file-open (Obsidian runs both on the next tick; here at once).
	 */
	setActiveLeaf(leaf: WorkspaceLeaf, _o?: { focus?: boolean }): void {
		if (this.active === leaf) return;
		this.active = leaf;
		leaf.activeTime = ++this.clock;
		this.activeLeafEvents();
	}
	/** As Obsidian's activeLeafEvents: the active file is the active leaf's, or, for a view without navigation, the most recent navigable leaf's. */
	activeLeafEvents(): void {
		this.trigger('active-leaf-change', this.active);
		let from = this.active !== null && this.active.view?.navigation !== false ? this.active : null;
		if (from === null) for (const l of this.leaves) if (!l.detached && (l.view?.navigation ?? true) && (from === null || from.activeTime < l.activeTime)) from = l;
		const file = from?.view instanceof MarkdownView ? from.view.file : null;
		if (file === this.lastActiveFile) return;
		this.lastActiveFile = file;
		this.trigger('file-open', file);
	}
	iterateAllLeaves(cb: (leaf: WorkspaceLeaf) => unknown): void {
		for (const l of [...this.leaves]) if (!l.detached) cb(l);
	}
	private rootLeaves(): WorkspaceLeaf[] {
		return this.leaves.filter((l) => !l.detached && !l.side && l.getContainer() === this.rootSplit);
	}
	/** The leaves of the main area (not the sidebars). */
	iterateRootLeaves(cb: (leaf: WorkspaceLeaf) => unknown): void {
		for (const l of this.rootLeaves()) cb(l);
	}
	async revealLeaf(leaf: WorkspaceLeaf): Promise<void> {
		this.revealed.push(leaf);
	}
	on(name: string, cb: (...args: unknown[]) => void): { name: string } {
		this.handlers.set(name, [...(this.handlers.get(name) ?? []), cb]);
		return { name };
	}
	trigger(name: string, ...args: unknown[]): void {
		for (const cb of this.handlers.get(name) ?? []) cb(...args);
	}
	onLayoutReady(cb: () => void): void {
		cb();
	}
	/** View creators by type (Plugin.registerView) and the side leaves made with ensureSideLeaf. */
	viewCreators = new Map<string, (leaf: WorkspaceLeaf) => ItemView>();
	leaves: WorkspaceLeaf[] = [];
	links: string[] = [];
	async ensureSideLeaf(type: string, _side: 'left' | 'right', _o?: { active?: boolean; reveal?: boolean }): Promise<WorkspaceLeaf> {
		const found = this.getLeavesOfType(type)[0];
		if (found !== undefined) return found;
		const create = this.viewCreators.get(type);
		if (create === undefined) throw new Error(`No view registered for ${type}`);
		const leaf = new WorkspaceLeaf();
		leaf.side = true;
		leaf.view = create(leaf);
		this.leaves.push(leaf);
		await (leaf.view as unknown as { onOpen: () => Promise<void> }).onOpen();
		return leaf;
	}
	getLeavesOfType(type: string): WorkspaceLeaf[] {
		return this.leaves.filter((l) => l.view?.getViewType() === type);
	}
	async openLinkText(link: string): Promise<void> {
		this.links.push(link);
	}
}

/** A window's container: the main window's (rootSplit) or a pop-out window's. */
export class WorkspaceContainer {}

/** A tab group: its leaves; the current tab is the one made active last. */
export class TabGroup {
	constructor(readonly container: WorkspaceContainer = new WorkspaceContainer()) {}
	get children(): WorkspaceLeaf[] {
		return this.members.filter((l) => !l.detached);
	}
	members: WorkspaceLeaf[] = [];
	current(): WorkspaceLeaf | null {
		let found: WorkspaceLeaf | null = null;
		for (const l of this.children) if (found === null || found.activeTime < l.activeTime) found = l;
		return found;
	}
}

export class WorkspaceLeaf {
	view: ItemView | null = null;
	detached = false;
	pinned = false;
	/** A sidebar leaf (ensureSideLeaf), not in the main area. */
	side = false;
	activeTime = 0;
	/** Header redraws (updateHeader, internal). */
	headerUpdates = 0;
	parent: TabGroup;
	/** As Obsidian's leaf.history: the states it went back from (a new leaf has none). */
	history = { backHistory: [] as unknown[], forwardHistory: [] as unknown[] };
	constructor(
		private workspace?: Workspace,
		parent?: TabGroup,
		index = -1,
	) {
		this.parent = parent ?? workspace?.rootGroup ?? new TabGroup();
		if (index < 0 || index >= this.parent.members.length) this.parent.members.push(this);
		else this.parent.members.splice(index, 0, this);
	}
	/** As Obsidian's: the window (root or pop-out) the leaf is in. */
	getContainer(): WorkspaceContainer {
		return this.parent.container;
	}
	/** Moves the leaf into another tab group (a drag of its tab). */
	moveTo(group: TabGroup): void {
		this.parent.members = this.parent.members.filter((l) => l !== this);
		this.parent = group;
		group.members.push(this);
	}
	/** As Obsidian's: a view with navigation in a leaf not pinned. */
	canNavigate(): boolean {
		return this.view === null ? true : this.view.navigation && !this.pinned;
	}
	setPinned(pinned: boolean): void {
		this.pinned = pinned;
	}
	/** As Obsidian's: a registered view, a note (markdown) or an empty view; the old view is closed. */
	async setViewState(vs: { type: string; state?: Record<string, unknown>; active?: boolean }): Promise<void> {
		const ws = this.workspace;
		const same = this.view?.getViewType() === vs.type && vs.type !== 'markdown';
		// a leaf that showed something keeps it in its history (back)
		if (this.view !== null && !(this.view instanceof EmptyView)) this.history.backHistory.push(this.getViewState());
		if (!same) {
			const old = this.view;
			if (old !== null) await (old as unknown as { onClose: () => Promise<void> }).onClose();
			const create = ws?.viewCreators.get(vs.type);
			if (create !== undefined) this.view = create(this);
			else if (vs.type === 'markdown') {
				const path = String(vs.state?.['file'] ?? '');
				this.view = new MarkdownView(this, (currentApp.vault.getFileByPath(path) ?? null) as TFile | null);
			} else this.view = new EmptyView(this);
			await (this.view as unknown as { onOpen: () => Promise<void> }).onOpen();
		}
		if (ws !== undefined && !ws.leaves.includes(this)) ws.leaves.push(this);
		await (this.view as unknown as { setState: (s: unknown, r: unknown) => Promise<void> }).setState(vs.state ?? {}, { history: false });
		if (vs.active === true && ws !== undefined) ws.setActiveLeaf(this);
	}
	async openFile(f: TFile): Promise<void> {
		if (this.workspace?.failOpen === true) throw new Error('No view for this file');
		this.workspace?.opened.push(f.path);
		await this.setViewState({ type: 'markdown', state: { file: f.path } });
		// as Obsidian's: file-open only when the active file changed
		if (this.workspace !== undefined && this.workspace.active === this) this.workspace.activeLeafEvents();
	}
	updateHeader(): void {
		this.headerUpdates++;
	}
	/** As Obsidian's: the view's type and state (a deferred view's state is the one saved in the layout). */
	getViewState(): { type: string; state: Record<string, unknown>; pinned?: boolean } {
		return { type: this.view?.getViewType() ?? 'empty', state: this.view?.getState() ?? {}, ...(this.pinned ? { pinned: true } : {}) };
	}
	detach(): void {
		this.detached = true;
		if (this.workspace !== undefined) this.workspace.leaves = this.workspace.leaves.filter((l) => l !== this);
	}
}

export class App {
	vault = new Vault();
	metadataCache = new MetadataCache(this.vault);
	fileManager = new FileManager(this.vault, this.metadataCache);
	workspace = new Workspace();
	plugins: {
		manifests: Record<string, { version?: string; name?: string }>;
		enabledPlugins: Set<string>;
		plugins: Record<string, unknown>;
		/** Ids in the order they were turned off and on again (Plugins.disablePlugin / enablePlugin). */
		reloads: string[];
		disablePlugin: (id: string) => Promise<void>;
		enablePlugin: (id: string) => Promise<boolean>;
	} = {
		manifests: {},
		enabledPlugins: new Set(),
		plugins: {},
		reloads: [],
		async disablePlugin(id: string) {
			this.reloads.push(`off:${id}`);
		},
		async enablePlugin(id: string) {
			this.reloads.push(`on:${id}`);
			return true;
		},
	};
	metadataTypeManager: { types: Record<string, string>; setType?: (name: string, type: string) => void } = {
		types: {},
		setType(name: string, type: string) {
			this.types[name] = type;
		},
	};
	local = new Map<string, unknown>();

	loadLocalStorage(key: string): unknown {
		return this.local.get(key) ?? null;
	}
	saveLocalStorage(key: string, value: unknown): void {
		this.local.set(key, value);
	}
}

/** Test helpers on top of App. */
export class MockApp extends App {
	/** Creates a note (and its folders) with frontmatter and body. */
	async note(path: string, frontmatter: Record<string, unknown> | undefined = {}, body = ''): Promise<TFile> {
		const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
		if (dir !== '' && this.vault.getAbstractFileByPath(dir) === null) await this.vault.createFolder(dir);
		const file = await this.vault.create(path, body);
		const n = this.vault.notes.get(file.path)!;
		n.frontmatter = frontmatter;
		return file;
	}
	async folder(path: string): Promise<void> {
		if (this.vault.getAbstractFileByPath(path) === null) await this.vault.createFolder(path);
	}
	frontmatter(path: string): Record<string, unknown> | undefined {
		return this.vault.notes.get(normalizePath(path))?.frontmatter;
	}
	enablePlugin(id: string, version = '1.0.0', instance: unknown = {}): void {
		this.plugins.manifests[id] = { version };
		this.plugins.enabledPlugins.add(id);
		this.plugins.plugins[id] = instance;
	}
}

// --- UI ---------------------------------------------------------------------------------------

type ElOptions = { text?: string; cls?: string; href?: string; attr?: Record<string, string> };

/** The window of a mock iframe: location.replace sets href and hash. */
function frameWindow(): { location: { href: string; hash: string; replaced: string[]; replace: (url: string) => void } } {
	const location = {
		href: '',
		hash: '',
		replaced: [] as string[],
		replace(url: string) {
			this.replaced.push(url);
			this.href = url;
			this.hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
		},
	};
	return { location };
}

/** A tiny DOM element: enough for modals, settings rows and the Log tab. */
export class El {
	children: El[] = [];
	text = '';
	value = '';
	cls: string | undefined;
	attrs: Record<string, string> = {};
	listeners = new Map<string, Array<(e: { preventDefault: () => void; key?: string }) => void>>();
	/** Shared by an element and those made in it, as a document is; `defaultView` is its window. */
	ownerDocument: { querySelector: (s: string) => El | null; defaultView?: Window } = { querySelector: (_s: string): El | null => null };
	/** The element's window, as Obsidian's `el.win`: its document's window (a pop-out has its own). */
	get win(): Window {
		return this.ownerDocument.defaultView ?? window;
	}
	classes = new Set<string>();
	/** false after toggle(false); isShown() reports it. */
	shown = true;
	/** The component that made this element (ButtonComponent, DropdownComponent). */
	component: unknown;
	/** An iframe's source and window (tests give it a window). */
	src = '';
	/** An iframe's window: its location records replace(), as a cross-origin frame allows. */
	contentWindow: unknown = null;
	removed = false;

	constructor(public tag: string, o?: ElOptions) {
		if (tag === 'iframe') this.contentWindow = frameWindow();
		this.text = o?.text ?? '';
		this.cls = o?.cls;
		if (o?.href !== undefined) this.attrs['href'] = o.href;
		Object.assign(this.attrs, o?.attr ?? {});
	}
	createEl(tag: string, o?: ElOptions): El {
		const e = new El(tag, o);
		e.ownerDocument = this.ownerDocument;
		this.children.push(e);
		return e;
	}
	createDiv(o?: ElOptions): El {
		return this.createEl('div', o);
	}
	/** The shadow root (attachShadow); the mock also lists it as a child, so finders and text walks reach into it. */
	shadowRoot: El | null = null;
	/** A shadow root's stylesheets (CSSStyleSheet, tests/setup.ts). */
	adoptedStyleSheets: unknown[] = [];
	attachShadow(_o: { mode: string }): El {
		const root = new El('#shadow-root');
		root.ownerDocument = this.ownerDocument;
		this.shadowRoot = root;
		this.children.push(root);
		return root;
	}
	createSpan(o?: ElOptions): El {
		return this.createEl('span', o);
	}
	addClass(...c: string[]): void {
		for (const x of c) this.classes.add(x);
	}
	removeClass(...c: string[]): void {
		for (const x of c) this.classes.delete(x);
	}
	toggleClass(c: string, on: boolean): void {
		if (on) this.classes.add(c);
		else this.classes.delete(c);
	}
	hasClass(c: string): boolean {
		return this.classes.has(c);
	}
	setAttr(k: string, v: string): void {
		this.attrs[k] = v;
	}
	toggle(show: boolean): void {
		this.shown = show;
	}
	isShown(): boolean {
		return this.shown;
	}
	/** Custom properties set with setCssProps. */
	css: Record<string, string> = {};
	setCssProps(props: Record<string, string>): void {
		Object.assign(this.css, props);
	}
	setText(t: string): void {
		this.text = t;
	}
	appendText(t: string): void {
		this.text += t;
	}
	prepend(e: El): void {
		this.children = [e, ...this.children.filter((c) => c !== e)];
	}
	empty(): void {
		this.children = [];
	}
	/** focus() was called on it (tests read it). */
	focused = false;
	focus(): void {
		this.focused = true;
	}
	remove(): void {
		this.removed = true;
	}
	/** Selects the text of a textarea (CopyModal). */
	select(): void {
		this.attrs['selected'] = 'true';
	}
	click(): void {
		this.dispatch('click');
	}
	addEventListener(type: string, cb: (e: { preventDefault: () => void; key?: string }) => void): void {
		this.listeners.set(type, [...(this.listeners.get(type) ?? []), cb]);
	}
	dispatch(type: string, extra: { key?: string } = {}): void {
		for (const cb of this.listeners.get(type) ?? []) cb({ preventDefault: () => {}, ...extra });
	}
	/** Every text below this element, depth first. */
	allText(): string[] {
		return [this.text, ...this.children.flatMap((c) => c.allText())].filter((t) => t !== '');
	}
	find(pred: (e: El) => boolean): El | null {
		if (pred(this)) return this;
		for (const c of this.children) {
			const hit = c.find(pred);
			if (hit !== null) return hit;
		}
		return null;
	}
}

export class Notice {
	static shown: string[] = [];
	constructor(public message: string | DocumentFragment) {
		Notice.shown.push(String(message));
	}
	hide(): void {}
	setMessage(m: string): this {
		this.message = m;
		return this;
	}
}

export class ButtonComponent {
	text = '';
	tooltip = '';
	buttonEl: El;
	private cb: (() => unknown) | null = null;
	constructor(containerEl?: El) {
		this.buttonEl = containerEl?.createEl('button') ?? new El('button');
		this.buttonEl.component = this;
	}
	setTooltip(t: string): this {
		this.tooltip = t;
		return this;
	}
	setButtonText(t: string): this {
		this.text = t;
		return this;
	}
	setCta(): this {
		return this;
	}
	setDestructive(): this {
		return this;
	}
	setIcon(): this {
		return this;
	}
	disabled = false;
	setDisabled(d: boolean): this {
		this.disabled = d;
		return this;
	}
	onClick(cb: () => unknown): this {
		this.cb = cb;
		return this;
	}
	click(): void {
		if (!this.disabled) this.cb?.();
	}
}

/** An icon button (Setting.addExtraButton): its icon, tooltip and click. */
export class ExtraButtonComponent {
	icon = '';
	tooltip = '';
	extraSettingsEl = new El('div');
	private cb: (() => unknown) | null = null;
	setIcon(icon: string): this {
		this.icon = icon;
		this.extraSettingsEl.attrs['data-icon'] = icon;
		return this;
	}
	setTooltip(t: string): this {
		this.tooltip = t;
		return this;
	}
	onClick(cb: () => unknown): this {
		this.cb = cb;
		return this;
	}
	click(): void {
		this.cb?.();
	}
}

export class DropdownComponent {
	selectEl: El;
	options: Record<string, string> = {};
	private value = '';
	private cb: ((v: string) => unknown) | null = null;
	constructor(containerEl: El) {
		this.selectEl = containerEl.createEl('select');
		this.selectEl.component = this;
	}
	addOptions(o: Record<string, string>): this {
		Object.assign(this.options, o);
		return this;
	}
	setValue(v: string): this {
		this.value = v;
		return this;
	}
	getValue(): string {
		return this.value;
	}
	onChange(cb: (v: string) => unknown): this {
		this.cb = cb;
		return this;
	}
	/** As the user picks an option. */
	select(v: string): void {
		this.value = v;
		this.cb?.(v);
	}
}

export class TextComponent {
	inputEl = new El('input');
	private cb: ((v: string) => unknown) | null = null;
	setValue(v: string): this {
		this.inputEl.value = v;
		return this;
	}
	getValue(): string {
		return this.inputEl.value;
	}
	setPlaceholder(): this {
		return this;
	}
	onChange(cb: (v: string) => unknown): this {
		this.cb = cb;
		return this;
	}
	type(v: string): void {
		this.inputEl.value = v;
		this.cb?.(v);
	}
}

/** Obsidian's setIcon: records the icon name on the element. */
export function setIcon(el: El, icon: string): void {
	el.attrs['data-icon'] = icon;
}

/** Obsidian's global createFragment, as an element tree. */
export function createFragment(cb?: (f: El) => void): El {
	const f = new El('fragment');
	cb?.(f);
	return f;
}

export class Setting {
	name = '';
	desc = '';
	nameEl = new El('div');
	settingEl = new El('div');
	buttons: ButtonComponent[] = [];
	texts: TextComponent[] = [];
	constructor(public containerEl: El) {
		(containerEl as El & { settings?: Setting[] }).settings = [...((containerEl as El & { settings?: Setting[] }).settings ?? []), this];
	}
	setName(n: string): this {
		this.name = n;
		return this;
	}
	/** The description; a fragment's element tree in descFragment. */
	descFragment: El | null = null;
	setDesc(d: string | El): this {
		if (typeof d === 'string') this.desc = d;
		else {
			this.descFragment = d;
			this.desc = d.allText().join(' ');
		}
		return this;
	}
	setHeading(): this {
		return this;
	}
	addText(cb: (t: TextComponent) => void): this {
		const t = new TextComponent();
		cb(t);
		this.texts.push(t);
		return this;
	}
	addButton(cb: (b: ButtonComponent) => void): this {
		const b = new ButtonComponent();
		cb(b);
		this.buttons.push(b);
		return this;
	}
	dropdowns: DropdownComponent[] = [];
	addDropdown(cb: (d: DropdownComponent) => void): this {
		const d = new DropdownComponent(new El('div'));
		cb(d);
		this.dropdowns.push(d);
		return this;
	}
	pickers: ColorComponent[] = [];
	addColorPicker(cb: (c: ColorComponent) => void): this {
		const c = new ColorComponent();
		cb(c);
		this.pickers.push(c);
		return this;
	}
	extraButtons: ExtraButtonComponent[] = [];
	addExtraButton(cb: (b: ExtraButtonComponent) => void): this {
		const b = new ExtraButtonComponent();
		cb(b);
		this.extraButtons.push(b);
		return this;
	}
	toggles: ToggleComponent[] = [];
	addToggle(cb: (t: ToggleComponent) => void): this {
		const t = new ToggleComponent();
		cb(t);
		this.toggles.push(t);
		return this;
	}
}

export class ColorComponent {
	value = '#000000';
	private cb: ((v: string) => unknown) | null = null;
	/** As Obsidian's (seen in 1.13.4): setting the value also reports it to onChange. */
	setValue(v: string): this {
		this.value = v;
		this.cb?.(v);
		return this;
	}
	getValue(): string {
		return this.value;
	}
	onChange(cb: (v: string) => unknown): this {
		this.cb = cb;
		return this;
	}
	/** The user picks a colour. */
	pick(v: string): void {
		this.value = v;
		this.cb?.(v);
	}
}

export class ToggleComponent {
	value = false;
	disabled = false;
	tooltip = '';
	setDisabled(d: boolean): this {
		this.disabled = d;
		return this;
	}
	setTooltip(t: string): this {
		this.tooltip = t;
		return this;
	}
	private cb: ((v: boolean) => unknown) | null = null;
	setValue(v: boolean): this {
		this.value = v;
		return this;
	}
	getValue(): boolean {
		return this.value;
	}
	onChange(cb: (v: boolean) => unknown): this {
		this.cb = cb;
		return this;
	}
	/** The user clicks it. */
	click(): void {
		this.value = !this.value;
		this.cb?.(this.value);
	}
}

export class Modal {
	static opened: Modal[] = [];
	contentEl = new El('div');
	title = '';
	content = '';
	isOpen = false;
	constructor(public app: App) {}
	open(): void {
		this.isOpen = true;
		Modal.opened.push(this);
		this.onOpen();
	}
	close(): void {
		this.isOpen = false;
		this.onClose();
	}
	setTitle(t: string): this {
		this.title = t;
		return this;
	}
	setContent(c: string | DocumentFragment): this {
		this.content = c instanceof El ? c.allText().join(' ') : String(c);
		return this;
	}
	onOpen(): void {}
	onClose(): void {}
}

export class ConfirmationModal extends Modal {
	buttons: ButtonComponent[] = [];
	checkboxes: Array<{ label: string; set: (v: boolean) => void }> = [];
	addCheckbox(label: string, set: (v: boolean) => void): this {
		this.checkboxes.push({ label, set });
		return this;
	}
	addButton(cb: (b: ButtonComponent) => void): this {
		const b = new ButtonComponent();
		cb(b);
		this.buttons.push(b);
		return this;
	}
	addCancelButton(): this {
		return this;
	}
}

export abstract class SuggestModal<T> extends Modal {
	placeholder = '';
	setPlaceholder(p: string): void {
		this.placeholder = p;
	}
	abstract getSuggestions?(q: string): T[];
}

export abstract class FuzzySuggestModal<T> extends Modal {
	placeholder = '';
	setPlaceholder(p: string): void {
		this.placeholder = p;
	}
	abstract getItems(): T[];
	abstract getItemText(item: T): string;
	abstract onChooseItem(item: T, evt?: unknown): void;
	renderSuggestion?(match: { item: T; match: unknown }, el: El): void;
	/** What choosing the item with this text does. */
	choose(text: string): void {
		const item = this.getItems().find((i) => this.getItemText(i) === text);
		if (item === undefined) throw new Error(`no item ${text}`);
		this.onChooseItem(item);
	}
}

export abstract class AbstractInputSuggest<T> {
	static created: Array<AbstractInputSuggest<unknown>> = [];
	constructor(public app: App, public inputEl: El) {
		AbstractInputSuggest.created.push(this as AbstractInputSuggest<unknown>);
	}
	close(): void {}
	protected abstract getSuggestions(query: string): T[] | Promise<T[]>;
	abstract renderSuggestion(value: T, el: El): void;
	selectSuggestion(_value: T): void {}
	/** Test access to the suggestions. */
	suggest(query: string): T[] | Promise<T[]> {
		return this.getSuggestions(query);
	}
}

export class Component {
	intervals: number[] = [];
	events: unknown[] = [];
	registerEvent(e: unknown): void {
		this.events.push(e);
	}
	registerInterval(id: number): number {
		this.intervals.push(id);
		return id;
	}
	cleanups: Array<() => unknown> = [];
	register(cb: () => unknown): void {
		this.cleanups.push(cb);
	}
	registerDomEvent(el: El, type: string, cb: (e: { preventDefault: () => void }) => void): void {
		el.addEventListener(type, cb);
	}
	load(): void {}
	onunload(): void {}
	/** As Obsidian's: clears the registered intervals and callbacks, then calls onunload. */
	unload(): void {
		for (const id of this.intervals) clearInterval(id);
		this.intervals = [];
		for (const cb of this.cleanups) cb();
		this.cleanups = [];
		this.onunload();
	}
}

export abstract class ItemView extends Component {
	app: App;
	containerEl = new El('div');
	contentEl = new El('div');
	/** The title in the view's header (internal; Obsidian sets it to getDisplayText() on load). */
	titleEl = new El('div');
	navigation = false;
	/** Header buttons (addAction). */
	actions: El[] = [];
	constructor(public leaf: WorkspaceLeaf) {
		super();
		this.app = currentApp;
	}
	addAction(icon: string, title: string, cb: () => unknown): El {
		const el = new El('a', { attr: { icon, title } });
		el.addEventListener('click', () => void cb());
		this.actions.push(el);
		return el;
	}
	getState(): Record<string, unknown> {
		return {};
	}
	async setState(_state: unknown, _result: unknown): Promise<void> {}
	abstract getViewType(): string;
	abstract getDisplayText(): string;
	getIcon(): string {
		return '';
	}
	protected onOpen(): Promise<void> {
		return Promise.resolve();
	}
	protected onClose(): Promise<void> {
		return Promise.resolve();
	}
}

/** A note's view. */
export class MarkdownView extends ItemView {
	constructor(
		leaf: WorkspaceLeaf,
		public file: TFile | null = null,
	) {
		super(leaf);
		this.navigation = true;
	}
	getViewType(): string {
		return 'markdown';
	}
	getDisplayText(): string {
		return this.file?.basename ?? '';
	}
	getState(): Record<string, unknown> {
		return { file: this.file?.path ?? null };
	}
	async setState(state: unknown): Promise<void> {
		const path = (state as { file?: unknown }).file;
		if (typeof path === 'string') this.file = (this.app.vault.getFileByPath(path) ?? null) as TFile | null;
	}
}

/** What an unknown view type leaves. */
/**
 * The placeholder Obsidian keeps in a tab restored from the layout until the tab is first shown
 * (a deferred view): it has the type and state of the real view, but is none.
 */
export class DeferredView extends ItemView {
	constructor(leaf: WorkspaceLeaf, private readonly type: string, private readonly state: Record<string, unknown>) {
		super(leaf);
	}
	getViewType(): string {
		return this.type;
	}
	getState(): Record<string, unknown> {
		return this.state;
	}
	getDisplayText(): string {
		return '';
	}
}

export class EmptyView extends ItemView {
	navigation = true;
	getViewType(): string {
		return 'empty';
	}
	getDisplayText(): string {
		return '';
	}
}

export interface Command {
	id: string;
	name: string;
	callback?: () => unknown;
	checkCallback?: (checking: boolean) => boolean | void;
}

export abstract class Plugin extends Component {
	commands = new Map<string, Command>();
	settingTabs: unknown[] = [];
	data: unknown = null;
	/** loadData / saveData fail. */
	failLoad = false;
	failSave = false;

	constructor(public app: App, public manifest: { id: string; name: string; version: string; dir?: string }) {
		super();
		currentApp = app;
	}
	addCommand(c: Command): Command {
		this.commands.set(c.id, c);
		return c;
	}
	addSettingTab(t: unknown): void {
		this.settingTabs.push(t);
	}
	statusBar: El[] = [];
	addStatusBarItem(): El {
		const e = new El('div');
		this.statusBar.push(e);
		return e;
	}
	ribbon: Array<{ icon: string; title: string; cb: () => unknown; el: El }> = [];
	addRibbonIcon(icon: string, title: string, cb: () => unknown): El {
		const el = new El('div');
		this.ribbon.push({ icon, title, cb, el });
		return el;
	}
	registerView(type: string, create: (leaf: WorkspaceLeaf) => ItemView): void {
		(this.app.workspace as Workspace).viewCreators.set(type, create);
	}
	async loadData(): Promise<unknown> {
		if (this.failLoad) throw new Error('EACCES: data.json');
		return structuredClone(this.data);
	}
	async saveData(d: unknown): Promise<void> {
		if (this.failSave) throw new Error('ENOSPC: data.json');
		this.data = structuredClone(d);
	}
}

export abstract class PluginSettingTab {
	containerEl = new El('div');
	icon = '';
	updates = 0;
	constructor(public app: App, public plugin: Plugin) {}
	update(): void {
		this.updates++;
	}
	display(): void {}
	hide(): void {}
}

export function debounce<T extends unknown[]>(cb: (...args: T) => unknown): ((...args: T) => void) & { cancel: () => void; run: () => void } {
	let pending: T | null = null;
	const d = (...args: T) => {
		pending = args;
	};
	d.cancel = () => {
		pending = null;
	};
	// tests call run() to stand for "typing stopped"
	d.run = () => {
		if (pending !== null) {
			const a = pending;
			pending = null;
			cb(...a);
		}
	};
	return d;
}

export const apiVersion = '1.15.1';
export const Platform = { isDesktop: true, isMobile: false, isDesktopApp: true };

/** requestUrl's answers by URL (tests set them); a URL without one fails as a network error does. */
export const responses = new Map<string, { status: number; body: Uint8Array | string }>();
export const requested: string[] = [];
/** Answers held back by URL until the promise settles (tests of slow downloads). */
export const gates = new Map<string, Promise<unknown>>();

export async function requestUrl(req: { url: string; throw?: boolean }): Promise<{ status: number; arrayBuffer: ArrayBuffer; text: string }> {
	requested.push(req.url);
	const gate = gates.get(req.url);
	if (gate !== undefined) await gate;
	const r = responses.get(req.url);
	if (r === undefined) throw new Error(`net::ERR_NAME_NOT_RESOLVED ${req.url}`);
	const bytes = typeof r.body === 'string' ? new TextEncoder().encode(r.body) : r.body;
	if (req.throw !== false && r.status >= 400) throw new Error(`Request failed, status ${r.status}`);
	return { status: r.status, arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, text: new TextDecoder().decode(bytes) };
}

/** The app of the last plugin made (views get it as Obsidian's do). */
let currentApp: App;
