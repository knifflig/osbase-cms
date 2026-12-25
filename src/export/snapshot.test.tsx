// The renderer (src/export/snapshot.tsx) with the app's real views against the Crumb & Co fixtures: the
// page as the app draws it, its head, and its images as published copies.
import { afterEach, describe, expect, it, vi } from 'vitest';
import crumb from '@/cms/fixtures/crumb.json';
import { cmsFetch, config, json } from '@/test/cms';
import { setCopyResolver } from '@/media/copies';
import { startRenderer } from './snapshot';

const TEMPLATE = '<!doctype html>\n<html lang="en"><head><base href="/s/" /><title>Website</title><!-- cms:site-head --><script>boot</script></head><body><div id="root"><div class="boot-bar"></div><div class="boot-line"></div></div></body></html>';
const PAGE = '/en/journal/sourdough-course/mix-the-dough';
const media = (crumb.resolve as Record<string, { media?: { key: string }[] }>)[PAGE]?.media ?? [];

afterEach(() => {
	vi.unstubAllGlobals();
	setCopyResolver(() => undefined);
});

describe('the renderer of a published site', () => {
	it('renders a page complete, with its head and its images as copies, and nothing to wait for', async () => {
		const { fetch } = cmsFetch([(url) => (url.pathname.endsWith('/cms_media') ? json(media) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		document.head.append(document.createElement('title'));
		const renderer = await startRenderer(window, config, TEMPLATE, location.origin, '/s/');
		// the renderer's document starts with the site's <base> alone in its head
		expect(document.head.innerHTML).toBe('<base href="/s/">');
		expect(document.baseURI).toBe(`${location.origin}/s/`);
		const page = await renderer.render(PAGE);
		if (page.kind !== 'page') throw new Error(`not a page: ${page.kind}`);
		expect(page.html).toContain('data-cms-snapshot=""');
		expect(page.html).toMatch(/<title>Mix the dough – Crumb &amp; Co<\/title>/);
		expect(page.html).toContain('<link rel="canonical"');
		expect(page.html).toContain('data-view="entry"');
		expect(page.html).not.toMatch(/data-skeleton|data-media-pending|data-chunk-pending|<!--\$\?-->|\$RC\(/);
		expect(page.media.map((m) => m.key)).toContain(media[0]?.key);
		expect(page.html).toMatch(/<img [^>]*src="media\/[0-9a-f]{20}\.\w+"/);
		expect(page.html).toContain('id="cms-media"');
	});

	it('never names a copy for an SVG: it stands in with a token the publisher fills with a data: URL', async () => {
		const svg = media.map((row) => ({ ...row, mime: 'image/svg+xml' }));
		const answer = { ...(crumb.resolve as Record<string, object>)[PAGE], media: svg };
		const { fetch } = cmsFetch([(url) => (url.pathname.endsWith('/cms_media') ? json(svg) : url.pathname.endsWith('/rpc/cms_resolve') ? json(answer) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		const renderer = await startRenderer(window, config, TEMPLATE, location.origin, '/s/');
		const page = await renderer.render(PAGE);
		if (page.kind !== 'page') throw new Error(`not a page: ${page.kind}`);
		expect(page.media).toEqual([]);
		expect(page.svgs.map((m) => m.key)).toContain(media[0]?.key);
		expect(page.html).toMatch(/<img [^>]*src="cms-svg:[0-9a-f]{20}"/);
		expect(page.html).not.toMatch(/src="media\//);
		expect(page.html).not.toContain('id="cms-media"');
	});

	it('with images: alt, shows each image as its alt text and names no file (the machine version)', async () => {
		const { fetch } = cmsFetch([(url) => (url.pathname.endsWith('/cms_media') ? json(media) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		const renderer = await startRenderer(window, config, TEMPLATE, location.origin, '/s/', { images: 'alt' });
		const page = await renderer.render(PAGE);
		if (page.kind !== 'page') throw new Error(`not a page: ${page.kind}`);
		expect(page.media).toEqual([]);
		expect(page.svgs).toEqual([]);
		expect(page.html).not.toMatch(/<img\b/);
		expect(page.html).not.toContain('media/');
		expect(page.html).not.toContain('id="cms-media"');
		expect(page.html).not.toContain('og:image');
		expect(page.html).toContain('data-cms-alt=""');
		expect(page.html).toContain('data-view="entry"');
	});

	it('follows the home redirect and leaves out what is not a page', async () => {
		const { fetch } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		const renderer = await startRenderer(window, config, TEMPLATE, location.origin, '/s/');
		expect(await renderer.render('/')).toEqual({ kind: 'redirect', to: '/en' });
		expect(await renderer.render('/en/nope')).toEqual({ kind: 'skip', reason: 'not-found' });
	});
});
