// A CMS that answers from the Crumb & Co fixture (src/cms/fixtures/crumb.json), for the published-site
// tests that run without a live CMS (e2e/published-fixture.spec.ts): the publisher reads it to write the
// published fixture folder (e2e/published-fixture.mjs), and the browser tests answer the app's requests
// from it (Playwright route mocks). `answer(url, init)` gives { status, type, body } or null for an
// address it does not know. Live updates are off (no realtime server); every image is the same small JPEG.
import { readFileSync } from 'node:fs';

export const FIXTURE_CMS = 'https://cms.example';
export const KEY = 'sb_publishable_fixture';
export const VAULT_ID = 'crumb';

const crumb = JSON.parse(readFileSync(new URL('../src/cms/fixtures/crumb.json', import.meta.url), 'utf8'));

/** The published addresses: every page of the fixture that is one. */
export const PAGES = Object.entries(crumb.resolve)
	.filter(([, page]) => page.kind === 'entry' || page.kind === 'listing')
	.map(([path]) => path);

// a 1×1 JPEG
const JPEG = Buffer.from(
	'/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
	'base64',
);

export const shell = () => ({ ...crumb.cms_shell, live: false, api_version: '2.5' });

const json = (body, status = 200) => ({ status, type: 'application/json', body: JSON.stringify(body) });

/** The answer of the fixture CMS for a request, or null. */
export function answer(url, init = {}) {
	const u = new URL(url);
	if (u.origin !== FIXTURE_CMS) return null;
	const body = init.body ? JSON.parse(String(init.body)) : {};
	const path = u.pathname;
	if (path === '/rest/v1/rpc/cms_api_version') return json('2.5');
	if (path === '/rest/v1/rpc/cms_shell') return json(shell());
	if (path === '/rest/v1/rpc/cms_resolve') return json(crumb.resolve[body.p_path ?? ''] ?? { kind: 'not-found' });
	if (path === '/rest/v1/cms_site') return json(crumb.cms_site);
	if (path === '/rest/v1/cms_menus') return json(crumb.cms_menus);
	// the publisher's list of addresses; the views' own reads of cms_paths find nothing
	if (path === '/rest/v1/cms_paths' && u.searchParams.get('select') === 'path,kind,access') return json(PAGES.map((p) => ({ path: p, kind: crumb.resolve[p].kind, access: 'public' })));
	if (/^\/rest\/v1\/cms_(entries|paths|relations|media)$/.test(path)) return json([]);
	if (path === '/rest/v1/rpc/cms_sitemap') return { status: 200, type: 'application/xml', body: `<?xml version="1.0"?><urlset>${PAGES.map((p) => `<url><loc>https://crumb.example${p}</loc></url>`).join('')}</urlset>` };
	if (path === '/rest/v1/rpc/cms_feed') return { status: 200, type: 'application/xml', body: '<?xml version="1.0"?><rss version="2.0"><channel></channel></rss>' };
	if ((init.method ?? 'GET') === 'POST' && path.startsWith('/storage/v1/object/sign/')) {
		const bucket = decodeURIComponent(path.slice('/storage/v1/object/sign/'.length));
		return json((body.paths ?? []).map((p) => ({ path: p, signedURL: `/object/sign/${bucket}/${p}?token=fixture` })));
	}
	if (path.startsWith('/storage/v1/object/')) return { status: 200, type: 'image/jpeg', body: JPEG };
	return json({ message: 'not found' }, 404);
}

/** `answer` as a fetch (for the publisher in Node). */
export async function fixtureFetch(input, init) {
	const a = answer(String(input), init);
	if (!a) throw new TypeError(`fixture CMS: no network for ${String(input)}`);
	return new Response(a.body, { status: a.status, headers: { 'Content-Type': a.type } });
}
