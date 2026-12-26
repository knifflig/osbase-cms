#!/usr/bin/env node
// node e2e/published-fixture.mjs <out> <site URL> (after npm run build): publishes the Crumb & Co fixture
// (e2e/fixture-cms.mjs) with the built publisher (dist/export/publish.js, through scripts/publish.mjs)
// into <out>, without a live CMS, for the published-site tests that run in CI
// (e2e/published-fixture.spec.ts). The renderer's own reads go to the same fixture.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeWindow, publish } from '../scripts/publish.mjs';
import { FIXTURE_CMS, fixtureFetch, KEY, VAULT_ID } from './fixture-cms.mjs';

/** Publishes the fixture into `out` for `siteUrl`. */
export async function publishFixture(out, siteUrl, log = () => undefined) {
	const dist = fileURLToPath(new URL('../dist', import.meta.url));
	if (!existsSync(`${dist}/export/render.js`)) throw new Error('published fixture: run npm run build first');
	// the renderer reads the CMS with the global fetch
	globalThis.fetch = fixtureFetch;
	return publish({
		out,
		dist,
		env: { PUBLISH_SUPABASE_URL: FIXTURE_CMS, PUBLISH_SUPABASE_KEY: KEY, PUBLISH_CMS_VAULT_ID: VAULT_ID },
		siteUrl,
		fetchFn: fixtureFetch,
		log,
		loadRenderer: () => import(new URL('../dist/export/render.js', import.meta.url).href),
		makeWindow,
	});
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [out, siteUrl] = process.argv.slice(2);
	publishFixture(out, siteUrl, (line) => process.stdout.write(`${line}\n`)).then(
		() => process.exit(0),
		(error) => {
			process.stderr.write(`published fixture: ${error instanceof Error ? error.message : String(error)}\n`);
			process.exit(1);
		},
	);
}
