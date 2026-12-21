/**
 * The website build of a plugin release: `website-<version>.zip` and its checksum file
 * `website-<version>.zip.sha256` (`sha256sum` output: the hex hash, then the file name), attached to
 * the GitHub release of the plugin's version by .github/workflows/release.yml, and the zip's contents.
 */
import { unzipSync } from 'fflate';

export function zipName(version: string): string {
	return `website-${version}.zip`;
}

export function releaseAssetUrl(repo: string, version: string, name: string): string {
	return `https://github.com/${repo}/releases/download/${encodeURIComponent(version)}/${encodeURIComponent(name)}`;
}

export function zipUrl(repo: string, version: string): string {
	return releaseAssetUrl(repo, version, zipName(version));
}

export function checksumUrl(repo: string, version: string): string {
	return releaseAssetUrl(repo, version, `${zipName(version)}.sha256`);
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

export class ZipContentError extends Error {}

/**
 * The files of a website zip (folders left out), by relative path. Throws ZipContentError for a zip
 * that can't be read, holds an unsafe name, or has no index.html at its root.
 */
export function unpackZip(bytes: Uint8Array): Map<string, Uint8Array> {
	let entries: Record<string, Uint8Array>;
	try {
		entries = unzipSync(bytes);
	} catch (e) {
		throw new ZipContentError(`not a zip: ${e instanceof Error ? e.message : String(e)}`);
	}
	const files = new Map<string, Uint8Array>();
	for (const [name, data] of Object.entries(entries)) {
		if (name.endsWith('/')) continue;
		if (!safeEntry(name)) throw new ZipContentError(`unsafe entry ${name}`);
		files.set(name, data);
	}
	if (!files.has('index.html')) throw new ZipContentError('no index.html at its root');
	return files;
}
