#!/usr/bin/env node
// node scripts/publish.mjs <out> [--site-url URL] [--images copy|alt] (after npm run build), npm run
// publish:site: runs the built publisher, dist/export/publish.js (src/export/publish.ts), on this
// checkout's build in dist/, as `node export/publish.js` runs it in an unpacked release zip. The CMS:
// PUBLISH_SUPABASE_URL, PUBLISH_SUPABASE_KEY, PUBLISH_CMS_VAULT_ID, else dist/config.json. Also exports the
// publisher's functions for the tests that publish a fixture (e2e/published-fixture.mjs).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const built = new URL('../dist/export/publish.js', import.meta.url);
const run = !!process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (!existsSync(fileURLToPath(built))) {
	if (!run) throw new Error('dist/export/publish.js is missing: run npm run build first');
	process.stderr.write('publish: dist/export/publish.js is missing: run npm run build first\n');
	process.exit(2);
}
const publisher = await import(built.href);
export const { publish, apiAtLeast, cmsConfig, parseArgs, makeWindow } = publisher;

if (run) {
	process.exit(await publisher.main(process.argv.slice(2), process.env, fileURLToPath(new URL('../dist', import.meta.url))));
}
