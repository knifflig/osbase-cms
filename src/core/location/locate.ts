/** Where a note belongs (same rule as cms.locate in the setup SQL (supabase/versions)). */
import { isConflictCopy } from '../rules/slug';
import type { CmsSettings, Collection, LinkProperty } from '../settings/types';
import { attachmentsFolder, postAttachmentsFolder } from './folders';
import { below, join } from './paths';

export type Area = 'page' | 'content' | 'collection';

export interface Location {
	area: Area;
	/** The content base or collection name; `pages` for pages. */
	name: string;
	/** Path below the page, base or collection folder. */
	rel: string;
	/**
	 * Content only: the folder (below the base folder) of the multipage post the note belongs to,
	 * or null for a single post (directly in the base folder, or anywhere in it while the feature
	 * Multipage content is off). The post's start page is the note named like that folder, inside it
	 * (the Folder notes plugin's layout).
	 */
	post: string | null;
}

/**
 * The area of a note at `path`, or null if the CMS does not process it: outside the three folders,
 * in a folder of the content or collections folder that is not registered, or in an attachments folder
 * (of the pages, a base, a collection or a multipage post).
 * The most specific folder wins, so a base or collection folder may sit inside another area.
 */
export function locate(path: string, s: CmsSettings): Location | null {
	type Hit = Omit<Location, 'post'>;
	if (!/\.md$/i.test(path) || isConflictCopy(path)) return null;
	const candidates: Array<Hit & { folder: string; attachments: string }> = [];
	for (const b of s.content.bases) {
		const folder = join(s.content.folder, b.folder);
		const rel = below(path, folder);
		if (rel !== null) candidates.push({ area: 'content', name: b.name, rel, folder, attachments: attachmentsFolder(s, 'content', b.name) });
	}
	for (const c of s.collections.items) {
		const folder = join(s.collections.folder, c.folder);
		const rel = below(path, folder);
		if (rel !== null) candidates.push({ area: 'collection', name: c.name, rel, folder, attachments: attachmentsFolder(s, 'collection', c.name) });
	}
	const pageRel = s.pages.folder === '' ? null : below(path, s.pages.folder);
	if (pageRel !== null) candidates.push({ area: 'page', name: 'pages', rel: pageRel, folder: s.pages.folder, attachments: attachmentsFolder(s, 'page', 'pages') });
	candidates.sort((a, b) => b.folder.length - a.folder.length);
	const hit = candidates[0];
	if (hit === undefined) return null;
	if (hit.attachments !== '' && below(path, hit.attachments) !== null) return null;
	// without Multipage content a note in a subfolder of a base is a single post
	const post = hit.area === 'content' && s.features.multipage && hit.rel.includes('/') ? (hit.rel.split('/')[0] ?? null) : null;
	// a multipage post's own attachments folder
	if (post !== null) {
		const own = postAttachmentsFolder(s, hit.name, post);
		if (own !== '' && below(path, own) !== null) return null;
	}
	return { area: hit.area, name: hit.name, rel: hit.rel, post };
}

/** The link properties of a note's area (pages or its content base); collections have typed ones. */
export function linkPropertiesOf(s: CmsSettings, loc: Location): LinkProperty[] {
	if (loc.area === 'page') return s.pages.properties;
	if (loc.area === 'content') return s.content.bases.find((b) => b.name === loc.name)?.properties ?? [];
	return [];
}

export function collectionOf(s: CmsSettings, loc: Location): Collection | null {
	return loc.area === 'collection' ? (s.collections.items.find((c) => c.name === loc.name) ?? null) : null;
}
