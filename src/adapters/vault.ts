/**
 * The vault and workspace calls the features need, with Obsidian's exceptions turned into the
 * plugin's error types (src/core/errors.ts). Only public API: vault, fileManager, metadataCache,
 * workspace.
 */
import { type App, normalizePath, TFile, TFolder } from 'obsidian';
import { FileOpenError, FileReadError, FolderError, FrontmatterError, NoteCreateError, NoteExistsError } from '../core/errors';
import { logger } from '../log/logger';

const log = logger('vault');

/** Creates the folder and its parents if missing. */
export async function ensureFolder(app: App, folder: string): Promise<void> {
	const path = normalizePath(folder);
	if (path === '' || path === '/') return;
	const existing = app.vault.getAbstractFileByPath(path);
	if (existing instanceof TFolder) return;
	if (existing !== null) throw new FolderError('create', path);
	try {
		await app.vault.createFolder(path);
		log.debug('Created folder {path}.', { path });
	} catch (e) {
		// created meanwhile (another device synced it): fine
		if (app.vault.getAbstractFileByPath(path) instanceof TFolder) return;
		throw new FolderError('create', path, null, e);
	}
}

/** Creates a file; fails if the path is taken. */
export async function createFile(app: App, path: string, body: string): Promise<TFile> {
	const p = normalizePath(path);
	if (app.vault.getAbstractFileByPath(p) !== null) throw new NoteExistsError(p);
	try {
		const file = await app.vault.create(p, body);
		log.debug('Created {path}.', { path: p });
		return file;
	} catch (e) {
		if (app.vault.getAbstractFileByPath(p) !== null) throw new NoteExistsError(p);
		throw new NoteCreateError(p, e);
	}
}

/** What readTextFile found: the text, no file at the path, or a file over the size limit (not read). */
export type TextFileRead = { text: string } | 'missing' | 'too-large';

/** The text of the vault file at `path`, if it has at most `maxBytes` bytes. */
export async function readTextFile(app: App, path: string, maxBytes: number): Promise<TextFileRead> {
	const file = app.vault.getFileByPath(normalizePath(path));
	if (file === null) return 'missing';
	if (file.stat.size > maxBytes) return 'too-large';
	let text: string;
	try {
		text = await app.vault.cachedRead(file);
	} catch (e) {
		throw new FileReadError(file.path, e);
	}
	// the size in the vault's index may lag behind a write
	return new TextEncoder().encode(text).length > maxBytes ? 'too-large' : { text };
}

/** Changes a note's properties with Obsidian's own YAML writer. */
export async function writeFrontmatter(app: App, file: TFile, change: (fm: Record<string, unknown>) => void): Promise<void> {
	try {
		await app.fileManager.processFrontMatter(file, change);
	} catch (e) {
		throw new FrontmatterError(file.path, e);
	}
}

/**
 * writeFrontmatter, then waits until the metadataCache has read the note again (its `changed` event,
 * at most `waitMs`): Obsidian updates the cache after processFrontMatter has returned, so a check that
 * reads the properties right after the write would still see the old ones.
 */
export async function writeFrontmatterAndIndex(app: App, file: TFile, change: (fm: Record<string, unknown>) => void, waitMs = 2000): Promise<void> {
	let done!: () => void;
	const indexed = new Promise<void>((resolve) => {
		done = resolve;
	});
	const ref = app.metadataCache.on('changed', (changed) => {
		if (changed.path === file.path) done();
	});
	const timer = window.setTimeout(done, waitMs);
	try {
		await writeFrontmatter(app, file, change);
		await indexed;
	} finally {
		window.clearTimeout(timer);
		app.metadataCache.offref(ref);
	}
}

/**
 * Moves a folder to a new path, so that its notes go along (Obsidian rewrites the links to them).
 * Nothing to do if `from` is no folder or the paths are the same; fails if `to` is taken.
 */
export async function moveFolder(app: App, from: string, to: string): Promise<void> {
	const source = app.vault.getAbstractFileByPath(normalizePath(from));
	if (!(source instanceof TFolder) || normalizePath(from) === normalizePath(to)) return;
	if (app.vault.getAbstractFileByPath(normalizePath(to)) !== null) throw new FolderError('exists', from, to);
	const parent = to.includes('/') ? to.slice(0, to.lastIndexOf('/')) : '';
	await ensureFolder(app, parent);
	try {
		await app.fileManager.renameFile(source, normalizePath(to));
		log.info('Moved the folder {from} to {to}.', { from, to });
	} catch (e) {
		throw new FolderError('move', from, to, e);
	}
}

/** Opens a file in the current tab, or in a new one (`newTab`: the current tab keeps what it shows). */
export async function openFile(app: App, file: TFile, newTab = false): Promise<void> {
	try {
		await app.workspace.getLeaf(newTab ? 'tab' : false).openFile(file);
	} catch (e) {
		throw new FileOpenError(file.path, e);
	}
}

/** folder/name.md (or another extension), or folder/name 1.md, folder/name 2.md, ... if taken. */
export function availablePath(app: App, folder: string, name: string, extension = 'md'): string {
	const base = normalizePath(folder === '' ? name : `${folder}/${name}`);
	let path = `${base}.${extension}`;
	for (let i = 1; app.vault.getAbstractFileByPath(path) !== null; i++) path = `${base} ${i}.${extension}`;
	return path;
}

/** base/name, or base/name 1, ... if taken. */
export function availableFolder(app: App, base: string, name: string): string {
	let folder = normalizePath(`${base}/${name}`);
	for (let i = 1; app.vault.getAbstractFileByPath(folder) !== null; i++) folder = normalizePath(`${base}/${name} ${i}`);
	return folder;
}

/** A wikilink to `target` as Obsidian writes it from `source`. */
export function wikilink(app: App, target: TFile, source: string): string {
	return `[[${app.metadataCache.fileToLinktext(target, source, true)}]]`;
}

/** The file a link points to from `source`, as Obsidian resolves it. */
export function resolveLink(app: App, linkpath: string, source: string): TFile | null {
	return app.metadataCache.getFirstLinkpathDest(linkpath, source);
}

/** The note a link in the settings points to, resolved from the vault root. */
export function linkedNote(app: App, link: string): TFile | null {
	const target = link.trim().replace(/^\[\[|\]\]$/g, '').split('|')[0]?.split('#')[0]?.trim() ?? '';
	return target === '' ? null : resolveLink(app, target, '');
}

export function isAttachment(file: unknown): file is TFile {
	return file instanceof TFile && file.extension !== 'md' && file.extension !== 'base' && file.extension !== 'canvas';
}

/** The folder of a file, '' for the vault root. */
export function folderOf(file: TFile): string {
	const p = file.parent?.path ?? '';
	return p === '/' ? '' : p;
}
