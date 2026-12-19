#!/usr/bin/env node
// Copies the user guide from the example vault into the repository: the notes of
// vault/content/posts/obsidian-supabase-cms to docs/user-guide, its images from
// vault/content/_attachments/obsidian-supabase-cms to docs/user-guide/_attachments.
// The two copies are separate instances: the vault is the one the doc writer edits, this script
// replaces the repository copy with it (files gone from the vault go from docs/user-guide too).
// The obase-cms skill reads docs/user-guide through its references/docs link.
// Run: node scripts/sync-docs.mjs [--check]   --check: exit 1 if the copies differ, change nothing.
// Own code: a recursive copy and compare; nothing more is needed (fs.cpSync, no dependency).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sources = [
	[path.join(root, 'vault/content/posts/obsidian-supabase-cms'), path.join(root, 'docs/user-guide')],
	[path.join(root, 'vault/content/_attachments/obsidian-supabase-cms'), path.join(root, 'docs/user-guide/_attachments')],
];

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
	const isAttachments = to.endsWith('_attachments');
	// the attachments folder is a sub-folder of the guide: leave it out of the note side
	const have = files(to).filter((f) => isAttachments || !f.startsWith('_attachments' + path.sep));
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
}
console.log(check ? (differs === 0 ? 'sync-docs: docs/user-guide matches the vault' : `sync-docs: ${differs} differences`) : `sync-docs: ${differs} files updated`);
process.exit(check && differs > 0 ? 1 : 0);
