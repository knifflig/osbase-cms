/**
 * Where a website build is released, and the zip's contents. A release is `website-<v>.zip` with its
 * checksum file `website-<v>.zip.sha256` (`sha256sum` output: the hex hash, then the file name):
 *  - the app osBase CMS delivers: the web app's own release `webapp-<version>` of knifflig/osbase-cms
 *    (a prerelease `webapp-<v>-pre.<n>` or a release `webapp-<v>`; `<v>` without `-pre`, the same file
 *    names in both; ./webapp.ts): the build pinned in pkg/webapp/webapp.json, from the release that
 *    webappSource names for the plugin's version;
 *  - a custom app: as in 1.1.0, the release `<plugin version>` of the custom app's repository with
 *    `website-<plugin version>.zip`.
 */
import { unzipSync } from 'fflate';
import { releaseOf, webappTag } from './webapp';

export function zipName(version: string): string {
	return `website-${version}.zip`;
}

/** A release's website zip: the release tag and the zip's file name. */
export interface ZipAt {
	tag: string;
	name: string;
}

/** The delivered app's zip of a web app version: `webapp-<version>/website-<v>.zip`. */
export function webappZip(webappVersion: string): ZipAt {
	return { tag: webappTag(webappVersion), name: zipName(releaseOf(webappVersion)) };
}

/** A custom app's zip for a plugin version: `<version>/website-<version>.zip`, as in 1.1.0. */
export function customAppZip(pluginVersion: string): ZipAt {
	return { tag: pluginVersion, name: zipName(pluginVersion) };
}

export function releaseAssetUrl(repo: string, tag: string, name: string): string {
	return `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`;
}

export function zipUrl(repo: string, at: ZipAt): string {
	return releaseAssetUrl(repo, at.tag, at.name);
}

export function checksumUrl(repo: string, at: ZipAt): string {
	return releaseAssetUrl(repo, at.tag, `${at.name}.sha256`);
}

/** The hash in a checksum file (its first word, 64 hex digits, lower case); null if there is none. */
export function parseChecksum(text: string): string | null {
	const first = text.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
	return /^[0-9a-f]{64}$/.test(first) ? first : null;
}

/** Bytes as lower-case hex. */
export function toHex(bytes: ArrayBuffer): string {
	return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A zip entry name that is safe to write below a folder: relative, no `..`, no backslash, no drive. */
export function safeEntry(name: string): boolean {
	if (name === '' || name.startsWith('/') || /[\\\0]/.test(name) || /^[A-Za-z]:/.test(name)) return false;
	return name.split('/').every((s) => s !== '..' && s !== '.');
}

/** The build's marker: which release the unpacked folder holds. */
export interface WebsiteStamp {
	version: string;
	sha256: string;
	repo: string;
}

/** A stored marker, if it is one. */
export function parseStamp(text: string | null): WebsiteStamp | null {
	if (text === null) return null;
	try {
		const v = JSON.parse(text) as Partial<Record<keyof WebsiteStamp, unknown>>;
		return typeof v.version === 'string' && typeof v.sha256 === 'string' && typeof v.repo === 'string' ? { version: v.version, sha256: v.sha256, repo: v.repo } : null;
	} catch {
		// a damaged marker is no marker: the build is downloaded again
		return null;
	}
}

/** The most a website release may be: the zip's download and the sum of its files unpacked. */
export const MAX_WEBSITE_BYTES = 100 * 1024 * 1024;

/** Why a zip can't be used as a website: not a zip, a file with an unsafe name, no index.html at its top level, too large. */
export type ZipProblem = 'not-zip' | 'unsafe-entry' | 'no-index' | 'too-large';

export class ZipContentError extends Error {
	constructor(readonly problem: ZipProblem, detail: string) {
		super(detail);
	}
}

/**
 * Inflates the entries `keep` asks for, after checking every entry's name and the sum of the sizes
 * the zip declares (fflate's unzipSync with its filter: the filter sees every entry before anything is
 * inflated). The inflated sizes are checked as well, so a zip that understates them gains nothing.
 */
function inflate(bytes: Uint8Array, keep: (name: string) => boolean, max: number): Record<string, Uint8Array> {
	// what the filter saw (an object: the filter runs inside unzipSync)
	const seen: { declared: number; unsafe: string | null } = { declared: 0, unsafe: null };
	const refused = (): ZipContentError | null => {
		if (seen.unsafe !== null) return new ZipContentError('unsafe-entry', `unsafe entry ${seen.unsafe}`);
		if (seen.declared > max) return new ZipContentError('too-large', `more than ${max} bytes unpacked`);
		return null;
	};
	let entries: Record<string, Uint8Array>;
	try {
		entries = unzipSync(bytes, {
			filter: (f) => {
				seen.declared += f.originalSize;
				if (!f.name.endsWith('/') && !safeEntry(f.name)) seen.unsafe ??= f.name;
				return refused() === null && !f.name.endsWith('/') && keep(f.name);
			},
		});
	} catch (e) {
		throw refused() ?? new ZipContentError('not-zip', `not a zip: ${e instanceof Error ? e.message : String(e)}`);
	}
	const problem = refused();
	if (problem !== null) throw problem;
	if (Object.values(entries).reduce((n, d) => n + d.byteLength, 0) > max) throw new ZipContentError('too-large', `more than ${max} bytes unpacked`);
	return entries;
}

/**
 * The files of a website zip (folders left out), by relative path. Throws ZipContentError for a zip
 * that can't be read, holds an unsafe name, has no index.html at its root, or unpacks to more than `max` bytes.
 */
export function unpackZip(bytes: Uint8Array, max = MAX_WEBSITE_BYTES): Map<string, Uint8Array> {
	const files = new Map(Object.entries(inflate(bytes, () => true, max)));
	if (!files.has('index.html')) throw new ZipContentError('no-index', 'no index.html at its root');
	return files;
}

/**
 * Checks a website zip as unpackZip does, but inflates only its index.html (the custom app's check
 * keeps nothing). Throws ZipContentError.
 */
export function checkZip(bytes: Uint8Array, max = MAX_WEBSITE_BYTES): void {
	if (inflate(bytes, (name) => name === 'index.html', max)['index.html'] === undefined) throw new ZipContentError('no-index', 'no index.html at its root');
}
