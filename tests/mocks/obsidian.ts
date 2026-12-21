/**
 * An in-memory stand-in for the parts of the Obsidian API the plugin uses, for the integration tests
 * (vitest aliases `obsidian` to this file). Behaviour follows Obsidian 1.15 where the plugin relies on
 * it: create fails on a taken path or a missing folder, processFrontMatter fails on invalid YAML,
 * renameFile moves a folder with its contents.
 *
 * Notes are held as frontmatter objects plus a body; `getFileCache` reads them back. Test helpers
 * (`MockApp.note`, `Notice.shown`, `Modal.opened`, …) let tests set up a vault and look at the UI.
 */

import * as nodeFs from 'node:fs';
import * as nodePath from 'node:path';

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
	async stat(path: string): Promise<{ size: number } | null> {
		const t = this.files.get(path);
		return t === undefined ? null : { size: t.length };
	}
	async list(dir: string): Promise<{ files: string[]; folders: string[] }> {
		return { files: [...this.files.keys()].filter((p) => p.slice(0, p.lastIndexOf('/')) === dir), folders: [] };
	}
	async remove(path: string): Promise<void> {
		if (this.failing.has(path)) throw new Error(`EBUSY: ${path}`);
		this.files.delete(path);
	}
}

/**
 * A vault folder on disk (Obsidian's desktop adapter), for the website tests: the website build is
 * written through it and served from disk. Paths are below `basePath`.
 */
export class FileSystemAdapter extends MemoryAdapter {
	constructor(public basePath: string) {
		super();
	}
	getBasePath(): string {
		return this.basePath;
	}
	getFullPath(path: string): string {
		return nodePath.join(this.basePath, path);
	}
	private check(path: string): void {
		if (this.failing.has(path) || [...this.failing].some((f) => path.startsWith(f + '/'))) throw new Error(`EACCES: ${path}`);
	}
	override async exists(path: string): Promise<boolean> {
		return nodeFs.existsSync(this.getFullPath(path));
	}
	override async mkdir(path: string): Promise<void> {
		this.check(path);
		nodeFs.mkdirSync(this.getFullPath(path), { recursive: true });
	}
	override async read(path: string): Promise<string> {
		return nodeFs.readFileSync(this.getFullPath(path), 'utf8');
	}
	override async append(path: string, text: string): Promise<void> {
		this.check(path);
		nodeFs.mkdirSync(nodePath.dirname(this.getFullPath(path)), { recursive: true });
		nodeFs.appendFileSync(this.getFullPath(path), text);
	}
	async write(path: string, text: string): Promise<void> {
		this.check(path);
		nodeFs.writeFileSync(this.getFullPath(path), text);
	}
	async writeBinary(path: string, data: ArrayBuffer): Promise<void> {
		this.check(path);
		nodeFs.writeFileSync(this.getFullPath(path), new Uint8Array(data));
	}
	async rmdir(path: string, recursive: boolean): Promise<void> {
		nodeFs.rmSync(this.getFullPath(path), { recursive });
	}
	async rename(from: string, to: string): Promise<void> {
		this.check(to);
		nodeFs.renameSync(this.getFullPath(from), this.getFullPath(to));
	}
	override async stat(path: string): Promise<{ size: number } | null> {
		return nodeFs.existsSync(this.getFullPath(path)) ? { size: nodeFs.statSync(this.getFullPath(path)).size } : null;
	}
	override async list(dir: string): Promise<{ files: string[]; folders: string[] }> {
		if (!nodeFs.existsSync(this.getFullPath(dir))) return { files: [], folders: [] };
		const entries = nodeFs.readdirSync(this.getFullPath(dir), { withFileTypes: true });
		return { files: entries.filter((e) => e.isFile()).map((e) => `${dir}/${e.name}`), folders: entries.filter((e) => e.isDirectory()).map((e) => `${dir}/${e.name}`) };
	}
	override async remove(path: string): Promise<void> {
		nodeFs.rmSync(this.getFullPath(path), { force: true });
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
	constructor(private vault: Vault) {}

	getFileCache(file: TFile): { frontmatter?: Record<string, unknown>; embeds?: Note['embeds'] } | null {
		const n = this.vault.notes.get(file.path);
		if (n === undefined) return null;
		return { frontmatter: n.frontmatter, embeds: n.embeds };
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
	constructor(private vault: Vault) {}

	async processFrontMatter(file: TFile, fn: (fm: Record<string, unknown>) => void): Promise<void> {
		const n = this.vault.notes.get(file.path);
		if (n === undefined) throw new Error(`ENOENT: ${file.path}`);
		if (n.badYaml === true) throw new Error('YAMLParseError: bad indentation');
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
	/** View types setViewState can open (Web viewer's when its core plugin is on). */
	viewTypes = new Set<string>(['webviewer']);
	revealed: WorkspaceLeaf[] = [];
	getLeaf(_where?: 'tab' | boolean): WorkspaceLeaf & { openFile: (f: TFile) => Promise<void> } {
		const leaf = new WorkspaceLeaf(this);
		return Object.assign(leaf, {
			openFile: async (f: TFile) => {
				if (this.failOpen) throw new Error('No view for this file');
				this.opened.push(f.path);
			},
		});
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

/** A view opened by setViewState: its type and state (e.g. Web viewer's url). */
export class StateView {
	constructor(
		private type: string,
		private state: Record<string, unknown>,
	) {}
	getViewType(): string {
		return this.type;
	}
	getState(): Record<string, unknown> {
		return this.state;
	}
}

export class WorkspaceLeaf {
	view: ItemView | StateView | null = null;
	detached = false;
	constructor(private workspace?: Workspace) {}
	/** As Obsidian's: an unknown view type leaves an empty view. */
	async setViewState(vs: { type: string; state?: Record<string, unknown>; active?: boolean }): Promise<void> {
		const known = this.workspace?.viewTypes.has(vs.type) === true;
		this.view = new StateView(known ? vs.type : 'empty', known ? { ...vs.state } : {});
		if (this.workspace !== undefined && !this.workspace.leaves.includes(this)) this.workspace.leaves.push(this);
	}
	detach(): void {
		this.detached = true;
		if (this.workspace !== undefined) this.workspace.leaves = this.workspace.leaves.filter((l) => l !== this);
	}
}

export class App {
	vault = new Vault();
	metadataCache = new MetadataCache(this.vault);
	fileManager = new FileManager(this.vault);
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
	/** Core plugins (internal): only what the plugin reads, whether one is on. */
	internalPlugins: { getPluginById?: (id: string) => { enabled: boolean } | null } | undefined = {
		getPluginById: (id: string) => (id === 'webviewer' ? { enabled: this.webviewerOn } : null),
	};
	webviewerOn = true;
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

/** A tiny DOM element: enough for modals, settings rows and the Log tab. */
export class El {
	children: El[] = [];
	text = '';
	value = '';
	cls: string | undefined;
	attrs: Record<string, string> = {};
	listeners = new Map<string, Array<(e: { preventDefault: () => void; key?: string }) => void>>();
	ownerDocument = { querySelector: (_s: string): El | null => null };
	classes = new Set<string>();
	/** false after toggle(false); isShown() reports it. */
	shown = true;
	/** The component that made this element (ButtonComponent, DropdownComponent). */
	component: unknown;

	constructor(public tag: string, o?: ElOptions) {
		this.text = o?.text ?? '';
		this.cls = o?.cls;
		if (o?.href !== undefined) this.attrs['href'] = o.href;
		Object.assign(this.attrs, o?.attr ?? {});
	}
	createEl(tag: string, o?: ElOptions): El {
		const e = new El(tag, o);
		this.children.push(e);
		return e;
	}
	createDiv(o?: ElOptions): El {
		return this.createEl('div', o);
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
	focus(): void {}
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
	buttons: ButtonComponent[] = [];
	texts: TextComponent[] = [];
	constructor(public containerEl: El) {
		(containerEl as El & { settings?: Setting[] }).settings = [...((containerEl as El & { settings?: Setting[] }).settings ?? []), this];
	}
	setName(n: string): this {
		this.name = n;
		return this;
	}
	setDesc(d: string): this {
		this.desc = d;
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
	toggles: ToggleComponent[] = [];
	addToggle(cb: (t: ToggleComponent) => void): this {
		const t = new ToggleComponent();
		cb(t);
		this.toggles.push(t);
		return this;
	}
}

export class ToggleComponent {
	value = false;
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
	constructor(public leaf: WorkspaceLeaf) {
		super();
		this.app = currentApp;
	}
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
	ribbon: Array<{ icon: string; title: string; cb: () => unknown }> = [];
	addRibbonIcon(icon: string, title: string, cb: () => unknown): El {
		this.ribbon.push({ icon, title, cb });
		return new El('div');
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

export async function requestUrl(req: { url: string; throw?: boolean }): Promise<{ status: number; arrayBuffer: ArrayBuffer; text: string }> {
	requested.push(req.url);
	const r = responses.get(req.url);
	if (r === undefined) throw new Error(`net::ERR_NAME_NOT_RESOLVED ${req.url}`);
	const bytes = typeof r.body === 'string' ? new TextEncoder().encode(r.body) : r.body;
	if (req.throw !== false && r.status >= 400) throw new Error(`Request failed, status ${r.status}`);
	return { status: r.status, arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, text: new TextDecoder().decode(bytes) };
}

/** The app of the last plugin made (views get it as Obsidian's do). */
let currentApp: App;
