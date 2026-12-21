/**
 * The unpacked website build in the plugin's folder, written and read through the vault's DataAdapter
 * (public API, on desktop and mobile alike). A new build is written next to the old one and swapped in
 * only when complete, so a failed download never leaves half a website.
 */
import { type App, FileSystemAdapter, normalizePath } from 'obsidian';

/** Reads a text file of the config folder; null if it is not there or can't be read. */
export async function readConfigText(app: App, path: string): Promise<string | null> {
	const adapter = app.vault.adapter;
	try {
		return (await adapter.exists(path)) ? await adapter.read(path) : null;
	} catch {
		// unreadable counts as missing: the caller downloads the build again
		return null;
	}
}

async function removeFolder(app: App, dir: string): Promise<void> {
	if (await app.vault.adapter.exists(dir)) await app.vault.adapter.rmdir(dir, true);
}

/**
 * Writes `files` (relative path → bytes) and `stamp` (a text file, written last) as the folder `dir`,
 * replacing what was there. Throws the adapter's error; nothing is replaced then.
 */
export async function writeBuild(app: App, dir: string, files: ReadonlyMap<string, Uint8Array>, stamp: { name: string; text: string }): Promise<void> {
	const adapter = app.vault.adapter;
	const next = normalizePath(`${dir}.new`);
	await removeFolder(app, next);
	await adapter.mkdir(next);
	const made = new Set<string>([next]);
	for (const [rel, data] of files) {
		const path = normalizePath(`${next}/${rel}`);
		const parent = path.slice(0, path.lastIndexOf('/'));
		if (!made.has(parent)) {
			await adapter.mkdir(parent);
			made.add(parent);
		}
		await adapter.writeBinary(path, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
	}
	await adapter.write(normalizePath(`${next}/${stamp.name}`), stamp.text);
	await removeFolder(app, dir);
	await adapter.rename(next, dir);
}

/** The absolute path of a vault path on this device; null where the vault is no folder on disk (mobile). */
export function absolutePath(app: App, path: string): string | null {
	const adapter = app.vault.adapter;
	return adapter instanceof FileSystemAdapter ? adapter.getFullPath(path) : null;
}
