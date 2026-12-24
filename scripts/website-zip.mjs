// Packs the web app's build as the release asset website-<version>.zip and writes its checksum file
// website-<version>.zip.sha256 (sha256sum's format), for .github/workflows/prerelease.yml. Copied from
// osBase CMS's plugin repository (knifflig/osbase-cms, branch main, scripts/website-zip.mjs at b812e63),
// with the same packing: the plugin checks the zip it downloads against the hash it pins, so both must
// make the same bytes from the same build.
// The zip holds dist/ (Vite's .vite/ manifest and source maps left out) and, under status/, the plugin's
// status-page stylesheet dist-status/status.css as status/status.css (the plugin's pin script takes it
// from there). It is deterministic: entries sorted, one fixed timestamp, level 9, so the same build gives
// the same bytes and hash.
// Run: node scripts/website-zip.mjs [--dist dist] [--status dist-status/status.css] [--out .]
//                                   [--version <package.json's>]
//        writes the zip and its .sha256 file into --out; prints the hash on stdout
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(opt('dist', path.join(root, 'dist')));
const status = path.resolve(opt('status', path.join(root, 'dist-status', 'status.css')));
const out = path.resolve(opt('out', root));
const version = opt('version', JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version);

if (!fs.existsSync(path.join(dist, 'index.html'))) {
	console.error(`website-zip: ${dist} has no index.html: build the web app first (npm ci && npm run build)`);
	process.exit(1);
}
if (!fs.existsSync(status)) {
	console.error(`website-zip: ${status} is missing: build the web app first (npm run build)`);
	process.exit(1);
}

// 1980-01-01 is the earliest time a zip can store; local time, as zip stores it
const MTIME = new Date(1980, 0, 1, 0, 0, 0);
const files = {};
const walk = (dir) => {
	for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
		const full = path.join(dir, e.name);
		const rel = path.relative(dist, full).split(path.sep).join('/');
		if (e.isDirectory()) {
			if (rel !== '.vite') walk(full);
		} else if (e.isFile() && !rel.endsWith('.map')) {
			files[rel] = [new Uint8Array(fs.readFileSync(full)), { mtime: MTIME }];
		}
	}
};
walk(dist);
if (files['status/status.css']) {
	console.error('website-zip: dist/ has a status/status.css of its own: the zip keeps that name for dist-status/status.css');
	process.exit(1);
}
files['status/status.css'] = [new Uint8Array(fs.readFileSync(status)), { mtime: MTIME }];
const sorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]));
const zip = zipSync(sorted, { level: 9, mtime: MTIME });
const name = `website-${version}.zip`;
const hash = createHash('sha256').update(zip).digest('hex');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, name), zip);
fs.writeFileSync(path.join(out, `${name}.sha256`), `${hash}  ${name}\n`);
console.error(`website-zip: ${name}: ${Object.keys(files).length} files, ${zip.byteLength} bytes`);
console.log(hash);
