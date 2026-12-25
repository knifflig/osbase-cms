// The files of a published site (pure: text in, text out; src/export/render.tsx renders the pages,
// src/export/publish.ts writes them). A published site is the app's build plus, for every public page, an
// HTML file that holds a snapshot of the page for readers without JavaScript (search engines, link
// previews), on a static host that serves `x.html` for `/x` (GitHub Pages). A browser with JavaScript
// never shows the snapshot: waitScript hides it before the first paint and the app shows the current
// page in its place (src/app/reveal.ts).
// Own code: nothing upstream knows the CMS's addresses or the app's waiting state; the sitemap and the
// feeds are the CMS's own (cms_sitemap, cms_feed), written out as files.
import { createHash } from 'node:crypto';

/** The base path of a site URL, with a slash at both ends: `https://x.github.io/osbase-cms` → `/osbase-cms/`. */
export function basePath(siteUrl: string): string {
	const path = new URL(siteUrl).pathname.replace(/\/+$/, '');
	return `${path}/`;
}

/** The site URL without its trailing slash; an error that says what to do when there is none. */
export function siteUrlOf(url: string | null | undefined): string {
	const text = (url ?? '').trim();
	if (!/^https?:\/\/[^/]/.test(text)) {
		throw new Error("The site has no address in the CMS: set the website's address (Settings → osBase CMS → Website) and publish again");
	}
	new URL(text);
	return text.replace(/\/+$/, '');
}

/**
 * The file of a CMS address: `/` → `index.html`, `/en/docs` → `en/docs.html` (the host serves it for
 * `/en/docs` with status 200). Segments are written as they are (the CMS's slugs are file-safe); an address
 * that could leave the folder is refused, and so is one whose file the site needs for something else:
 * `/404` (the not-found page), `/index` and any `…/index` (the file of `/` or of a folder's address).
 */
export function fileOf(path: string): string {
	const clean = path.replace(/^\/+|\/+$/g, '');
	if (!clean) return 'index.html';
	const segments = clean.split('/');
	if (segments.some((s) => !s || s === '.' || s === '..' || /[\\\0]/.test(s))) throw new Error(`Not a publishable address: ${path}`);
	if (clean === '404') throw new Error(`Not a publishable address: ${path} would be the site's not-found page (404.html): give the note another slug`);
	if (segments.at(-1) === 'index') {
		const of = `/${segments.slice(0, -1).join('/')}`;
		throw new Error(`Not a publishable address: ${path} would be ${clean}.html, the file of ${of}: give the note another slug`);
	}
	return `${clean}.html`;
}

/**
 * Keeps which address each file of a published site is for: `claim(file, path)` refuses a file that an
 * earlier address has already (`/en` and `/en/`, a page and its folder index), naming both.
 */
export function fileClaims(): (file: string, path: string) => string {
	const owners = new Map<string, string>();
	return (file, path) => {
		const owner = owners.get(file);
		if (owner !== undefined && owner !== path) throw new Error(`${path} and ${owner} would both be published as ${file}: give one of the notes another slug`);
		owners.set(file, path);
		return file;
	};
}

/**
 * The second file of an address that also has pages below it: `/en/docs` → `en/docs/index.html`, for a
 * host that answers `/en/docs` with a redirect to `/en/docs/` once the folder exists. null for `/`.
 */
export function folderIndexOf(path: string): string | null {
	const file = fileOf(path);
	return file === 'index.html' ? null : file.replace(/\.html$/, '/index.html');
}

/** The name of a published copy of a CMS file: by its key and version, so a changed file gets a new name. */
export function copyName(key: string, version: string | null | undefined): string {
	const ext = /\.([a-z0-9]{1,8})$/i.exec(key)?.[1]?.toLowerCase() ?? 'bin';
	return `media/${createHash('sha256').update(`${key}\n${version ?? ''}`).digest('hex').slice(0, 20)}.${ext}`;
}

/**
 * The stand-in for an SVG file in a snapshot (`cms-svg:<hash>`), which the publisher replaces with the
 * file as a data: URL. SVGs are never copied next to the pages: a file on the site's own origin runs its
 * scripts there when opened, a data: URL never does (as in the app, src/media/sign.ts).
 */
export const svgToken = (key: string, version: string | null | undefined): string => `cms-svg:${createHash('sha256').update(`${key}\n${version ?? ''}`).digest('hex').slice(0, 20)}`;

const escapeAttr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** JSON inside <script>: `<` escaped, so no `</script>` can end it. */
export const scriptJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** `<base href="/">` of the build → the site's base path. */
export function withBase(html: string, base: string): string {
	if (!html.includes('<base href="/" />')) throw new Error('index.html has no <base href="/" />');
	return html.replace('<base href="/" />', `<base href="${escapeAttr(base)}" />`);
}

/**
 * The CSS and the inline script of a published page, after the boot script (which has started the CMS
 * requests, window.__cms). Before the first paint it marks the page as waiting, which takes the snapshot
 * (#root) out of the page (display: none: nothing of it is laid out, and its lazy images do not load and
 * take no bandwidth from the app's own files); the page's background already has the theme's colours.
 * The app lays out its own render in a hidden container (src/main.tsx, #cms-app: laid out like the page,
 * so measuring works, but invisible, by this CSS) and shows it in the snapshot's
 * place once it has settled (src/app/reveal.ts). The script's one deadline is the app's: 3 s after the
 * page load began (WAIT_MS) the snapshot shows, once and with a warning, unless the app's render has
 * taken its place, whatever held it back (no answer from the CMS, a script that did not load or failed,
 * a page still loading). The app shows it sooner itself when it cannot start (window.__cmsShowSnapshot).
 * Readers without JavaScript never run it and see the snapshot.
 */
export const WAIT = [
	'<style>[data-cms-wait] #root{display:none}#cms-app{position:absolute;top:0;left:0;width:100%;visibility:hidden}</style>',
	'<script>!function(w,h){h.setAttribute("data-cms-wait","");var s=w.__cmsShowSnapshot=function(m){h.hasAttribute("data-cms-wait")&&(h.removeAttribute("data-cms-wait"),console.warn("osBase CMS: "+m+": showing the page as published"))};setTimeout(function(){s("the page did not settle within 3 s")},Math.max(0,3e3-w.performance.now()))}(window,document.documentElement)</script>',
].join('');

export type Snapshot = {
	/** the page's language and text direction */
	lang: string;
	dir: 'ltr' | 'rtl';
	/** the head tags of the page (title, description, canonical, hreflang, Open Graph, JSON-LD), as HTML */
	head: string;
	/** the theme (cms_shell's theme_css, without vault fonts) */
	theme: string;
	/** the page as the app draws it (the inside of #root) */
	body: string;
	/** the copies of CMS files the page uses (src/media/copies.ts) */
	copies: Record<string, [string, string]>;
};

/** The HTML of a published page: the build's index.html (with its base) holding the page's snapshot. */
export function snapshotPage(template: string, page: Snapshot): string {
	const boot = template.indexOf('</script>');
	if (!template.includes('<!-- cms:site-head') || boot < 0) throw new Error('index.html has no site-head mark or boot script');
	const at = boot + '</script>'.length;
	let html = `${template.slice(0, at)}${WAIT}${template.slice(at)}`;
	html = html.replace('<html lang="en">', `<html lang="${escapeAttr(page.lang)}" dir="${page.dir}" data-cms-snapshot="">`);
	html = html.replace('<title>Website</title>', '');
	html = html.replace(/(<!-- cms:site-head[^>]*-->)/, `$1\n\t\t${page.head}`);
	// the theme last in the head, where the boot script and the app put it (src/boot/start.ts injectTheme)
	const copies = Object.keys(page.copies).length ? `<script type="application/json" id="cms-media">${scriptJson(page.copies)}</script>` : '';
	html = html.replace('</head>', `${copies}<style id="cms-theme">${page.theme.replace(/<\/style/gi, '<\\/style')}</style></head>`);
	const root = /<div id="root">[\s\S]*?<\/div><\/div>/;
	if (!root.test(html)) throw new Error('index.html has no #root');
	return html.replace(root, () => `<div id="root">${lazyImages(page.body)}</div>`);
}

/**
 * Every image of a snapshot loads lazily: a reader with JavaScript never sees the snapshot, so its images
 * must not load ahead of the app (the app's render shows the same copies, and loads them itself).
 */
export const lazyImages = (body: string): string => body.replace(/<img\b[^>]*>/g, (tag) => {
		const lazy = tag.replace(/\sfetch[Pp]riority="high"/, '').replace(/\sloading="[^"]*"/, ' loading="lazy"');
		return lazy.includes(' loading="lazy"') ? lazy : lazy.replace(/^<img\b/, '<img loading="lazy"');
	});

/**
 * The page a host answers for every address it has no file for (404.html): the app as built, which shows
 * the page if the CMS has it by now (a page made after the publish) and says it is not found otherwise.
 * noindex: the host answers with status 404, and the address is no page of the published site.
 */
export function notFoundPage(template: string): string {
	return template.replace('<title>Website</title>', '<title>Website</title><meta name="robots" content="noindex" />');
}

/** A page for an address that leads elsewhere (`/` to the main language's home): the app follows it; without JavaScript, a refresh. */
export function redirectPage(template: string, to: string): string {
	const tag = `<noscript><meta http-equiv="refresh" content="0; url=${escapeAttr(to)}" /></noscript><meta name="robots" content="noindex" />`;
	return template.replace('<title>Website</title>', `<title>Website</title>${tag}`);
}

/** robots.txt: everything may be crawled; the sitemap on the site's own host. */
export function robotsTxt(siteUrl: string): string {
	return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

/** The feed of a language: `feed-en.xml`. */
export const feedFile = (lang: string) => `feed-${lang.toLowerCase().replace(/[^a-z0-9-]/g, '')}.xml`;

/** The files that are always there: .nojekyll (the host serves the folder as it is, `_`-files too). */
export const STATIC_FILES: Record<string, string> = { '.nojekyll': '' };
