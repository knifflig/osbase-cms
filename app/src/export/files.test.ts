// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { basePath, copyName, feedFile, fileClaims, fileOf, svgToken, folderIndexOf, lazyImages, notFoundPage, redirectPage, robotsTxt, scriptJson, siteUrlOf, snapshotPage, WAIT, withBase } from './files';

const TEMPLATE = `<!doctype html>
<html lang="en">
	<head>
		<base href="/" />
		<title>Website</title>
		<!-- cms:site-head: here -->
		<script>window.__cms={}</script>
		<style>body{}</style>
	</head>
	<body>
		<div id="root"><div class="boot-bar"></div><div class="boot-line"></div></div>
	</body>
</html>`;

describe('the files of a published site', () => {
	it('puts each address in the file a static host serves for it', () => {
		expect(fileOf('/')).toBe('index.html');
		expect(fileOf('/en')).toBe('en.html');
		expect(fileOf('/en/docs/reference/')).toBe('en/docs/reference.html');
		expect(folderIndexOf('/en/docs')).toBe('en/docs/index.html');
		expect(folderIndexOf('/')).toBeNull();
		expect(() => fileOf('/en/../../etc')).toThrow('Not a publishable address');
	});

	it('refuses an address whose file the site needs for something else', () => {
		expect(() => fileOf('/404')).toThrow("/404 would be the site's not-found page (404.html)");
		expect(() => fileOf('/index')).toThrow('/index would be index.html, the file of /');
		expect(() => fileOf('/en/docs/index')).toThrow('/en/docs/index would be en/docs/index.html, the file of /en/docs');
		expect(fileOf('/en/404')).toBe('en/404.html');
		expect(fileOf('/en/indexes')).toBe('en/indexes.html');
	});

	it('refuses two addresses for one file, naming both', () => {
		const claim = fileClaims();
		expect(claim('en.html', '/en')).toBe('en.html');
		expect(claim('en.html', '/en')).toBe('en.html');
		expect(() => claim('en.html', '/en/')).toThrow('/en/ and /en would both be published as en.html');
	});

	it('stands in for an SVG with a token, never a file name', () => {
		expect(svgToken('u/s/logo.svg', '"1"')).toMatch(/^cms-svg:[0-9a-f]{20}$/);
		expect(svgToken('u/s/logo.svg', '"2"')).not.toBe(svgToken('u/s/logo.svg', '"1"'));
	});

	it('takes the base path and the site address from the CMS, and says what to do without one', () => {
		expect(basePath('https://knifflig.github.io/osbase-cms')).toBe('/osbase-cms/');
		expect(basePath('https://example.com/')).toBe('/');
		expect(siteUrlOf(' https://knifflig.github.io/osbase-cms/ ')).toBe('https://knifflig.github.io/osbase-cms');
		expect(() => siteUrlOf(null)).toThrow(/no address in the CMS/);
		expect(() => siteUrlOf('crumb.example')).toThrow(/no address in the CMS/);
		expect(withBase(TEMPLATE, '/osbase-cms/')).toContain('<base href="/osbase-cms/" />');
		expect(() => withBase('<html></html>', '/x/')).toThrow();
	});

	it('names a copy by its file and version, so a changed file gets a new name', () => {
		const a = copyName('u/site/cGFnZXM.jpg', '"v1"');
		expect(a).toMatch(/^media\/[0-9a-f]{20}\.jpg$/);
		expect(copyName('u/site/cGFnZXM.jpg', '"v2"')).not.toBe(a);
		expect(copyName('u/site/x', null)).toMatch(/\.bin$/);
	});

	it('writes a snapshot page that hides itself before the first paint, with its head, theme and copies', () => {
		const html = snapshotPage(withBase(TEMPLATE, '/s/'), {
			lang: 'de',
			dir: 'ltr',
			head: '<title>Brot – Crumb</title><link rel="canonical" href="https://x/de/brot">',
			theme: ':root{--ink:red}</style><script>',
			body: '<main><h1>Brot</h1><img src="media/a.jpg" loading="eager" fetchPriority="high"></main>',
			copies: { 'k</script>': ['v', 'media/a.jpg'] },
		});
		expect(html).toContain('<html lang="de" dir="ltr" data-cms-snapshot="">');
		expect(html).not.toContain('<title>Website</title>');
		expect(html).toContain('<title>Brot – Crumb</title>');
		// the waiting state right after the boot script, before anything is drawn
		expect(html.indexOf(WAIT)).toBe(html.indexOf('window.__cms={}</script>') + 'window.__cms={}</script>'.length);
		expect(html).toContain('[data-cms-wait] #root{display:none}');
		// the app's hidden render (src/main.tsx): laid out like the page, invisible until it takes #root's place
		expect(html).toContain('#cms-app{position:absolute;top:0;left:0;width:100%;visibility:hidden}');
		expect(html).toContain('<div id="root"><main><h1>Brot</h1><img src="media/a.jpg" loading="lazy"></main></div>');
		expect(html).not.toContain('boot-bar"></div>');
		// nothing in the theme or the list can end its element
		expect(html).toContain(':root{--ink:red}<\\/style><script></style></head>');
		expect(html).toContain(`<script type="application/json" id="cms-media">${scriptJson({ 'k</script>': ['v', 'media/a.jpg'] })}</script>`);
		expect(html).not.toContain('k</script>');
	});

	it('loads every image of a snapshot lazily', () => {
		expect(lazyImages('<img src="a"><img loading="eager" fetchPriority="high" src="b">')).toBe('<img loading="lazy" src="a"><img loading="lazy" src="b">');
	});

	it('writes the not-found page, a redirect, robots.txt and the feed names', () => {
		expect(notFoundPage(TEMPLATE)).toContain('<meta name="robots" content="noindex" />');
		expect(notFoundPage(TEMPLATE)).not.toContain('data-cms-snapshot');
		const redirect = redirectPage(TEMPLATE, '/s/en');
		expect(redirect).toContain('<noscript><meta http-equiv="refresh" content="0; url=/s/en" /></noscript>');
		expect(robotsTxt('https://x.example/s')).toBe('User-agent: *\nAllow: /\n\nSitemap: https://x.example/s/sitemap.xml\n');
		expect(feedFile('pt-BR')).toBe('feed-pt-br.xml');
	});
});
