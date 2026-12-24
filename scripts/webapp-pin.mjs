#!/usr/bin/env node
// Pins the web app a plugin build uses (src/core/website/webapp.ts): writes pkg/webapp/webapp.json
// ({ "version", "sha256" }, which esbuild.config.mjs writes into main.js) and pkg/webapp/status.css
// (the zip's status/status.css, the status pages' stylesheet esbuild bundles), after checking that
//   - the version is x.y.z or x.y.z-pre.n and the plugin version may use it (webappAllowed: a plugin
//     x.y.z only a released web app, a plugin x.y.z-pre.n any). The plugin version is --plugin-version,
//     else what a push of this checkout to main releases: the prerelease <manifest.json's x.y.z>-pre.<n>
//     (release.yml), which may use a prerelease web app; promote-plugin.yml checks the pin again for the
//     release x.y.z (--check --plugin-version x.y.z), so a prerelease pin is noted as one to replace;
//   - the zip matches its .sha256 file and holds index.html and status/status.css.
// The zip is the release asset website-<v>.zip of the release webapp-<version> (<v> without -pre) on
// GitHub, with its .sha256 next to it, downloaded with fetch; or a local zip (--zip, for tests and
// before the release exists), checked against FILE.sha256 when there is one.
//
// Run: npm run webapp:pin <version> [--zip FILE] [--repo owner/name] [--root DIR]
//      node scripts/webapp-pin.mjs --check [--plugin-version V] [--root DIR]
//        --check: no network, writes nothing; fails unless webapp.json is a pin that the plugin version
//        (as above) may use and status.css is there; prints the pin as JSON (release.yml,
//        promote-plugin.yml, release-check.sh)
//      --repo   default knifflig/osbase-cms;  --root  the checkout (default this one)
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { isPrerelease, parsePin, releaseOf, validVersion, webappAllowed, webappTag } from '../src/core/website/webapp.ts';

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
const forPrerelease = opt('plugin-version') === undefined && !isPrerelease(manifestVersion);
const note = (version) => {
	if (forPrerelease && isPrerelease(version)) console.error(`webapp-pin: note: the release ${manifestVersion} (promote-plugin.yml) needs a released web app: pin webapp-${releaseOf(version)} before promoting`);
};
const rule = (version) =>
	webappAllowed(pluginVersion, version) ||
	die(
		validVersion(version)
			? `the plugin ${pluginVersion} is a release and may use only a released web app, not the prerelease ${version}: pin a release webapp-x.y.z (promote-webapp.yml makes it)`
			: `${validVersion(pluginVersion) ? version : pluginVersion} is no version x.y.z or x.y.z-pre.n`,
	);

if (args.includes('--check')) {
	const pin = fs.existsSync(pinFile) ? parsePin(fs.readFileSync(pinFile, 'utf8')) : null;
	if (pin === null) die(`${path.relative(root, pinFile)} is no pin: run npm run webapp:pin <version>`);
	rule(pin.version);
	if (!fs.existsSync(cssFile)) die(`${path.relative(root, cssFile)} is missing: run npm run webapp:pin ${pin.version}`);
	console.error(`webapp-pin: the plugin ${forPrerelease ? `${manifestVersion}-pre.<n>` : pluginVersion} uses the web app ${pin.version}${isPrerelease(pin.version) ? ' (a prerelease)' : ''}`);
	note(pin.version);
	console.log(JSON.stringify(pin));
	process.exit(0);
}

const version = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (version === undefined) die('give the web app version to pin, e.g. npm run webapp:pin 1.0.0');
rule(version);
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
note(version);
