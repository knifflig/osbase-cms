#!/usr/bin/env node
// npm run ui:sync [-- --apply] [-- --overwrite <file>...]
//
// npm run ui:sync [-- --apply] -- @reui/<name>...   (adds those components)
//
// Updates the components in the source: the ReUI components (the @reui registry of components.json: its
// registry:ui and registry:hook items) whose files are all in src/, and the shadcn primitives in
// src/components/ui, with what they need. Named items are added instead. The source holds only the
// components the app uses (Obsidian's community scanner lints the whole repository, vendored code
// included), so add one when the app is about to import it; the gallery (/_ui) shows them, and only
// what the app imports reaches the build (scripts/check-bundle.mjs checks that).
//
// What was checked first: the shadcn CLI (pinned dev dependency, `npx --no-install shadcn`) does the
// resolving, the alias rewriting and the dependency list, so this script only drives it. The CLI cannot
// itself (a) skip a locally changed file without a prompt, (b) leave our design tokens in src/styles.css
// alone (it adds the registry's CSS variables there), or (c) pin dependencies to exact versions. So the CLI
// runs in a scratch copy of this package, and this script compares the result with the real one:
// - new files are copied in; identical files are left alone;
// - a file that differs is shown as a diff and kept, unless named with --overwrite;
// - new npm dependencies are installed with --save-exact, at the version the CLI resolved;
// - CSS the registry wanted is only shown: the tokens live in src/styles.css and are ours.
// Without --apply nothing is written (dry run): the plan and every diff are printed.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const overwrite = new Set(args.filter((_, i) => args[i - 1] === '--overwrite'));
// the folders the CLI writes components, hooks and helpers into (components.json aliases)
const OWNED = ['src/components/ui', 'src/components/reui', 'src/hooks', 'src/lib'];

const log = (line = '') => process.stdout.write(`${line}\n`);

async function registryItems() {
	const config = JSON.parse(readFileSync(join(root, 'components.json'), 'utf8'));
	const url = config.registries['@reui'].replace('{style}', config.style).replace('{name}', 'registry');
	const response = await fetch(url, { redirect: 'follow' });
	if (!response.ok) throw new Error(`The ReUI registry (${url}) answered HTTP ${response.status}`);
	const registry = await response.json();
	return registry.items.filter((i) => i.type === 'registry:ui' || i.type === 'registry:hook');
}

/** The registry items already in the source: the ReUI items whose files are all there, and the shadcn primitives. */
async function presentItems() {
	const reui = (await registryItems()).filter((i) => i.files?.length && i.files.every((f) => existsSync(join(root, 'src', f.target ?? f.path))));
	const primitives = readdirSync(join(root, 'src/components/ui')).filter((f) => f.endsWith('.tsx')).map((f) => f.replace(/\.tsx$/, ''));
	return [...reui.map((i) => `@reui/${i.name}`), ...primitives];
}

function files(dir, base = dir) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? files(path, base) : [relative(base, path)];
	});
}

function diff(a, b) {
	try {
		execFileSync('diff', ['-u', a, b], { encoding: 'utf8' });
		return '';
	} catch (error) {
		// diff exits 1 when the files differ; its output is the diff
		if (error.status === 1) return error.stdout;
		throw error;
	}
}

function deps(pkg) {
	return { ...pkg.dependencies, ...pkg.devDependencies };
}

const items = args.filter((a, i) => a.startsWith('@') && args[i - 1] !== '--overwrite');
const wanted = items.length ? items : await presentItems();
log(`ui:sync: ${wanted.length} registry items${apply ? '' : ' (dry run: nothing is written; --apply writes)'}`);

const scratch = mkdtempSync(join(tmpdir(), 'ui-sync-'));
try {
	for (const name of ['components.json', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'index.html', 'src']) {
		cpSync(join(root, name), join(scratch, name), { recursive: true });
	}
	execFileSync('npx', ['--no-install', 'shadcn', 'add', '--yes', '--overwrite', '--cwd', scratch, ...wanted], {
		cwd: root,
		stdio: ['ignore', 'inherit', 'inherit'],
	});

	let changed = 0;
	for (const dir of OWNED) {
		for (const file of files(join(scratch, dir))) {
			const theirs = join(scratch, dir, file);
			const ours = join(root, dir, file);
			const path = join(dir, file);
			if (!existsSync(ours)) {
				log(`+ ${path}`);
				if (apply) {
					mkdirSync(dirname(ours), { recursive: true });
					cpSync(theirs, ours);
				}
				changed++;
				continue;
			}
			const patch = diff(ours, theirs);
			if (!patch) continue;
			if (overwrite.has(path)) {
				log(`~ ${path} (overwritten, --overwrite)`);
				if (apply) cpSync(theirs, ours);
				changed++;
			} else {
				log(`= ${path} differs locally: kept (the registry's version below; --overwrite ${path} takes it)`);
				log(patch);
			}
		}
	}

	const before = deps(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')));
	const lock = JSON.parse(readFileSync(join(scratch, 'package-lock.json'), 'utf8'));
	const after = deps(JSON.parse(readFileSync(join(scratch, 'package.json'), 'utf8')));
	const added = Object.keys(after)
		.filter((name) => !(name in before))
		.map((name) => `${name}@${lock.packages[`node_modules/${name}`]?.version ?? after[name]}`);
	if (added.length) {
		log(`npm: ${added.join(' ')}`);
		if (apply) execFileSync('npm', ['install', '--save-exact', ...added], { cwd: root, stdio: 'inherit' });
	}

	const css = diff(join(root, 'src/styles.css'), join(scratch, 'src/styles.css'));
	if (css) log(`CSS the registry adds (not applied: the tokens in src/styles.css are ours; port what a component needs by hand):\n${css}`);
	log(`ui:sync: ${changed} file(s) ${apply ? 'written' : 'to write'}, ${added.length} dependencies ${apply ? 'added' : 'to add'}`);
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
if (!apply) writeFileSync(1, '');
