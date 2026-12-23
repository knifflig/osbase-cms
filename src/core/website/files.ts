/**
 * Which file of the website build answers a request path, and as what type. Pure, so the traversal
 * rules are tested without a server. A static host's rules: a path names a file below the build's
 * folder, never outside it; an unknown path is a page of the app (index.html, the SPA fallback),
 * unless it asks for an asset type, which gets a 404 instead of a page in its place.
 */

/** Content types by extension: what a Vite build and the CMS's own files contain. */
export const MIME: Readonly<Record<string, string>> = {
	html: 'text/html; charset=utf-8',
	js: 'text/javascript; charset=utf-8',
	mjs: 'text/javascript; charset=utf-8',
	css: 'text/css; charset=utf-8',
	json: 'application/json; charset=utf-8',
	map: 'application/json; charset=utf-8',
	webmanifest: 'application/manifest+json; charset=utf-8',
	txt: 'text/plain; charset=utf-8',
	xml: 'application/xml; charset=utf-8',
	svg: 'image/svg+xml',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	avif: 'image/avif',
	ico: 'image/x-icon',
	woff: 'font/woff',
	woff2: 'font/woff2',
	ttf: 'font/ttf',
	otf: 'font/otf',
	wasm: 'application/wasm',
};

export const INDEX = 'index.html';

/** The extension of a path's last segment, lower case; '' if none. */
export function extensionOf(path: string): string {
	const name = path.slice(path.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** The content type of a file by its name; unknown types are bytes. */
export function mimeOf(path: string): string {
	return MIME[extensionOf(path)] ?? 'application/octet-stream';
}

/**
 * A request's path (the URL's pathname, still percent-encoded) as a relative path inside the build's
 * folder, '' for the root; null if it can't name a file there: undecodable, a `..` or `.` segment, a
 * backslash, a NUL or an encoded slash in a segment, or a drive letter.
 */
export function safeRelative(pathname: string): string | null {
	const parts: string[] = [];
	for (const raw of pathname.split('/')) {
		if (raw === '') continue;
		let seg: string;
		try {
			seg = decodeURIComponent(raw);
		} catch {
			// a malformed escape (%zz): not a file name
			return null;
		}
		if (seg === '.' || seg === '..' || /[\\/\0]/.test(seg) || /^[A-Za-z]:$/.test(seg)) return null;
		parts.push(seg);
	}
	return parts.join('/');
}

/** What a request should get: a file of the build (relative path), the app's page, or nothing. */
export type Answer = { kind: 'file'; path: string } | { kind: 'index' } | { kind: 'not-found' };

/**
 * The answer for a request path, given whether a relative path is a file of the build. The root and
 * unknown paths are the app's page; an unknown path with an asset's extension (anything in MIME but
 * html) is not found; a path that leaves the folder is not found.
 */
export function answerFor(pathname: string, isFile: (rel: string) => boolean): Answer {
	const rel = safeRelative(pathname);
	if (rel === null) return { kind: 'not-found' };
	if (rel === '' || rel === INDEX) return { kind: 'index' };
	if (isFile(rel)) return { kind: 'file', path: rel };
	const ext = extensionOf(rel);
	return ext !== '' && ext !== 'html' && ext in MIME ? { kind: 'not-found' } : { kind: 'index' };
}
