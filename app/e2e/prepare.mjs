#!/usr/bin/env node
// npm run test:e2e, after the build: the config the app reads and the copy of the build under a sub path.
// - dist/config.json: from E2E_SUPABASE_URL, E2E_SUPABASE_KEY and E2E_CMS_SITE (else this repository's
//   DOCS_SUPABASE_URL and DOCS_SUPABASE_PUBLISHABLE_KEY, and the site crumb); without them, the
//   config.json the build copied from public/ (gitignored). The key is the publishable key, never printed.
// - dist-sub/: the build with <base href="/sub/path/">, which `vite preview --base /sub/path/` serves, so
//   the same tests run the site under a sub path.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const env = process.env;
const supabaseUrl = env.E2E_SUPABASE_URL ?? env.DOCS_SUPABASE_URL;
const key = env.E2E_SUPABASE_KEY ?? env.DOCS_SUPABASE_PUBLISHABLE_KEY;
if (supabaseUrl && key) {
	writeFileSync(join(dist, 'config.json'), JSON.stringify({ supabaseUrl: supabaseUrl.replace(/\/+$/, ''), key, site: env.E2E_CMS_SITE ?? 'crumb' }));
} else if (!existsSync(join(dist, 'config.json'))) {
	process.stderr.write('e2e: no CMS to test against: set E2E_SUPABASE_URL, E2E_SUPABASE_KEY and E2E_CMS_SITE, or put a config.json in public/\n');
	process.exit(1);
}
const site = JSON.parse(readFileSync(join(dist, 'config.json'), 'utf8')).site;
process.stdout.write(`e2e: testing against the CMS site ${site}\n`);

const sub = join(root, 'dist-sub');
rmSync(sub, { recursive: true, force: true });
cpSync(dist, sub, { recursive: true });
for (const file of ['index.html', '404.html']) {
	const path = join(sub, file);
	writeFileSync(path, readFileSync(path, 'utf8').replace('<base href="/" />', '<base href="/sub/path/" />'));
}
