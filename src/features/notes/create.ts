/**
 * Notes the commands write: new notes in pages, content bases and collections, multipage posts, child
 * pages, chapters and media notes. Written with Obsidian's API (vault.create,
 * fileManager.processFrontMatter, through src/adapters/vault.ts), so the YAML is Obsidian's own.
 */
import type { App, TFile } from 'obsidian';
import { imageSize, type ImageSize } from '../../adapters/image';
import { postAttachmentsFolder } from '../../core/location/folders';
import { availableFolder, availablePath, createFile, ensureFolder, folderOf, resolveLink, wikilink, writeFrontmatter } from '../../adapters/vault';
import { NoMediaCollectionError } from '../../core/errors';
import { homeFolder } from '../../core/location/folders';
import { collectionOf, linkPropertiesOf, locate, type Location } from '../../core/location/locate';
import { isFolderNote } from '../../core/location/paths';
import { isImage, parseLink } from '../../core/rules/links';
import type { NoteKind } from '../../core/schema/properties';
import { kindOf } from '../../core/schema/validate';
import { insertChapter, newFrontmatter, safeFileName } from '../../core/templates';
import { logger } from '../../log/logger';
import { errorData } from '../../log/record';
import type SupabaseCmsPlugin from '../../main';

const log = logger('notes');

/** Creates a note with the starting properties of where it goes. */
export async function createNote(plugin: SupabaseCmsPlugin, folder: string, title: string, values: (path: string) => Record<string, unknown>, body = ''): Promise<TFile> {
	const { app, settings } = plugin;
	await ensureFolder(app, folder);
	const path = availablePath(app, folder, safeFileName(title));
	const loc = locate(path, settings);
	const kind: NoteKind = loc === null ? 'page' : kindOf(loc, settings);
	const links = loc === null ? [] : linkPropertiesOf(settings, loc);
	const typed = loc === null ? [] : (collectionOf(settings, loc)?.properties ?? []);
	const file = await createFile(app, path, body);
	await writeFrontmatter(app, file, (fm) => {
		Object.assign(fm, newFrontmatter(kind, kind === 'media' ? '' : title, values(path), new Date(), links, typed));
		if (kind === 'media') delete fm['title'];
	});
	log.info('Created the {kind} note {path}.', { kind, path, area: loc?.area ?? null });
	return file;
}

/**
 * A multipage post: a folder in the base with a start page of the same name inside it, the layout
 * the Folder notes plugin (folder-notes 1.8.29, "{{folder_name}}" inside the folder) shows as the
 * folder's note. Created here rather than through Folder notes' command, which needs the folder to
 * exist and the plugin to run; the result is the same note either way. With "Store attachments in
 * folder" on, the post also gets its attachments folder.
 */
export async function createMultipagePost(plugin: SupabaseCmsPlugin, base: string, title: string): Promise<TFile> {
	const folder = availableFolder(plugin.app, base, safeFileName(title));
	await ensureFolder(plugin.app, folder);
	const start = folder.split('/').pop() ?? safeFileName(title);
	const note = await createNote(plugin, folder, start, () => ({ title }));
	// its own attachments folder, while Multipage content's "Store attachments in folder" is on
	const loc = locate(note.path, plugin.settings);
	const attachments = loc?.area === 'content' && loc.post !== null ? postAttachmentsFolder(plugin.settings, loc.name, loc.post) : '';
	if (attachments !== '') await ensureFolder(plugin.app, attachments);
	return note;
}

/** The open note, if the CMS processes it. */
export function cmsNote(plugin: SupabaseCmsPlugin, file: TFile | null): { file: TFile; loc: Location; kind: NoteKind } | null {
	if (file === null || file.extension !== 'md') return null;
	const loc = locate(file.path, plugin.settings);
	return loc === null ? null : { file, loc, kind: kindOf(loc, plugin.settings) };
}

/** Where a page below `parent` goes and whether it links up to it; null if notes there don't nest. */
export function childPlacement(plugin: SupabaseCmsPlugin, parent: ReturnType<typeof cmsNote>): { folder: string; up: boolean } | null {
	if (parent === null) return null;
	// without Multipage content a content note is a single post: nothing nests below it
	if (parent.kind === 'content' && !plugin.settings.features.multipage) return null;
	const isFolder = isFolderNote(parent.file.path);
	// content nests by folder: a page goes below a start page or a section note, into its folder;
	// below a page that is a folder note, the new page goes into that folder too
	const byFolder = parent.kind === 'content' || (parent.kind === 'page' && isFolder);
	const nests = parent.kind === 'page' || (byFolder && isFolder) || collectionOf(plugin.settings, parent.loc)?.nested === true;
	if (!nests) return null;
	const here = folderOf(parent.file);
	return { folder: byFolder ? here : `${here}/${parent.file.basename}`.replace(/^\//, ''), up: !byFolder };
}

/** A page below `parent` (see childPlacement). */
export async function createChildPage(plugin: SupabaseCmsPlugin, parent: NonNullable<ReturnType<typeof cmsNote>>, title: string): Promise<TFile | null> {
	const place = childPlacement(plugin, parent);
	if (place === null) return null;
	return createNote(plugin, place.folder, title, (path) => (place.up ? { up: wikilink(plugin.app, parent.file, path) } : {}));
}

/** A chapter after `current`: between it and the chapter that followed it, linked both ways. */
export async function createNextChapter(plugin: SupabaseCmsPlugin, current: NonNullable<ReturnType<typeof cmsNote>>, title: string): Promise<TFile> {
	const { app } = plugin;
	const fm = app.metadataCache.getFileCache(current.file)?.frontmatter ?? {};
	const target = parseLink(String(fm['next'] ?? ''));
	const following = target !== null && 'target' in target && target.target !== '' ? resolveLink(app, target.target, current.file.path) : null;
	// the new chapter goes into the open note's folder; content notes nest by folder, not up
	const file = await createNote(plugin, folderOf(current.file), title, (path) => {
		const created = insertChapter(fm['up'], wikilink(app, current.file, path), '', fm['next']).created;
		if (current.kind === 'content') delete created['up'];
		return created;
	});
	const links = insertChapter(fm['up'], '', wikilink(app, file, current.file.path), fm['next']);
	await writeFrontmatter(app, current.file, (cfm) => Object.assign(cfm, links.current));
	// the chapter that followed now comes after the new one
	if (following !== null && following.extension === 'md' && links.following !== null) {
		const prev = wikilink(app, file, following.path);
		await writeFrontmatter(app, following, (ffm) => {
			ffm['prev'] = prev;
		});
	}
	log.info('Inserted the chapter {path} after {after}.', { path: file.path, after: current.file.path, before: following?.path ?? null });
	return file;
}

/** The size of an image, or no size if the platform can't decode it (logged as a warning). */
async function sizeOf(app: App, attachment: TFile): Promise<ImageSize> {
	if (!isImage(attachment.path)) return { width: null, height: null };
	try {
		return await imageSize(app, attachment);
	} catch (e) {
		log.warning('Could not read the size of {path}; width and height stay empty.', { path: attachment.path, error: errorData(e) });
		return { width: null, height: null };
	}
}

/** A media note in the media collection describing `attachment`. */
export async function createMediaNote(plugin: SupabaseCmsPlugin, attachment: TFile): Promise<TFile> {
	const media = plugin.settings.collections.items.find((c) => c.kind === 'media');
	const folder = media === undefined ? null : homeFolder(plugin.settings, 'collection', media.name);
	if (folder === null) throw new NoMediaCollectionError();
	const { width, height } = await sizeOf(plugin.app, attachment);
	return createNote(plugin, folder, attachment.basename, (path) => ({ file: wikilink(plugin.app, attachment, path), width, height }));
}
