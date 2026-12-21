/**
 * The website preview's pure rules: where it opens, the page a blob: frame loads, the tab's title,
 * which build folders to remove, and how often the note ↔ address lookup may be refreshed.
 */
import type { WebsitePlace } from '../settings/types';

/** Where the preview opens: the setting on desktop; a phone or tablet has no room beside, so always the tab. */
export function effectivePlace(place: WebsitePlace, mobile: boolean): WebsitePlace {
	return mobile ? 'tab' : place;
}

/**
 * The website's index.html with its `<base href>` pointing at `folder` (a URL ending in /), so a page
 * loaded from a blob: URL finds its scripts, styles and fonts in the folder the build was unpacked to.
 * Without a base element one is put first in <head> (or first of all).
 */
export function withBase(html: string, folder: string): string {
	const base = `<base href="${folder.replace(/"/g, '%22')}" />`;
	if (/<base\b[^>]*>/i.test(html)) return html.replace(/<base\b[^>]*>/i, () => base);
	if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i, (head) => `${head}${base}`);
	return `${base}${html}`;
}

/** A folder URL of a file URL: without its query and its file name, ending in /. */
export function folderOf(fileUrl: string): string {
	const clean = fileUrl.replace(/[?#].*$/, '');
	return clean.slice(0, clean.lastIndexOf('/') + 1);
}

/** The tab's title from the page's title: its first part, without the site's name after a dash. */
export function pageTitle(documentTitle: string): string {
	return documentTitle.replace(/ [–—-] [^–—-]+$/, '').trim();
}

/** The folders of a build cache to remove: every one but the current version's (and its unfinished `.new`). */
export function staleVersions(names: readonly string[], current: string): string[] {
	return names.filter((n) => n !== current && n !== `${current}.new`);
}

/** The lookup is refreshed on a miss at most this often. */
export const LOOKUP_REFRESH_MS = 15_000;

/** Whether a miss may refresh the lookup now: never loaded, or the last load is old enough. */
export function mayRefresh(lastLoad: number | null, now: number, every = LOOKUP_REFRESH_MS): boolean {
	return lastLoad === null || now - lastLoad >= every;
}

/** How long before its expiry the frame gets a new access token, and the shortest wait between tries. */
export const TOKEN_LEAD_MS = 60_000;
export const TOKEN_RETRY_MS = 30_000;
/** Without a token (Jump not signed in) Jump is asked again this often, so a later sign-in reaches the preview. */
export const TOKEN_POLL_MS = 60_000;
/** The longest wait between two looks at Jump's token (also keeps the timer inside a 32-bit delay). */
export const TOKEN_MAX_WAIT_MS = 15 * 60_000;

/**
 * When to look at Jump's token again: 60 s before `expiresAt` (seconds since 1970), at least 30 s and at
 * most 15 min from now; every minute without a token.
 */
export function tokenRefreshDelay(expiresAt: number | null, now: number): number {
	if (expiresAt === null) return TOKEN_POLL_MS;
	return Math.min(TOKEN_MAX_WAIT_MS, Math.max(TOKEN_RETRY_MS, expiresAt * 1000 - TOKEN_LEAD_MS - now));
}
