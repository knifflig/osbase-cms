// Packs the website build (pkg/website/dist) as the release asset website-<version>.zip and writes its
// checksum file website-<version>.zip.sha256 (sha256sum's format), for .github/workflows/release.yml
// and scripts/release-check.sh. The zip is deterministic: entries sorted, one fixed timestamp, so the
// same build gives the same bytes and hash. Left out: Vite's .vite/ manifest and source maps.
// The hash goes into main.js from the committed pkg/website/website.sha256 (esbuild.config.mjs), so
// the release build depends on committed files only.
// Run: node scripts/website-zip.mjs [--dist pkg/website/dist] [--out .] [--version <manifest.json's>]
//        writes the zip and its .sha256 file into --out; prints the hash on stdout
//      node scripts/website-zip.mjs --save    writes only the hash into pkg/website/website.sha256
//                                            (npm run website:hash builds the website first)
//      node scripts/website-zip.mjs --check   fails (exit 1) while pkg/website/website.sha256 is not
//                                            the hash of this build (checks.yml, release-check.sh)
// --save and --check write no zip.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.resolve(opt('dist', path.join(root, 'pkg', 'website', 'dist')));
const out = path.resolve(opt('out', root));
const version = opt('version', JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version);
const committed = path.join(root, 'pkg', 'website', 'website.sha256');
const save = args.includes('--save');
const check = args.includes('--check');

if (!fs.existsSync(path.join(dist, 'index.html'))) {
	console.error(`website-zip: ${dist} has no index.html: build the website first (npm ci && npm run build in pkg/website/)`);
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
const zip = zipSync(files, { level: 9, mtime: MTIME });
const name = `website-${version}.zip`;
const hash = createHash('sha256').update(zip).digest('hex');
if (save) {
	fs.writeFileSync(committed, `${hash}\n`);
	console.error(`website-zip: wrote ${hash} into ${path.relative(root, committed)}: commit it`);
	process.exit(0);
}
if (check) {
	const had = fs.existsSync(committed) ? fs.readFileSync(committed, 'utf8').trim().toLowerCase() : '(no file)';
	if (had !== hash) {
		console.error(`website-zip: ${path.relative(root, committed)} says ${had}, the website build is ${hash}: run npm run website:hash and commit it`);
		process.exit(1);
	}
	console.error(`website-zip: ${path.relative(root, committed)} is the hash of this build`);
	process.exit(0);
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, name), zip);
fs.writeFileSync(path.join(out, `${name}.sha256`), `${hash}  ${name}\n`);
console.error(`website-zip: ${name}: ${Object.keys(files).length} files, ${zip.byteLength} bytes`);
console.log(hash);
