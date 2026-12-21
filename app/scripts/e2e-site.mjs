// The site the e2e tests open: a copy of the build (dist) in e2e/.site (gitignored) with its own
// config.json, so the build itself stays as it was built. The config comes from the environment and is
// never printed: E2E_SUPABASE_URL, E2E_SUPABASE_KEY (the publishable key), E2E_CMS_SITE.
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';

const supabaseUrl = process.env.E2E_SUPABASE_URL;
const key = process.env.E2E_SUPABASE_KEY;
const site = process.env.E2E_CMS_SITE;
if (!supabaseUrl || !key || !site) {
	process.stderr.write('e2e: set E2E_SUPABASE_URL, E2E_SUPABASE_KEY and E2E_CMS_SITE (the dev stack and its CMS site)' + '\n');
	process.exit(1);
}
const dist = new URL('../dist/', import.meta.url);
const out = new URL('../e2e/.site/', import.meta.url);
if (!existsSync(new URL('index.html', dist))) {
	process.stderr.write('e2e: build the site first (npm run build)' + '\n');
	process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
writeFileSync(new URL('config.json', out), JSON.stringify({ supabaseUrl, key, site }));
