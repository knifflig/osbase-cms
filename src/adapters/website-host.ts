/**
 * Where the website preview's build is kept and how the frame reaches it, chosen by platform:
 *  - desktop app: this computer's cache folder (./website-files.ts, Node's fs), served by the local
 *    server (./website-server.ts) at http://127.0.0.1:<port>;
 *  - mobile: the app's cache folder through Capacitor's Filesystem plugin (`window.Capacitor.Plugins
 *    .Filesystem`, directory 'CACHE': not in the vault, so SupaBase Jump never syncs it; checked on
 *    Obsidian 1.15.1 for iOS), else, only when this app has no Filesystem plugin, the plugin's own folder
 *    through the vault adapter. The frame loads
 *    index.html from a blob: URL whose <base href> is that folder's URL (Capacitor.convertFileSrc, or
 *    the adapter's resource path), so its assets come from the folder. A blob: URL has Obsidian's
 *    origin, so the frame is sandboxed without allow-same-origin (an opaque origin) and its scripts
 *    can't reach Obsidian; probeIsolation (below) checks once per plugin load that the website's
 *    module scripts still load that way.
 *
 * Capacitor is no public API of Obsidian (an unofficial one): every call is guarded here and its
 * failures become WebsiteHostError. Checked against Capacitor's Filesystem plugin 5–7 (writeFile with
 * base64 data and `recursive`, readFile with encoding 'utf8', stat, readdir (names, or objects with a
 * name), rmdir with `recursive`, rename, getUri) and `Capacitor.convertFileSrc`, as Obsidian 1.15 for
 * iOS and Android ships them.
 */
import { type App, Platform } from 'obsidian';
import { WebsiteHostError } from '../core/errors';
import { folderOf, isProbeMessage, LAST_USED, OPAQUE_SANDBOX, parseLastUsed, PROBE_FILE, PROBE_PAGE, PROBE_SCRIPT, PROBE_WAIT_MS, staleVersions, withBase } from '../core/website/preview';
import { isBuildFolder, servedRoots } from './website-server';
import { listFolders, readText, removeFolder, websiteCacheDir, writeBuild, writeText } from './website-files';
import { nodeModule } from './node';

/** One place a build can be unpacked to, as getting the build needs it (src/features/website/build.ts). */
export interface BuildStore {
	/** Which kind: the computer's cache folder, the app's cache folder (Capacitor) or the plugin's folder. */
	readonly where: 'disk' | 'cache' | 'vault';
	/** The folder of one release's build. */
	folder(repo: string, version: string): string;
	/** A text file's content; null if missing or unreadable. */
	readText(file: string): Promise<string | null>;
	/** Whether a folder holds a build (its index.html). */
	hasIndex(dir: string): Promise<boolean>;
	/** Writes the files and then the stamp as the folder `dir`, replacing what was there. */
	write(dir: string, files: ReadonlyMap<string, Uint8Array>, stamp: { name: string; text: string }): Promise<void>;
	/** Notes in the build's folder that a preview uses it now (LAST_USED). */
	markUsed(dir: string): Promise<void>;
	/** Writes a small text file into a build's folder (the isolation probe's script). */
	writeText(file: string, text: string): Promise<void>;
	/**
	 * Removes the other versions next to `dir` that no vault used in the last 30 days and none serves
	 * now (the cache is shared by every vault on the device); returns their names.
	 */
	prune(dir: string): Promise<string[]>;
	/** The folder's URL for a page's <base href> (mobile stores; the desktop serves it instead). */
	folderUrl(dir: string): Promise<string>;
}

function parentAndName(dir: string): { parent: string; name: string } {
	const cut = Math.max(dir.lastIndexOf('/'), dir.lastIndexOf('\\'));
	return { parent: dir.slice(0, cut), name: dir.slice(cut + 1) };
}

/** Which of the folders `names` in `parent` to remove, by their LAST_USED files. */
async function staleIn(parent: string, names: readonly string[], current: string, read: (file: string) => Promise<string | null>, busy: ReadonlySet<string> = new Set()): Promise<string[]> {
	const folders = await Promise.all(names.map(async (name) => ({ name, lastUsed: parseLastUsed(await read(`${parent}/${name}/${LAST_USED}`)) })));
	return staleVersions(folders, current, Date.now(), busy);
}

// --- desktop: the computer's cache folder -----------------------------------------------------

interface NodePath {
	join(...parts: string[]): string;
	resolve(...parts: string[]): string;
	dirname(path: string): string;
	basename(path: string): string;
}

export function diskStore(): BuildStore {
	return {
		where: 'disk',
		folder: websiteCacheDir,
		readText,
		hasIndex: async (dir) => isBuildFolder(dir),
		write: writeBuild,
		markUsed: (dir) => writeText(`${dir}/${LAST_USED}`, String(Date.now())),
		writeText,
		prune: async (dir) => {
			const path = nodeModule<NodePath>('path');
			const full = path.resolve(dir);
			const parent = path.dirname(full);
			// a folder a local server of this Obsidian serves (another vault's, maybe) stays
			const busy = new Set([...servedRoots()].filter((r) => path.dirname(r) === parent).map((r) => path.basename(r)));
			const stale = await staleIn(parent, await listFolders(parent), path.basename(full), readText, busy);
			for (const n of stale) await removeFolder(path.join(parent, n));
			return stale;
		},
		folderUrl: async () => {
			throw new WebsiteHostError('give a folder URL', 'cache');
		},
	};
}

// --- mobile: Capacitor's cache folder -----------------------------------------------------------

/** The calls of Capacitor's Filesystem plugin used here. */
interface CapFilesystem {
	writeFile(o: { path: string; data: string; directory: string; recursive?: boolean; encoding?: string }): Promise<unknown>;
	readFile(o: { path: string; directory: string; encoding?: string }): Promise<{ data: unknown }>;
	stat(o: { path: string; directory: string }): Promise<unknown>;
	readdir(o: { path: string; directory: string }): Promise<{ files: unknown[] }>;
	rmdir(o: { path: string; directory: string; recursive?: boolean }): Promise<unknown>;
	rename(o: { from: string; to: string; directory: string }): Promise<unknown>;
	getUri(o: { path: string; directory: string }): Promise<{ uri: string }>;
}
interface Capacitor {
	Plugins?: { Filesystem?: Partial<CapFilesystem> };
	convertFileSrc?: (uri: string) => string;
}

const CAP_DIR = 'CACHE';
const CAP_ROOT = 'osbase-cms/website';
const CAP_CALLS: Array<keyof CapFilesystem> = ['writeFile', 'readFile', 'stat', 'readdir', 'rmdir', 'rename', 'getUri'];

/** Capacitor's Filesystem plugin and convertFileSrc, when this app has both; else null. */
function capacitor(): { fs: CapFilesystem; convert: (uri: string) => string } | null {
	const cap = (window as unknown as { Capacitor?: Capacitor }).Capacitor;
	const fs = cap?.Plugins?.Filesystem;
	const convert = cap?.convertFileSrc;
	if (fs === undefined || typeof convert !== 'function' || CAP_CALLS.some((c) => typeof fs[c] !== 'function')) return null;
	return { fs: fs as CapFilesystem, convert: (uri) => convert.call(cap, uri) };
}

/** Bytes as base64, in chunks (String.fromCharCode takes a limited number of arguments). */
export function toBase64(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

/** The files of a readdir answer: names (Capacitor 3) or objects with a name and a type (4 and later). */
function dirNames(files: readonly unknown[]): string[] {
	return files.flatMap((f) => (typeof f === 'string' ? [f] : typeof f === 'object' && f !== null && typeof (f as { name?: unknown }).name === 'string' ? [(f as { name: string }).name] : []));
}

/** The app's cache folder through Capacitor; null when this app has no Filesystem plugin. */
export function capacitorStore(): BuildStore | null {
	const cap = capacitor();
	if (cap === null) return null;
	const { fs, convert } = cap;
	const step = async <T>(op: string, fn: () => Promise<T>): Promise<T> => {
		try {
			return await fn();
		} catch (e) {
			throw new WebsiteHostError(op, 'cache', e);
		}
	};
	const exists = (path: string) => fs.stat({ path, directory: CAP_DIR }).then(() => true, () => false);
	const capRead = async (file: string): Promise<string | null> => {
		try {
			const { data } = await fs.readFile({ path: file, directory: CAP_DIR, encoding: 'utf8' });
			return typeof data === 'string' ? data : null;
		} catch {
			// missing or unreadable counts as missing: the build is written again
			return null;
		}
	};
	return {
		where: 'cache',
		folder: (repo, version) => `${CAP_ROOT}/${repo.replace('/', '__')}/${version}`,
		readText: capRead,
		hasIndex: (dir) => exists(`${dir}/index.html`),
		write: async (dir, files, stamp) => {
			const next = `${dir}.new`;
			if (await exists(next)) await step('remove an unfinished build', () => fs.rmdir({ path: next, directory: CAP_DIR, recursive: true }));
			for (const [rel, data] of files) {
				await step('write the files', () => fs.writeFile({ path: `${next}/${rel}`, data: toBase64(data), directory: CAP_DIR, recursive: true }));
			}
			await step('write the files', () => fs.writeFile({ path: `${next}/${stamp.name}`, data: stamp.text, encoding: 'utf8', directory: CAP_DIR, recursive: true }));
			if (await exists(dir)) await step('replace the old build', () => fs.rmdir({ path: dir, directory: CAP_DIR, recursive: true }));
			await step('replace the old build', () => fs.rename({ from: next, to: dir, directory: CAP_DIR }));
		},
		markUsed: async (dir) => {
			await step('note its use', () => fs.writeFile({ path: `${dir}/${LAST_USED}`, data: String(Date.now()), encoding: 'utf8', directory: CAP_DIR, recursive: true }));
		},
		writeText: async (file, text) => {
			await step('write a file', () => fs.writeFile({ path: file, data: text, encoding: 'utf8', directory: CAP_DIR, recursive: true }));
		},
		prune: async (dir) => {
			const { parent, name } = parentAndName(dir);
			const { files } = await step('list the builds', () => fs.readdir({ path: parent, directory: CAP_DIR }));
			const stale = await staleIn(parent, dirNames(files), name, capRead);
			for (const n of stale) await step('remove an old build', () => fs.rmdir({ path: `${parent}/${n}`, directory: CAP_DIR, recursive: true }));
			return stale;
		},
		folderUrl: async (dir) => {
			const { uri } = await step('give a folder URL', () => fs.getUri({ path: `${dir}/index.html`, directory: CAP_DIR }));
			return folderOf(convert(uri));
		},
	};
}

// --- mobile fallback: the plugin's own folder -------------------------------------------------

/** The vault adapter's calls used here (DataAdapter). */
interface Adapter {
	exists(path: string): Promise<boolean>;
	read(path: string): Promise<string>;
	write(path: string, data: string): Promise<void>;
	writeBinary(path: string, data: ArrayBuffer): Promise<void>;
	mkdir(path: string): Promise<void>;
	rmdir(path: string, recursive: boolean): Promise<void>;
	rename(from: string, to: string): Promise<void>;
	list(path: string): Promise<{ files: string[]; folders: string[] }>;
	getResourcePath(path: string): string;
}

/**
 * The plugin's folder (`<plugin dir>/website/<owner>__<repo>/<version>`) through the vault adapter:
 * the fallback when this app has no Capacitor Filesystem plugin. SupaBase Jump's "Sync settings, themes and
 * plugins" uploads this folder too (./website-files.ts says why the desktop avoids it); on a phone
 * without the cache it is the only place the app can load files from.
 */
export function vaultStore(app: App, pluginDir: string): BuildStore {
	const a = app.vault.adapter as unknown as Adapter;
	const step = async <T>(op: string, fn: () => Promise<T>): Promise<T> => {
		try {
			return await fn();
		} catch (e) {
			throw new WebsiteHostError(op, 'vault', e);
		}
	};
	const mkdirs = async (path: string) => {
		const parts = path.split('/');
		for (let i = 1; i <= parts.length; i++) {
			const p = parts.slice(0, i).join('/');
			if (!(await a.exists(p))) await a.mkdir(p);
		}
	};
	const vaultRead = async (file: string): Promise<string | null> => {
		try {
			return (await a.exists(file)) ? await a.read(file) : null;
		} catch {
			// unreadable counts as missing: the build is written again
			return null;
		}
	};
	return {
		where: 'vault',
		folder: (repo, version) => `${pluginDir}/website/${repo.replace('/', '__')}/${version}`,
		readText: vaultRead,
		hasIndex: async (dir) => a.exists(`${dir}/index.html`),
		write: (dir, files, stamp) =>
			step('write the files', async () => {
				const next = `${dir}.new`;
				if (await a.exists(next)) await a.rmdir(next, true);
				for (const [rel, data] of files) {
					const file = `${next}/${rel}`;
					await mkdirs(file.slice(0, file.lastIndexOf('/')));
					await a.writeBinary(file, data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
				}
				await mkdirs(next);
				await a.write(`${next}/${stamp.name}`, stamp.text);
				if (await a.exists(dir)) await a.rmdir(dir, true);
				await a.rename(next, dir);
			}),
		prune: (dir) =>
			step('remove an old build', async () => {
				const { parent, name } = parentAndName(dir);
				const names = (await a.list(parent)).folders.map((f) => f.slice(f.lastIndexOf('/') + 1));
				const stale = await staleIn(parent, names, name, vaultRead);
				for (const n of stale) await a.rmdir(`${parent}/${n}`, true);
				return stale;
			}),
		markUsed: (dir) => step('note its use', () => a.write(`${dir}/${LAST_USED}`, String(Date.now()))),
		writeText: (file, text) => step('write a file', () => a.write(file, text)),
		folderUrl: async (dir) => folderOf(a.getResourcePath(`${dir}/index.html`)),
	};
}

/**
 * The files below a vault folder (the plugin's website-dev/, a development build's website for
 * phones), by path relative to it; null when the folder has no index.html. Throws WebsiteHostError.
 */
export async function readVaultFolder(app: App, dir: string): Promise<Map<string, Uint8Array> | null> {
	const a = app.vault.adapter;
	try {
		if (!(await a.exists(`${dir}/index.html`))) return null;
		const files = new Map<string, Uint8Array>();
		const walk = async (folder: string): Promise<void> => {
			const listed = await a.list(folder);
			for (const file of listed.files) files.set(file.slice(dir.length + 1), new Uint8Array(await a.readBinary(file)));
			for (const sub of listed.folders) await walk(sub);
		};
		await walk(dir);
		return files;
	} catch (e) {
		throw new WebsiteHostError('read the development website', 'vault', e);
	}
}

// --- by platform ------------------------------------------------------------------------------

/** Whether the frame loads from the local server (the desktop app) or from a blob: page (mobile). */
export function usesLocalServer(): boolean {
	return Platform.isDesktopApp;
}

/** Where the build is kept: the computer's cache on desktop; on mobile the app's cache, the plugin's folder only without Capacitor's Filesystem. */
export function buildStore(app: App, pluginDir: string): BuildStore {
	if (usesLocalServer()) return diskStore();
	return capacitorStore() ?? vaultStore(app, pluginDir);
}

// --- the page of a blob: frame --------------------------------------------------------------

/** A blob: URL of an HTML page (the caller revokes it with revokePage when the frame closes). */
export function pageUrl(html: string): string {
	return URL.createObjectURL(new Blob([html], { type: 'text/html' }));
}

export function revokePage(url: string): void {
	URL.revokeObjectURL(url);
}

// --- mobile: whether an opaque frame can run the website ----------------------------------------

/** The parts of the DOM the probe uses (the window the plugin runs in). */
export interface ProbeHost {
	document: Pick<Document, 'createElement' | 'body'>;
	addEventListener(type: 'message', cb: (e: MessageEvent) => void): void;
	removeEventListener(type: 'message', cb: (e: MessageEvent) => void): void;
}

/**
 * Whether a frame without an origin of its own (OPAQUE_SANDBOX) runs module scripts from a build's
 * folder: under an opaque origin, module scripts from capacitor:// or app:// may need CORS headers the
 * app doesn't send, which was not verified on iOS. Writes PROBE_SCRIPT into the folder, loads a hidden
 * opaque blob: page that imports it, and waits up to `waitMs` for its message from that frame's
 * window. Never throws: a failed step counts as false (`reason` says which).
 */
export async function probeIsolation(store: BuildStore, dir: string, host: ProbeHost = window, waitMs = PROBE_WAIT_MS): Promise<{ isolated: boolean; reason: string }> {
	let url: string | null = null;
	try {
		await store.writeText(`${dir}/${PROBE_FILE}`, PROBE_SCRIPT);
		url = pageUrl(withBase(PROBE_PAGE, await store.folderUrl(dir)));
	} catch (e) {
		return { isolated: false, reason: e instanceof Error ? e.message : String(e) };
	}
	const page = url;
	return new Promise((resolve) => {
		let timer: number | null = null;
		let frame: HTMLIFrameElement | null = null;
		const done = (isolated: boolean, reason: string) => {
			if (timer !== null) window.clearTimeout(timer);
			host.removeEventListener('message', onMessage);
			frame?.remove();
			revokePage(page);
			resolve({ isolated, reason });
		};
		const onMessage = (e: MessageEvent) => {
			if (frame !== null && e.source !== null && e.source === frame.contentWindow && isProbeMessage(e.data)) done(true, 'the probe ran');
		};
		try {
			host.addEventListener('message', onMessage);
			frame = host.document.createElement('iframe');
			frame.setAttribute('sandbox', OPAQUE_SANDBOX);
			frame.setAttribute('aria-hidden', 'true');
			frame.className = 'osbase-cms-website-probe';
			timer = window.setTimeout(() => done(false, `the probe sent no message within ${waitMs} ms`), waitMs);
			host.document.body.appendChild(frame);
			frame.src = page;
		} catch (e) {
			done(false, e instanceof Error ? e.message : String(e));
		}
	});
}
