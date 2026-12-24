/**
 * Getting the website build. A development build takes the first that exists: its checkout's
 * `pkg/website/dist` (on the computer it was built on), the copy in the plugin's `website-dev/` folder
 * (scripts/dev-vault.mjs puts it there, SupaBase Jump syncs it to every device), copied into the
 * store under a stamp with its content hash, and else the release download, like a release build. So
 * a development build synced to another device still shows the website, and no message ever asks the
 * user to build anything. A release
 * downloads `website-<version>.zip` of its own version from the release `website-<version>` of the app
 * osBase CMS delivers (DEFAULT_RELEASE_REPO) or of the custom app's repository (website.app, appRepo),
 * which may also have it on its release `<version>`, as 1.1.0 did (websiteTags) (requestUrl), checks
 * its SHA-256 (the hash written into main.js for the delivered app, else the release's `.sha256` file),
 * and unpacks it (fflate) into a build store (src/adapters/website-host.ts: the computer's cache
 * folder, the app's cache folder on mobile, or the plugin's folder). A stamp there says which release
 * it holds, so the next open needs no network; a new plugin version downloads again and removes the
 * builds no vault on this device used for 30 days.
 *
 * checkCustomApp tells the Publishing settings whether a custom app's release for this version can be
 * used. It downloads the `.sha256` first: a build of that hash already in the store needs nothing more.
 * Else it downloads the zip, checks its hash, and inflates only its index.html, keeping nothing.
 * Downloads and unpacked builds are capped at 100 MB (MAX_WEBSITE_BYTES). requestUrl has no streaming
 * or abort (checked 1.13–1.15 typings), so a larger download is refused once it arrived, never used.
 */
import { requestUrl } from 'obsidian';
import type { BuildStore } from '../../adapters/website-host';
import { asCmsError, type ErrorCode, WebsiteBuildError } from '../../core/errors';
import { DEFAULT_RELEASE_REPO } from '../../core/settings/defaults';
import { checksumUrl, checkZip, MAX_WEBSITE_BYTES, parseChecksum, parseStamp, toHex, unpackZip, websiteTag, websiteTags, type WebsiteStamp, ZipContentError, zipUrl } from '../../core/website/release';
import { logger } from '../../log/logger';
import type { BuildInfo } from './build-info';

const log = logger('website');

/** The stamp file in the unpacked build's folder. */
export const STAMP = '.release.json';

export interface BuildRequest {
	/** Where the build is unpacked to. */
	store: BuildStore;
	version: string;
	repo: string;
	info: BuildInfo;
	/** A development build's website for phones (the plugin's website-dev/ folder); a release build never reads it. */
	dev?: DevWebsite;
}

/** The vault folder a development build's website for phones is synced to, and how to read it. */
export interface DevWebsite {
	folder: string;
	/** Its files by relative path; null when it has no index.html. */
	read(): Promise<ReadonlyMap<string, Uint8Array> | null>;
}

/** The version a development build's website is kept under in a store. */
export const DEV_VERSION = 'dev';

/** A hash of a build's files (paths and contents), so a new development build replaces the old copy. */
async function filesHash(files: ReadonlyMap<string, Uint8Array>): Promise<string> {
	const enc = new TextEncoder();
	const parts: Uint8Array[] = [];
	for (const name of [...files.keys()].sort()) parts.push(enc.encode(`${name}\0${files.get(name)!.byteLength}\0`), files.get(name)!);
	const all = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
	let at = 0;
	for (const p of parts) {
		all.set(p, at);
		at += p.byteLength;
	}
	return toHex(await crypto.subtle.digest('SHA-256', all));
}

/**
 * A development build's website from the plugin's website-dev/ folder, copied into the store unless
 * the copy there has the same content hash; a store in the plugin's folder (no Capacitor) uses
 * website-dev/ itself. Then it is served like a release build. Null when website-dev/ has no website.
 */
async function prepareDev(req: BuildRequest, dev: DevWebsite): Promise<string | null> {
	const { store } = req;
	if (store.where === 'vault') return (await store.hasIndex(dev.folder)) ? dev.folder : null;
	const files = await dev.read();
	if (files === null) return null;
	const sha256 = await filesHash(files);
	const dir = store.folder(req.repo, DEV_VERSION);
	const stamp = parseStamp(await store.readText(`${dir}/${STAMP}`));
	if (stamp?.version !== DEV_VERSION || stamp.sha256 !== sha256 || !(await store.hasIndex(dir))) {
		await store.write(dir, files, { name: STAMP, text: JSON.stringify({ version: DEV_VERSION, sha256, repo: req.repo } satisfies WebsiteStamp) });
		log.info('Copied the development website ({count} files) from {from} into {dir}.', { count: files.size, from: dev.folder, dir, where: store.where });
	}
	await markUsed(store, dir);
	return dir;
}

type DownloadContext = { url: string; version: string; repo: string };

/** A download; with `missingOk`, null for HTTP 404 (a release or file that isn't there). */
async function download(url: string, ctx: DownloadContext): Promise<ArrayBuffer>;
async function download(url: string, ctx: DownloadContext, missingOk: boolean): Promise<ArrayBuffer | null>;
async function download(url: string, ctx: DownloadContext, missingOk = false): Promise<ArrayBuffer | null> {
	let res;
	try {
		res = await requestUrl({ url, throw: false });
	} catch (e) {
		throw new WebsiteBuildError('download', ctx, e);
	}
	if (missingOk && res.status === 404) return null;
	if (res.status !== 200) throw new WebsiteBuildError('download', { ...ctx, url: `${url} (HTTP ${res.status})` });
	const bytes = res.arrayBuffer;
	if (bytes.byteLength > MAX_WEBSITE_BYTES) throw new WebsiteBuildError('too-large', ctx);
	return bytes;
}

/** Where a release's website is: the tag of the release that carries it, and the hash its zip must have. */
interface WebsiteSource {
	tag: string;
	sha256: string;
}

/** The release `tag` as the website's source, by its `.sha256` file; with `missingOk`, null when it isn't there (HTTP 404). */
async function sourceAt(req: Pick<BuildRequest, 'repo' | 'version'>, tag: string): Promise<WebsiteSource>;
async function sourceAt(req: Pick<BuildRequest, 'repo' | 'version'>, tag: string, missingOk: true): Promise<WebsiteSource | null>;
async function sourceAt(req: Pick<BuildRequest, 'repo' | 'version'>, tag: string, missingOk = false): Promise<WebsiteSource | null> {
	const url = checksumUrl(req.repo, req.version, tag);
	const ctx = { url, version: req.version, repo: req.repo };
	const body = await download(url, ctx, missingOk);
	if (body === null) {
		log.debug('No {url}; trying the next release.', { url, repo: req.repo, version: req.version });
		return null;
	}
	const hash = parseChecksum(new TextDecoder().decode(body));
	if (hash === null) throw new WebsiteBuildError('checksum', ctx);
	return { tag, sha256: hash };
}

/**
 * The release the website comes from and the hash its zip must have: for the plugin's own repository
 * with a hash in main.js, the release `website-<version>` and that hash; else the first release in
 * websiteTags whose `.sha256` file is there (a 404 tries the next; the last one's 404 is the error).
 */
async function locate(req: Pick<BuildRequest, 'repo' | 'version' | 'info'>): Promise<WebsiteSource> {
	if (req.repo === DEFAULT_RELEASE_REPO && req.info.sha256 !== '') return { tag: websiteTag(req.version), sha256: req.info.sha256 };
	const tags = websiteTags(req.repo, req.version, DEFAULT_RELEASE_REPO);
	const last = tags.pop() ?? websiteTag(req.version);
	for (const tag of tags) {
		const source = await sourceAt(req, tag, true);
		if (source !== null) return source;
	}
	return sourceAt(req, last);
}

/** Whether the unpacked build is the one this request wants (no network needed). */
function current(stamp: WebsiteStamp | null, req: BuildRequest): boolean {
	if (stamp === null || stamp.version !== req.version || stamp.repo !== req.repo) return false;
	return req.repo !== DEFAULT_RELEASE_REPO || req.info.sha256 === '' || stamp.sha256 === req.info.sha256;
}

/**
 * The folder (in the request's store) of the website build, downloaded first if needed. Throws
 * WebsiteBuildError, WebsiteHostError.
 */
export async function prepareBuild(req: BuildRequest): Promise<string> {
	const { store } = req;
	if (req.info.devDist !== '') {
		// a development build's pkg/website/dist is a folder of the computer it was built on
		if (store.where === 'disk' && (await store.hasIndex(req.info.devDist))) {
			log.debug('Development build: the website comes from {dir}.', { dir: req.info.devDist });
			return req.info.devDist;
		}
		const dev = req.dev === undefined ? null : await prepareDev(req, req.dev);
		if (dev !== null) return dev;
		log.debug('Development build: no website in {dist} or {folder}, so the release {version} is used.', {
			dist: req.info.devDist,
			folder: req.dev?.folder ?? '(none)',
			version: req.version,
		});
	}
	const dir = store.folder(req.repo, req.version);
	if (current(parseStamp(await store.readText(`${dir}/${STAMP}`)), req) && (await store.hasIndex(dir))) {
		await markUsed(store, dir);
		return dir;
	}

	const { files, source } = await fetchRelease(req);
	try {
		await store.write(dir, files, { name: STAMP, text: JSON.stringify({ version: req.version, sha256: source.sha256, repo: req.repo } satisfies WebsiteStamp) });
	} catch (e) {
		throw new WebsiteBuildError('unpack', { url: zipUrl(req.repo, req.version, source.tag), version: req.version, repo: req.repo }, e);
	}
	log.info('Unpacked the website {version} ({count} files) into {dir}.', { version: req.version, count: files.size, dir, where: store.where });
	await markUsed(store, dir);
	await prune(store, dir);
	return dir;
}

/** A ZipContentError as the WebsiteBuildError that says what is wrong with the zip. */
function zipError(e: unknown, ctx: { url: string; version: string; repo: string }): WebsiteBuildError {
	if (!(e instanceof ZipContentError)) return new WebsiteBuildError('not-zip', ctx, e);
	return new WebsiteBuildError(e.problem === 'unsafe-entry' ? 'bad-entry' : e.problem, ctx, e);
}

/** The release's zip, downloaded and checked against its hash. Throws WebsiteBuildError (download, checksum, too-large). */
async function downloadZip(req: Pick<BuildRequest, 'repo' | 'version'>, { tag, sha256 }: WebsiteSource): Promise<Uint8Array> {
	const url = zipUrl(req.repo, req.version, tag);
	const ctx = { url, version: req.version, repo: req.repo };
	log.info('Downloading the website {version} from {repo}.', { version: req.version, repo: req.repo });
	const zip = await download(url, ctx);
	const got = toHex(await crypto.subtle.digest('SHA-256', zip));
	if (got !== sha256) {
		log.warning('The website {url} has SHA-256 {got}, expected {sha256}.', { url, got, sha256 });
		throw new WebsiteBuildError('checksum', ctx);
	}
	return new Uint8Array(zip);
}

/**
 * The release's zip, downloaded, checked against its hash and unpacked in memory. Throws
 * WebsiteBuildError (download, checksum, not-zip, no-index, bad-entry, too-large).
 */
async function fetchRelease(req: Pick<BuildRequest, 'repo' | 'version' | 'info'>): Promise<{ files: Map<string, Uint8Array>; source: WebsiteSource }> {
	const source = await locate(req);
	const zip = await downloadZip(req, source);
	try {
		return { files: unpackZip(zip), source };
	} catch (e) {
		throw zipError(e, { url: zipUrl(req.repo, req.version, source.tag), version: req.version, repo: req.repo });
	}
}

/** What checkCustomApp found: the release can be used, or why not (the error's code and user message). */
export type CustomAppCheck = { ok: true } | { ok: false; code: ErrorCode; reason: string };

/**
 * Whether the custom app's release for this version can be used: its `website-<version>.zip.sha256`
 * (on the release `website-<version>`, else `<version>`) names a hash, and either the store holds a build of this repository and version stamped with that
 * hash (no zip downloaded), or the zip matches the hash, is at most 100 MB, and has an index.html at
 * its root (only that file is inflated). Nothing is kept. Never throws: a failure is the answer,
 * logged as a warning.
 */
export async function checkCustomApp(req: { repo: string; version: string; store?: BuildStore }): Promise<CustomAppCheck> {
	try {
		// a custom app is never checked against the hash in main.js: that is the delivered app's
		const source = await locate({ ...req, info: { sha256: '', devDist: '' } });
		if (req.store !== undefined && (await holds(req.store, req.repo, req.version, source.sha256))) {
			log.debug('The custom app {repo} for version {version} is in the build store already.', { repo: req.repo, version: req.version, where: req.store.where });
			return { ok: true };
		}
		const zip = await downloadZip(req, source);
		try {
			checkZip(zip);
		} catch (e) {
			throw zipError(e, { url: zipUrl(req.repo, req.version, source.tag), version: req.version, repo: req.repo });
		}
		log.info('The custom app {repo} has a website for version {version}.', { repo: req.repo, version: req.version });
		return { ok: true };
	} catch (e) {
		const err = asCmsError(e, 'Check custom app');
		log.warning('The custom app {repo} can not be used: {reason}', { repo: req.repo, version: req.version, reason: err.message, code: err.code });
		return { ok: false, code: err.code, reason: err.userMessage };
	}
}

/** Whether the store holds the build of this repository and version, stamped with this hash. */
async function holds(store: BuildStore, repo: string, version: string, sha256: string): Promise<boolean> {
	const dir = store.folder(repo, version);
	try {
		const stamp = parseStamp(await store.readText(`${dir}/${STAMP}`));
		return stamp !== null && stamp.repo === repo && stamp.version === version && stamp.sha256 === sha256 && (await store.hasIndex(dir));
	} catch (e) {
		// a store that can't be read holds nothing usable: the zip is checked instead
		log.debug('Could not read the build store at {dir}: {reason}', { dir, reason: e instanceof Error ? e.message : String(e), where: store.where });
		return false;
	}
}

/** Notes the build's use, so another vault's pruning keeps it; a failure only risks a download later (logged). */
async function markUsed(store: BuildStore, dir: string): Promise<void> {
	try {
		await store.markUsed(dir);
	} catch (e) {
		log.debug('Could not note the use of the website build in {dir}: {reason}', { dir, reason: e instanceof Error ? e.message : String(e), where: store.where });
	}
}

/** Removes the older builds next to the new one; a failure only leaves them (logged). */
async function prune(store: BuildStore, dir: string): Promise<void> {
	try {
		const removed = await store.prune(dir);
		if (removed.length > 0) log.debug('Removed the older website builds {versions}.', { versions: removed.join(', '), where: store.where });
	} catch (e) {
		log.warning('Could not remove the older website builds next to {dir}: {reason}', { dir, reason: e instanceof Error ? e.message : String(e), where: store.where });
	}
}
