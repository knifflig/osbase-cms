#!/usr/bin/env node
// Pins the web app build a plugin build uses (src/core/website/webapp.ts): writes pkg/webapp/webapp.json
// ({ "version", "sha256" }, which esbuild.config.mjs writes into main.js) and pkg/webapp/status.css
// (the zip's status/status.css, the status pages' stylesheet esbuild bundles), after checking that
//   - the version is x.y.z or x.y.z-pre.n (a prerelease pin is fine for main's plugin: the plugin pins
//     the web app build, and a released plugin downloads the same build from the web app release
//     webapp-<x.y.z>, webappSource; promoting the web app needs no new pin);
//   - the zip matches its .sha256 file and holds index.html and status/status.css.
// The zip is the release asset website-<v>.zip of the release webapp-<version> (<v> without -pre) on
// GitHub, with its .sha256 next to it, downloaded with fetch; or a local zip (--zip, for tests and
// before the release exists), checked against FILE.sha256 when there is one.
//
// Run: npm run webapp:pin <version> [--zip FILE] [--repo owner/name] [--root DIR]
//      node scripts/webapp-pin.mjs --check [--plugin-version V] [--root DIR]
//        --check: no network, writes nothing; fails unless webapp.json is a pin and status.css is there;
//        prints the pin as JSON with `source`, the web app version whose release webapp-<source> the
//        plugin version V downloads it from (webappSource: a prerelease V the pin itself, a release V
//        the pin's x.y.z). V defaults to what a push of this checkout to main releases: the prerelease
//        <manifest.json's x.y.z>-pre.<n> (release.yml). Used by webapp-check.sh and release-check.sh.
//      --repo   default knifflig/osbase-cms;  --root  the checkout (default this one)
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { isPrerelease, parsePin, releaseOf, validVersion, webappSource, webappTag } from '../src/core/website/webapp.ts';

const args = process.argv.slice(2);
const opt = (name) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : undefined;
};
const die = (msg) => {
	console.error(`webapp-pin: ${msg}`);
	process.exit(1);
};
const root = path.resolve(opt('root') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const pinFile = path.join(root, 'pkg', 'webapp', 'webapp.json');
const cssFile = path.join(root, 'pkg', 'webapp', 'status.css');
const manifestVersion = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version;
// a push to main makes the prerelease <x.y.z>-pre.<n> of manifest.json's version (any n: the rule reads only whether it is one)
const pluginVersion = opt('plugin-version') ?? (isPrerelease(manifestVersion) ? manifestVersion : `${manifestVersion}-pre.1`);
const shown = opt('plugin-version') === undefined && !isPrerelease(manifestVersion) ? `${manifestVersion}-pre.<n>` : pluginVersion;

if (args.includes('--check')) {
	const pin = fs.existsSync(pinFile) ? parsePin(fs.readFileSync(pinFile, 'utf8')) : null;
	if (pin === null) die(`${path.relative(root, pinFile)} is no pin: run npm run webapp:pin <version>`);
	const source = webappSource(pluginVersion, pin.version);
	if (source === null) die(`${pluginVersion} is no plugin version x.y.z or x.y.z-pre.n`);
	if (!fs.existsSync(cssFile)) die(`${path.relative(root, cssFile)} is missing: run npm run webapp:pin ${pin.version}`);
	console.error(`webapp-pin: the plugin ${shown} downloads the pinned web app ${pin.version} from the release ${webappTag(source)}`);
	console.log(JSON.stringify({ ...pin, source }));
	process.exit(0);
}

const version = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (version === undefined) die('give the web app version to pin, e.g. npm run webapp:pin 1.0.0');
if (!validVersion(version)) die(`${version} is no version x.y.z or x.y.z-pre.n`);
const repo = opt('repo') ?? 'knifflig/osbase-cms';
const name = `website-${releaseOf(version)}.zip`;
const tag = webappTag(version);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const firstWord = (text) => (text.trim().split(/\s+/)[0] ?? '').toLowerCase();

let zip;
let listed;
const local = opt('zip');
if (local !== undefined) {
	zip = new Uint8Array(fs.readFileSync(local));
	listed = fs.existsSync(`${local}.sha256`) ? firstWord(fs.readFileSync(`${local}.sha256`, 'utf8')) : null;
} else {
	const url = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`;
	const get = async (u) => {
		const res = await fetch(u).catch((e) => die(`could not download ${u}: ${e.message}`));
		if (!res.ok) die(`could not download ${u}: HTTP ${res.status}${res.status === 404 ? ` (is there a release ${tag}?)` : ''}`);
		return new Uint8Array(await res.arrayBuffer());
	};
	zip = await get(url);
	listed = firstWord(new TextDecoder().decode(await get(`${url}.sha256`)));
}
const hash = sha256(zip);
if (listed !== null && listed !== hash) die(`${name} has SHA-256 ${hash}, its .sha256 file says ${listed}`);

let files;
try {
	files = unzipSync(zip, { filter: (f) => f.name === 'index.html' || f.name === 'status/status.css' });
} catch (e) {
	die(`${name} is not a zip: ${e.message}`);
}
if (files['index.html'] === undefined) die(`${name} has no index.html at its top level`);
if (files['status/status.css'] === undefined) die(`${name} has no status/status.css (the status pages' stylesheet)`);

fs.mkdirSync(path.dirname(pinFile), { recursive: true });
fs.writeFileSync(cssFile, files['status/status.css']);
fs.writeFileSync(pinFile, `${JSON.stringify({ version, sha256: hash }, null, '\t')}\n`);
console.error(`webapp-pin: pinned the web app ${version} (${tag}/${name}, SHA-256 ${hash}) and its status.css: commit pkg/webapp/`);
