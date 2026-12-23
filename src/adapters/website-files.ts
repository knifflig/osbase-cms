/**
 * Where the unpacked website build lives, and writing it there: outside the vault, in this computer's
 * cache folder (`<cache>/osbase-cms/website/<owner>__<repo>/<version>`; cache: %LOCALAPPDATA% on
 * Windows, ~/Library/Caches on macOS, $XDG_CACHE_HOME or ~/.cache elsewhere).
 *
 * Not in the plugin's folder: SupaBase Jump's "Sync settings, themes and plugins" (`syncConfigFolder`,
 * checked in Jump 1.2.5's main.js: `shouldSkip`, `listAdapterFiles`) uploads every file below the
 * vault's config folder except its own data.json and sync state, the workspace files and .trash, so a
 * build there would be copied into public.vault_files and storage on every device, and downloaded by
 * every other device. Jump's own exclusions are the user's settings, which the plugin does not change
 * (src/adapters/jump.ts). The cache is also shared by the vaults of one computer, and safe to delete:
 * the next "Open website" downloads it again.
 *
 * A new build is written next to the old one and swapped in only when complete, so a failed download
 * never leaves half a website; once it is, the other versions next to it are removed (./website-host.ts,
 * `prune`). Desktop only (Node's fs, ./node.ts).
 */
import { nodeModule } from './node';

interface NodeFsPromises {
	readFile(path: string, encoding: 'utf8'): Promise<string>;
	writeFile(path: string, data: Uint8Array | string): Promise<void>;
	mkdir(path: string, opts: { recursive: true }): Promise<unknown>;
	rm(path: string, opts: { recursive: true; force: true }): Promise<void>;
	rename(from: string, to: string): Promise<void>;
	readdir(path: string, opts: { withFileTypes: true }): Promise<Array<{ name: string; isDirectory(): boolean }>>;
}
interface NodePath {
	join(...parts: string[]): string;
	dirname(path: string): string;
}
interface NodeOs {
	homedir(): string;
}
interface NodeProcess {
	platform: string;
	env: Record<string, string | undefined>;
}

/** The cache folder of this computer for a platform, its environment and home folder. */
export function cacheBase(platform: string, env: Record<string, string | undefined>, home: string, join: (...p: string[]) => string): string {
	if (platform === 'win32') return env['LOCALAPPDATA'] ?? join(home, 'AppData', 'Local');
	if (platform === 'darwin') return join(home, 'Library', 'Caches');
	const xdg = env['XDG_CACHE_HOME'];
	return xdg !== undefined && xdg !== '' ? xdg : join(home, '.cache');
}

/** The folder of one release's build (repo as owner/name). */
export function websiteCacheDir(repo: string, version: string): string {
	const path = nodeModule<NodePath>('path');
	const proc = nodeModule<NodeProcess>('process');
	const base = cacheBase(proc.platform, proc.env, nodeModule<NodeOs>('os').homedir(), (...p) => path.join(...p));
	return path.join(base, 'osbase-cms', 'website', repo.replace('/', '__'), version);
}

/** A text file's content; null if it is not there or can't be read. */
export async function readText(file: string): Promise<string | null> {
	try {
		return await nodeModule<{ promises: NodeFsPromises }>('fs').promises.readFile(file, 'utf8');
	} catch {
		// missing or unreadable counts as missing: the caller downloads the build again
		return null;
	}
}

/**
 * Writes `files` (relative path → bytes) and `stamp` (a text file, written last) as the folder `dir`,
 * replacing what was there. Throws fs's error; nothing is replaced then.
 */
export async function writeBuild(dir: string, files: ReadonlyMap<string, Uint8Array>, stamp: { name: string; text: string }): Promise<void> {
	const fs = nodeModule<{ promises: NodeFsPromises }>('fs').promises;
	const path = nodeModule<NodePath>('path');
	const next = `${dir}.new`;
	await fs.rm(next, { recursive: true, force: true });
	await fs.mkdir(next, { recursive: true });
	for (const [rel, data] of files) {
		const file = path.join(next, ...rel.split('/'));
		await fs.mkdir(path.dirname(file), { recursive: true });
		await fs.writeFile(file, data);
	}
	await fs.writeFile(path.join(next, stamp.name), stamp.text);
	await fs.rm(dir, { recursive: true, force: true });
	await fs.rename(next, dir);
}

/** The names of the folders in a folder; none if it is missing or unreadable. */
export async function listFolders(dir: string): Promise<string[]> {
	try {
		const entries = await nodeModule<{ promises: NodeFsPromises }>('fs').promises.readdir(dir, { withFileTypes: true });
		return entries.filter((e) => e.isDirectory()).map((e) => e.name);
	} catch {
		// no cache folder yet: nothing to remove
		return [];
	}
}

/** Removes a folder and everything below it. Throws fs's error. */
export async function removeFolder(dir: string): Promise<void> {
	await nodeModule<{ promises: NodeFsPromises }>('fs').promises.rm(dir, { recursive: true, force: true });
}

/** Writes a small text file (a folder's LAST_USED). Throws fs's error. */
export async function writeText(file: string, text: string): Promise<void> {
	await nodeModule<{ promises: NodeFsPromises }>('fs').promises.writeFile(file, text);
}
