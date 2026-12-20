#!/usr/bin/env node
// Copies the docs from the vault into the repository: the vault's pages folder (vault/pages: the
// home page, the sections in pages/<Section>, the footer pages and the images in pages/_attachments)
// to docs/user-guide.
// The two copies are separate instances: the vault is the one the doc writer edits, this script
// replaces the repository copy with it (files gone from the vault go from docs/user-guide too).
// The obase-cms skill reads docs/user-guide through its references/docs link.
// Run: node scripts/sync-docs.mjs [--check]   --check: exit 1 if the copies differ, change nothing.
// Own code: a recursive copy and compare; nothing more is needed (fs.cpSync, no dependency).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sources = [[path.join(root, 'vault/pages'), path.join(root, 'docs/user-guide')]];

/** Removes the folders below `dir` that have no files left (after notes moved away); keeps `dir`. */
function pruneEmpty(dir) {
	if (!fs.existsSync(dir)) return 0;
	let removed = 0;
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		if (!e.isDirectory() || e.name.startsWith('.')) continue;
		const p = path.join(dir, e.name);
		removed += pruneEmpty(p);
		if (fs.readdirSync(p).length === 0) {
			fs.rmdirSync(p);
			removed++;
		}
	}
	return removed;
}

function files(dir, base = dir) {
	if (!fs.existsSync(dir)) return [];
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = path.join(dir, e.name);
		if (e.name.startsWith('.')) return [];
		return e.isDirectory() ? files(p, base) : [path.relative(base, p)];
	});
}

const check = process.argv.includes('--check');
let differs = 0;
for (const [from, to] of sources) {
	if (!fs.existsSync(from)) {
		console.error(`sync-docs: ${path.relative(root, from)} is missing (is ./vault set up?)`);
		process.exit(1);
	}
	const want = new Set(files(from));
	const have = files(to);
	for (const f of have) {
		if (want.has(f)) continue;
		differs++;
		if (check) console.log(`only in docs: ${path.relative(root, path.join(to, f))}`);
		else fs.rmSync(path.join(to, f));
	}
	for (const f of want) {
		const src = path.join(from, f);
		const dst = path.join(to, f);
		if (fs.existsSync(dst) && fs.readFileSync(src).equals(fs.readFileSync(dst))) continue;
		differs++;
		if (check) console.log(`differs: ${path.relative(root, dst)}`);
		else {
			fs.mkdirSync(path.dirname(dst), { recursive: true });
			fs.copyFileSync(src, dst);
		}
	}
	if (!check) pruneEmpty(to);
}
console.log(check ? (differs === 0 ? 'sync-docs: docs/user-guide matches the vault' : `sync-docs: ${differs} differences`) : `sync-docs: ${differs} files updated`);
process.exit(check && differs > 0 ? 1 : 0);
