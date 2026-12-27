#!/usr/bin/env node
// npm run test:e2e, after the build: copies of the build for the tests, in dist-e2e/ (dist/ stays as the
// build left it, so a later deploy never carries the test config).
// - dist-e2e/root/: the build with the config the app reads: from E2E_SUPABASE_URL, E2E_SUPABASE_KEY and
//   E2E_CMS_VAULT_ID (else this repository's DOCS_SUPABASE_URL and DOCS_SUPABASE_PUBLISHABLE_KEY, and the
//   vault id crumb); without them, the config.json the build copied from public/ (gitignored). The key is the
//   publishable key, never printed.
// - dist-e2e/sub/: the same with <base href="/sub/path/">, which `vite preview --base /sub/path/` serves,
//   so the same tests run the site under a sub path.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Writes dist-e2e/root and dist-e2e/sub from dist/ under `root`; returns the vault id, or null without a config. */
export function prepare(root, env) {
	const dist = join(root, 'dist');
	const out = join(root, 'dist-e2e');
	const supabaseUrl = env.E2E_SUPABASE_URL ?? env.DOCS_SUPABASE_URL;
	const key = env.E2E_SUPABASE_KEY ?? env.DOCS_SUPABASE_PUBLISHABLE_KEY;
	rmSync(out, { recursive: true, force: true });
	const rootCopy = join(out, 'root');
	cpSync(dist, rootCopy, { recursive: true });
	if (supabaseUrl && key) {
		writeFileSync(join(rootCopy, 'config.json'), JSON.stringify({ supabaseUrl: supabaseUrl.replace(/\/+$/, ''), key, vaultId: env.E2E_CMS_VAULT_ID ?? 'crumb' }));
	} else if (!existsSync(join(rootCopy, 'config.json'))) {
		return null;
	}
	const sub = join(out, 'sub');
	cpSync(rootCopy, sub, { recursive: true });
	for (const file of ['index.html', '404.html']) {
		const path = join(sub, file);
		if (existsSync(path)) writeFileSync(path, readFileSync(path, 'utf8').replace('<base href="/" />', '<base href="/sub/path/" />'));
	}
	return JSON.parse(readFileSync(join(rootCopy, 'config.json'), 'utf8')).vaultId;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const vaultId = prepare(fileURLToPath(new URL('..', import.meta.url)), process.env);
	if (!vaultId) {
		process.stderr.write('e2e: no CMS to test against: set E2E_SUPABASE_URL, E2E_SUPABASE_KEY and E2E_CMS_VAULT_ID, or put a config.json in public/\n');
		process.exit(1);
	}
	process.stdout.write(`e2e: testing against the CMS site of the vault id ${vaultId}\n`);
}
