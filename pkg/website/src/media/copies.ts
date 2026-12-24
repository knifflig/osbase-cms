// The published copies of CMS files (pkg/website/src/export): a published site carries a copy of each image its
// pages showed at publish time, at an address that never expires (`media/<hash>.<ext>` next to the pages).
// Each page lists the copies it uses in <script type="application/json" id="cms-media">; images of pages
// opened later are signed as usual. A copy stands in for a file only while the file's content is the one copied
// (cms_media.version, its ETag): a file changed since the publish is signed as usual, so the site never
// shows an old image. Kept in memory only.
import type { Signable } from './sign';

/** storage key → [version at publish time ('' without one), the copy's address relative to the site] */
export type Copies = Record<string, [string, string]>;

const known = new Map<string, [string, string]>();
let resolve = (row: Signable): string | undefined => {
	const copy = known.get(row.key);
	return copy && copy[0] === (row.version ?? '') ? copy[1] : undefined;
};

/** The copy that stands in for a file, if any. */
export const copyOf = (row: Signable): string | undefined => resolve(row);

/** Adds copies (a page's list); a wrong shape adds nothing, nor does an SVG (never copied: src/media/sign.ts). */
export function addCopies(copies: unknown): void {
	if (!copies || typeof copies !== 'object') return;
	for (const [key, value] of Object.entries(copies)) {
		if (Array.isArray(value) && typeof value[0] === 'string' && typeof value[1] === 'string' && /^media\/[\w.-]+$/.test(value[1]) && !/\.svg$/i.test(value[1])) known.set(key, [value[0], value[1]]);
	}
}

/** Reads the page's own list (a published page); nothing on any other page. */
export function readPageCopies(doc: Document): void {
	const text = doc.getElementById('cms-media')?.textContent;
	if (!text) return;
	try {
		addCopies(JSON.parse(text));
	} catch {
		// a broken list: every file is signed as usual
	}
}

/** Replaces how copies are found (the publisher's render names a copy for every file it shows). */
export function setCopyResolver(fn: (row: Signable) => string | undefined): void {
	resolve = fn;
}
