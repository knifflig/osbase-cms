/**
 * Getting the website build: a development build uses its checkout's `app/dist`; a release downloads
 * `website-<version>.zip` of its own version from the release repository (requestUrl), checks its
 * SHA-256 (the hash written into main.js for the plugin's own repository, else the release's
 * `.sha256` file), and unpacks it (fflate) into a folder outside the vault (src/adapters/website-files.ts
 * says why). A stamp there says which release it holds, so the next open needs no network, and a new
 * plugin version downloads again.
 */
import { requestUrl } from 'obsidian';
import { isBuildFolder } from '../../adapters/website-server';
import { readText, writeBuild } from '../../adapters/website-files';
import { WebsiteBuildError, WebsiteSetupError } from '../../core/errors';
import { DEFAULT_RELEASE_REPO } from '../../core/settings/defaults';
import { checksumUrl, parseChecksum, parseStamp, toHex, unpackZip, type WebsiteStamp, zipUrl } from '../../core/website/release';
import { logger } from '../../log/logger';
import type { BuildInfo } from './build-info';

const log = logger('website');

/** The stamp file in the unpacked build's folder. */
export const STAMP = '.release.json';

export interface BuildRequest {
	/** The absolute folder the build is unpacked into (websiteCacheDir). */
	dir: string;
	version: string;
	repo: string;
	info: BuildInfo;
}

async function download(url: string, ctx: { url: string; version: string; repo: string }): Promise<ArrayBuffer> {
	let res;
	try {
		res = await requestUrl({ url, throw: false });
	} catch (e) {
		throw new WebsiteBuildError('download', ctx, e);
	}
	if (res.status !== 200) throw new WebsiteBuildError('download', { ...ctx, url: `${url} (HTTP ${res.status})` });
	return res.arrayBuffer;
}

/** The hash the zip must have: the one in main.js for the plugin's own repository, else the release's .sha256 file. */
async function expectedHash(req: BuildRequest): Promise<string> {
	if (req.repo === DEFAULT_RELEASE_REPO && req.info.sha256 !== '') return req.info.sha256;
	const url = checksumUrl(req.repo, req.version);
	const ctx = { url, version: req.version, repo: req.repo };
	const hash = parseChecksum(new TextDecoder().decode(await download(url, ctx)));
	if (hash === null) throw new WebsiteBuildError('checksum', ctx);
	return hash;
}

/** Whether the unpacked build is the one this request wants (no network needed). */
function current(stamp: WebsiteStamp | null, req: BuildRequest): boolean {
	if (stamp === null || stamp.version !== req.version || stamp.repo !== req.repo) return false;
	return req.repo !== DEFAULT_RELEASE_REPO || req.info.sha256 === '' || stamp.sha256 === req.info.sha256;
}

/**
 * The absolute folder of the website build to serve, downloaded first if needed. Throws
 * WebsiteSetupError (no build in a development checkout; not the desktop app), WebsiteBuildError.
 */
export async function prepareBuild(req: BuildRequest): Promise<string> {
	if (req.info.devDist !== '') {
		if (!isBuildFolder(req.info.devDist)) throw new WebsiteSetupError('dev-build', req.info.devDist);
		log.debug('Development build: the website comes from {dir}.', { dir: req.info.devDist });
		return req.info.devDist;
	}
	const dir = req.dir;
	if (current(parseStamp(await readText(`${dir}/${STAMP}`)), req) && isBuildFolder(dir)) return dir;

	const url = zipUrl(req.repo, req.version);
	const ctx = { url, version: req.version, repo: req.repo };
	const sha256 = await expectedHash(req);
	log.info('Downloading the website {version} from {repo}.', { version: req.version, repo: req.repo });
	const zip = await download(url, ctx);
	const got = toHex(await crypto.subtle.digest('SHA-256', zip));
	if (got !== sha256) {
		log.warning('The website {url} has SHA-256 {got}, expected {sha256}.', { url, got, sha256 });
		throw new WebsiteBuildError('checksum', ctx);
	}
	let files;
	try {
		files = unpackZip(new Uint8Array(zip));
		await writeBuild(dir, files, { name: STAMP, text: JSON.stringify({ version: req.version, sha256, repo: req.repo } satisfies WebsiteStamp) });
	} catch (e) {
		throw new WebsiteBuildError('unpack', ctx, e);
	}
	log.info('Unpacked the website {version} ({count} files) into {dir}.', { version: req.version, count: files.size, dir });
	return dir;
}
