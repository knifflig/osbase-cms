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

/** The file in a build's folder that says when a preview last used it (ms since 1970, as text). */
export const LAST_USED = '.last-used';

/** A build left unused this long is removed: the cache is shared by every vault on the device. */
export const BUILD_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** When a build was last used, from its LAST_USED file; null when unknown. */
export function parseLastUsed(text: string | null): number | null {
	const n = text === null ? Number.NaN : Number(text.trim());
	return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * The folders of a build cache to remove: not the current version (nor its unfinished `.new`), not one
 * in use (`busy`, e.g. served right now), and not one another vault used in the last 30 days. A folder
 * that never said when it was used counts as old.
 */
export function staleVersions(folders: ReadonlyArray<{ name: string; lastUsed: number | null }>, current: string, now: number, busy: ReadonlySet<string> = new Set()): string[] {
	return folders
		.filter((f) => f.name !== current && f.name !== `${current}.new` && !busy.has(f.name))
		.filter((f) => f.lastUsed === null || now - f.lastUsed >= BUILD_KEEP_MS)
		.map((f) => f.name);
}

/** What the website app posts to the preview after each navigation and title change (preview mode only). */
export interface RouteMessage {
	path: string;
	/** The page's title; an app that sends none leaves the tab titled by the note. */
	title?: string;
}

/** A route message of the app, if `data` is exactly one: `{type: 'osbase-cms:route', path: '/…', title?}`. */
export function routeMessage(data: unknown): RouteMessage | null {
	if (typeof data !== 'object' || data === null) return null;
	const { type, path, title } = data as Record<string, unknown>;
	if (type !== 'osbase-cms:route' || typeof path !== 'string' || !path.startsWith('/')) return null;
	if (title === undefined) return { path };
	return typeof title === 'string' ? { path, title } : null;
}

/** What an opaque frame may do: the website's own scripts, forms and links that open elsewhere. */
export const OPAQUE_SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';
/** The same with the frame's own origin: the local server's on desktop; on mobile only when the probe failed. */
export const FRAME_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

/** The probe's module script, written into the build's folder: it tells the parent it ran. */
export const PROBE_FILE = 'osbase-cms-probe.js';
export const PROBE_SCRIPT = "parent.postMessage({ type: 'osbase-cms:probe' }, '*');\n";
/** The probe's page: the module script from the build's folder, as the website's own scripts load. */
export const PROBE_PAGE = `<!doctype html><html><head><script type="module" src="${PROBE_FILE}"></script></head><body></body></html>`;
/** How long the probe waits for its message. */
export const PROBE_WAIT_MS = 3000;

/** Whether `data` is the probe's message. */
export function isProbeMessage(data: unknown): boolean {
	return typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'osbase-cms:probe';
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
