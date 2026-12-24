import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/app';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import type { EntryRow } from '@/cms/schemas';
import { loadMessages } from '@/i18n/messages';
import { startPrefetch } from '@/router/prefetch';
import { createRouter } from '@/router/router';
import { cmsFetch, config, crumb, crumbShell, json, ok } from '@/test/cms';
import { resetQueries } from './data';
import { adoptedCss } from '@/components/site/theme-fonts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Resolved = { entry: EntryRow; media: { key: string }[] };
const answers = crumb.resolve as Record<string, unknown>;
const dough = answers['/en/journal/sourdough-course/mix-the-dough'] as Resolved;
const row = (r: Partial<EntryRow>) => ({ ...dough.entry, body: undefined, ...r });
// the sourdough course's pages and two other posts of the journal
const listRows = [
	row({ path: '/en/journal/sourdough-course', title: 'Sourdough course', post: '/en/journal/sourdough-course', parent: null, position: 0, depth: 0, date: '2026-12-01T08:00:00Z' }),
	row({}),
	row({ path: '/en/journal/our-new-oven', title: 'Our new oven', post: '/en/journal/our-new-oven', parent: null, depth: 0, cover: null, relations: null, date: '2026-11-14T07:30:00Z' }),
];

let root: Root | undefined;
let stops: (() => void)[] = [];
afterEach(() => {
	act(() => root?.unmount());
	for (const stop of stops) stop();
	stops = [];
	vi.unstubAllGlobals();
	resetQueries();
	document.body.innerHTML = '';
});

async function mount(path: string, shell = crumbShell(), { hash = false, extra = {} as Record<string, unknown>, routes = [] as Parameters<typeof cmsFetch>[0], pluginVersion = undefined as string | undefined } = {}) {
	const { fetch, calls } = cmsFetch([
		...(routes ?? []),
		(url) => {
			if (!url.pathname.endsWith('/cms_entries')) return undefined;
			const post = url.searchParams.get('post')?.replace(/^eq\./, '');
			const depth = url.searchParams.get('depth');
			return json(listRows.filter((r) => (!post || r.post === post) && (!depth || r.depth === 0)));
		},
		(url) => (url.pathname.endsWith('/cms_media') ? json(dough.media) : undefined),
		(url, init) => {
			if (!url.pathname.includes('/storage/v1/object/sign/')) return undefined;
			const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
			return json(paths.map((p) => ({ path: p, signedURL: `/object/sign/vault-attachments/${p}?token=t` })));
		},
	]);
	vi.stubGlobal('fetch', fetch);
	window.history.replaceState(null, '', hash ? `/#${path}` : path);
	const all = { ...answers, ...extra };
	const pages = createPages(config, { request: async (p: string) => ok(all[p] ?? { kind: 'not-found' }) });
	const cms = initCms({ ...config, ...(hash ? { router: 'hash' as const } : {}), ...(pluginVersion ? { pluginVersion } : {}) }, shell, pages);
	const router = createRouter(window, hash ? 'hash' : undefined);
	stops.push(router.start());
	const prefetcher = startPrefetch(window, router, { prefetch: (p) => pages.prefetch(p), viewport: false });
	stops.push(prefetcher.stop);
	await Promise.all([loadMessages('en'), loadMessages('de')]);
	const element = document.createElement('div');
	document.body.append(element);
	root = createRoot(element);
	await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} />));
	return { element, calls, router };
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

describe('the views', () => {
	it('shows a page of a multipage post: title, body, contents, dates, the cover signed', async () => {
		const { element, calls } = await mount('/en/journal/sourdough-course/mix-the-dough');
		await vi.waitFor(() => expect(element.querySelector('[data-view="entry"] .prose h2')).not.toBeNull(), { timeout: 5000 });
		expect(text(element.querySelector('h1'))).toBe('Mix the dough');
		expect([...element.querySelectorAll('.prose h2')].map((h) => h.id)).toContain('weigh');
		// the book's contents with this page marked
		await vi.waitFor(() => expect(element.querySelector('nav a[aria-current="page"]')).not.toBeNull());
		// published on the 12th, updated on the 20th: a later day, so Updated shows
		expect(text(element.querySelector('article header'))).toContain('Updated');
		await vi.waitFor(() => expect(element.querySelector('img[fetchpriority="high"]')).not.toBeNull());
		// the cover sits in the slot beside the title, as on a single post, not as a wide image
		expect(element.querySelectorAll('img[fetchpriority="high"]')).toHaveLength(1);
		const cover = element.querySelector('article header [data-cover-block="cover"] .cover-slot img');
		expect(cover?.getAttribute('src')).toContain('/storage/v1/object/sign/vault-attachments/');
		expect(cover?.getAttribute('width')).toBeTruthy();
		expect(calls.filter((c) => c.url.includes('/object/sign/'))).toHaveLength(1);
	});

	it('shows a listing as cards, newest first', async () => {
		const { element } = await mount('/en/journal');
		await vi.waitFor(() => expect(element.querySelectorAll('[data-view="listing"] article h2 a')).toHaveLength(2), { timeout: 5000 });
		expect([...element.querySelectorAll('[data-view="listing"] article h2 a')].map((a) => text(a))).toEqual(['Sourdough course', 'Our new oven']);
		expect(element.querySelector('[data-view="listing"] article h2 a')?.getAttribute('href')).toBe('/en/journal/sourdough-course');
	});

	it('shows a logo given as a cms_media key, signed', async () => {
		const shell = crumbShell();
		const key = dough.media[0]?.key ?? '';
		shell.sites = shell.sites.map((s) => ({ ...s, logo: key, logo_wordmark: true, logo_alt: 'Crumb & Co' }));
		const { element } = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(element.querySelector('header img[alt="Crumb & Co"]')?.getAttribute('src')).toContain('/object/sign/'), { timeout: 5000 });
	});

	it('in hash mode, heading links, on this page and footnotes are anchors of the page that keep the route', async () => {
		const path = '/en/journal/sourdough-course/mix-the-dough';
		const body = 'Intro, see [[#Shape the loaf]].[^1]\n\n## Weigh\n\nText.\n\n## Shape the loaf\n\nText.\n\n[^1]: A note.';
		const answer = { ...dough, entry: { ...dough.entry, body } };
		const { element, router } = await mount(path, crumbShell(), { hash: true, extra: { [path]: answer } });
		await vi.waitFor(() => expect(element.querySelector('[data-view="entry"] .prose h2')).not.toBeNull(), { timeout: 5000 });
		const anchors = [...element.querySelectorAll<HTMLAnchorElement>('[data-view="entry"] a[href^="#"]')];
		const hrefs = anchors.map((a) => a.getAttribute('href') ?? '');
		// the wikilink, the on-this-page entries, the footnote reference and its back link
		expect(hrefs).toEqual(expect.arrayContaining(['#shape-the-loaf', '#weigh']));
		expect(hrefs.filter((h) => /fn/.test(h)).length).toBeGreaterThanOrEqual(2);
		// plain anchors, never routes, and each one's target is on the page
		for (const href of hrefs) {
			expect(href.startsWith('#/')).toBe(false);
			expect(document.getElementById(decodeURIComponent(href.slice(1)))).not.toBeNull();
		}
		// the router takes the click (the browser would resolve it against <base href>) and keeps the
		// route in front of the anchor
		const link = anchors.find((a) => a.getAttribute('href') === '#shape-the-loaf');
		const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
		await act(async () => {
			link?.dispatchEvent(click);
		});
		expect(click.defaultPrevented).toBe(true);
		await vi.waitFor(() => expect(router.location().anchor).toBe('shape-the-loaf'));
		expect(router.location().path).toBe(path);
		expect(window.location.hash).toBe(`#${path}#shape-the-loaf`);
		expect(text(element.querySelector('h1'))).toBe('Mix the dough');
	});

	it('shows a page without its title block when the site turns titles off; the note\'s own # is the title', async () => {
		const page = { ...dough, entry: { ...dough.entry, area: 'page', base: 'pages', path: '/en/about', title: 'About us', description: 'Who we are', post: null, prev: null, next: null, cover: null, banner: null, body: '# We bake bread\n\nEvery day.' } };
		const shell = crumbShell();
		shell.sites = shell.sites.map((s) => ({ ...s, show_titles: false }));
		const { element } = await mount('/en/about', shell, { extra: { '/en/about': page } });
		await vi.waitFor(() => expect(element.querySelector('[data-view="entry"] .prose h1')).not.toBeNull(), { timeout: 5000 });
		expect(element.querySelectorAll('main h1')).toHaveLength(1);
		expect(text(element.querySelector('main h1'))).toBe('We bake bread');
		expect(element.querySelector('article')?.getAttribute('data-titled')).toBe('false');
		expect(text(element.querySelector('main'))).not.toContain('Who we are');
		// the document's title still comes from the entry
		await vi.waitFor(() => expect(document.title).toContain('About us'));
	});

	it("gives a page without its title block and without a `# …` of its own an h1 for screen readers: the entry's title", async () => {
		const page = { ...dough, entry: { ...dough.entry, area: 'page', base: 'pages', path: '/en/about', title: 'About us', post: null, prev: null, next: null, cover: null, banner: null, body: 'We bake bread.\n\n## Our story\n\nEvery day.' } };
		const shell = crumbShell();
		shell.sites = shell.sites.map((s) => ({ ...s, show_titles: false }));
		const { element } = await mount('/en/about', shell, { extra: { '/en/about': page } });
		await vi.waitFor(() => expect(element.querySelector('[data-view="entry"] .prose h2')).not.toBeNull(), { timeout: 5000 });
		const h1s = element.querySelectorAll('main h1');
		expect(h1s).toHaveLength(1);
		expect(text(h1s[0])).toBe('About us');
		expect(h1s[0]?.classList.contains('sr-only')).toBe(true);
	});

	it('shows the title block when show_titles is true or absent (a CMS before API 2.4)', async () => {
		const page = { ...dough, entry: { ...dough.entry, area: 'page', base: 'pages', path: '/en/about', title: 'About us', post: null, prev: null, next: null, cover: null, banner: null, body: 'Every day.' } };
		const { element } = await mount('/en/about', crumbShell(), { extra: { '/en/about': page } });
		await vi.waitFor(() => expect(text(element.querySelector('main h1'))).toBe('About us'), { timeout: 5000 });
	});

	it('renders an HTML hero: two columns, styled text and links, and a vault image beside it', async () => {
		const path = '/en/journal/sourdough-course/mix-the-dough';
		const key = dough.media[0]?.key ?? '';
		const name = (dough.media[0] as { name?: string }).name ?? '';
		const body = [
			'<div class="cms-hero fixed inset-0" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 2rem; position: fixed">',
			'<div>',
			'',
			'<span style="font-family: Georgia, serif; color: var(--signal); font-size: 48px">Write in Obsidian.</span>',
			'',
			'<p style="line-height: 2.2"><a href="/en/journal" style="color: var(--signal); background: url(https://tracker.example/x.png)" onclick="alert(1)">Set up osBase CMS</a> →</p>',
			'',
			'</div>',
			'<div>',
			'',
			`<img src="${name}" alt="The card" style="width: 100%; transform: rotate(-3deg)">`,
			'',
			'</div>',
			'</div>',
			'',
			'<script>window.hacked = true</script>',
		].join('\n');
		const answer = { ...dough, entry: { ...dough.entry, body } };
		const { element } = await mount(path, crumbShell(), { extra: { [path]: answer } });
		const hero = await vi.waitFor(() => {
			const el = element.querySelector<HTMLElement>('.prose .cms-hero');
			if (!el) throw new Error('no hero yet');
			return el;
		}, { timeout: 5000 });
		expect(hero.style.display).toBe('grid');
		expect(hero.style.gap).toBe('2rem');
		expect(hero.style.position).toBe('');
		expect(hero.className).toBe('cms-hero');
		expect(hero.children).toHaveLength(2);
		const span = hero.querySelector('span');
		expect(span?.style.color).toBe('var(--signal)');
		const link = hero.querySelector('a');
		expect(link?.getAttribute('href')).toBe('/en/journal');
		expect(link?.getAttribute('onclick')).toBeNull();
		expect(link?.getAttribute('style')).not.toContain('url(');
		// the vault image: the page's own file, signed like ![[embeds]], with its own style
		await vi.waitFor(() => expect(hero.querySelector('img[alt="The card"]')?.getAttribute('src')).toContain('/object/sign/'));
		const img = hero.querySelector<HTMLImageElement>('img[alt="The card"]');
		expect(img?.style.transform).toBe('rotate(-3deg)');
		expect(img?.getAttribute('src')).toContain(encodeURI(key).slice(0, 20));
		expect(element.querySelector('script')).toBeNull();
		expect((window as { hacked?: boolean }).hacked).toBeUndefined();
	});

	it('places the header and footer menus by their orientation, middle by default', async () => {
		const { element } = await mount('/en/nope');
		await vi.waitFor(() => expect(element.querySelector('footer [data-orientation]')).not.toBeNull());
		expect(element.querySelector('header [data-nav-slot]')?.getAttribute('data-orientation')).toBe('middle');
		expect(element.querySelector('header [data-nav-slot]')?.className).toContain('justify-center-safe');
		expect(element.querySelector('footer [data-orientation]')?.getAttribute('data-orientation')).toBe('middle');
		act(() => root?.unmount());
		document.body.innerHTML = '';
		const shell = { ...crumbShell(), menu_orientation: { header: 'right', footer: 'left' } };
		const again = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(again.element.querySelector('footer [data-orientation]')).not.toBeNull());
		expect(again.element.querySelector('header [data-nav-slot]')?.className).toContain('justify-end-safe');
		expect(again.element.querySelector('footer [data-orientation]')?.className).toContain('md:justify-start');
	});

	it('shows the dark logo in the dark scheme, the light one in the light scheme', async () => {
		const shell = crumbShell();
		shell.sites = shell.sites.map((s) => ({ ...s, logo: 'https://crumb.example/logo.svg', logo_dark: 'https://crumb.example/logo-dark.svg', logo_wordmark: true, logo_alt: 'Crumb & Co' }));
		const { element } = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(element.querySelector('header img[data-scheme="dark"]')).not.toBeNull(), { timeout: 5000 });
		const light = element.querySelector('header img[data-scheme="light"]');
		const dark = element.querySelector('header img[data-scheme="dark"]');
		expect(light?.getAttribute('src')).toBe('https://crumb.example/logo.svg');
		expect(light?.className).toContain('dark:hidden');
		expect(dark?.getAttribute('src')).toBe('https://crumb.example/logo-dark.svg');
		expect(dark?.className).toContain('hidden');
		expect(dark?.className).toContain('dark:block');
	});

	it('shows one logo when the site has no dark logo', async () => {
		const shell = crumbShell();
		shell.sites = shell.sites.map((s) => ({ ...s, logo: 'https://crumb.example/logo.svg', logo_wordmark: true, logo_alt: 'Crumb & Co' }));
		const { element } = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(element.querySelector('header img')).not.toBeNull(), { timeout: 5000 });
		expect(element.querySelectorAll('header img')).toHaveLength(1);
		expect(element.querySelector('header img')?.hasAttribute('data-scheme')).toBe(false);
	});

	it('shows the footer reference with the version and a star link, and hides it when the site says so', async () => {
		const { element, calls } = await mount('/en/nope');
		const reference = await vi.waitFor(() => {
			const el = element.querySelector('footer [data-reference]');
			if (!el) throw new Error('no reference yet');
			return el;
		});
		expect(text(reference)).toContain('Built with osBase CMS in Obsidian');
		expect(text(reference)).toContain(`v${__APP_VERSION__}`);
		// a label only on an element that may have one (a <p> may not): a named group
		expect(reference.getAttribute('role')).toBe('group');
		expect(reference.getAttribute('aria-label')).toBeTruthy();
		const star = reference.querySelector('a');
		expect(star?.getAttribute('href')).toBe('https://github.com/knifflig/osbase-cms');
		expect(star?.getAttribute('target')).toBe('_blank');
		expect(text(star)).toContain('Star on GitHub');
		// nothing asks GitHub
		expect(calls.some((c) => c.url.includes('github'))).toBe(false);
		act(() => root?.unmount());
		document.body.innerHTML = '';
		const shell = crumbShell();
		shell.sites = shell.sites.map((s) => ({ ...s, hide_reference: true }));
		const again = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(again.element.querySelector('footer')).not.toBeNull());
		expect(again.element.querySelector('footer [data-reference]')).toBeNull();
	});

	it('shows the plugin\'s version in the footer reference when the config has one', async () => {
		const { element } = await mount('/en/nope', crumbShell(), { pluginVersion: '1.1.1-pre.3' });
		const reference = await vi.waitFor(() => {
			const el = element.querySelector('footer [data-reference]');
			if (!el) throw new Error('no reference yet');
			return el;
		});
		expect(text(reference)).toContain('v1.1.1-pre.3');
		expect(text(reference)).not.toContain(`v${__APP_VERSION__}`);
	});

	it('signs the theme\'s vault fonts and writes their rules with the signed URLs', async () => {
		const shell = { ...crumbShell(), theme_css: '@font-face{font-family:"Lora";src:url("cms-media:u/site/TG9yYQ.woff2") format("woff2");font-display:swap}\n:root{--font-display:"Lora", serif}' };
		await mount('/en/nope', shell);
		await vi.waitFor(() => expect(adoptedCss(document)).toContain('/storage/v1/object/sign/vault-attachments/u/site/TG9yYQ.woff2?token=t'), { timeout: 5000 });
		expect(adoptedCss(document)).toContain('font-family');
		// a constructed stylesheet, no <style> element (Obsidian's community scanner refuses one)
		expect(document.querySelectorAll('style#cms-fonts')).toHaveLength(0);
		expect(document.getElementById('cms-theme')?.textContent).not.toContain('cms-media:');
	});

	it('puts the sign-in button at the Sign in row of the header and footer menus (API 2.5), and has no button of its own', async () => {
		const signIn = (menu: string, lang: string, position: number) => ({ lang, menu, position, depth: 0, parent: null, label: null, path: null, url: null, target_lang: null, kind: 'sign-in' });
		// the header's Sign in after About us (position 2, before Baking guide); the footer's after Imprint
		const menus = crumb.cms_menus.map((m) => {
			const after = (m.menu === 'header' && m.position >= 2) || (m.menu === 'footer' && m.position >= 3);
			return { ...m, kind: null, position: after ? m.position + 1 : m.position, parent: m.parent !== null && m.parent >= 2 && m.menu === 'header' ? m.parent + 1 : m.parent };
		});
		const shell = crumbShell({ api_version: '2.5', menus: [...menus, signIn('header', 'en', 2), signIn('footer', 'en', 3)] as never });
		const { element } = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(element.querySelector('header nav [data-sign-in] button')).not.toBeNull(), { timeout: 5000 });
		const header = [...element.querySelectorAll('header [data-nav-slot] nav > ul > li')];
		expect(header.map((li) => (li.hasAttribute('data-sign-in') ? 'sign-in' : text(li)))).toEqual(['About us', 'sign-in', 'Baking guide', 'Journal', 'Recipes']);
		expect(text(element.querySelector('header nav [data-sign-in] button'))).toBe('Sign in');
		await vi.waitFor(() => expect(element.querySelector('footer nav [data-sign-in] button')).not.toBeNull());
		expect([...element.querySelectorAll('footer nav li')].map((li) => (li.hasAttribute('data-sign-in') ? 'sign-in' : text(li)))).toEqual(['Contact', 'Imprint', 'sign-in', 'Privacy policy']);
		// no button outside the menus
		expect(element.querySelectorAll('header button[data-auth]')).toHaveLength(1);
		// a click opens the account dialog
		await act(async () => element.querySelector<HTMLButtonElement>('footer [data-sign-in] button')?.click());
		await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull(), { timeout: 5000 });
	});

	it('with no shown Sign in row (API 2.5) no sign-in button; an older CMS keeps the header\'s own button at its end', async () => {
		const { element } = await mount('/en/nope', crumbShell({ api_version: '2.5' }));
		await vi.waitFor(() => expect(element.querySelector('footer [data-orientation]')).not.toBeNull());
		await new Promise((r) => setTimeout(r, 50));
		expect(element.querySelector('button[data-auth]')).toBeNull();
		act(() => root?.unmount());
		document.body.innerHTML = '';
		const older = await mount('/en/nope', crumbShell({ api_version: '2.4' }));
		await vi.waitFor(() => expect(older.element.querySelector('header button[data-auth]')).not.toBeNull(), { timeout: 5000 });
		expect(older.element.querySelector('header nav [data-sign-in]')).toBeNull();
		expect(older.element.querySelector('header [data-nav-slot] button[data-auth]')).toBeNull();
		expect(older.element.querySelector('footer button[data-auth]')).toBeNull();
	});

	it('a collection entry shows its body when the read of the posts linking to it fails', async () => {
		const path = '/en/authors/mia';
		const answer = { ...dough, entry: { ...dough.entry, area: 'collection', base: 'authors', path, post: null, prev: null, next: null, title: 'Mia', body: 'Mia bakes the bread.' } };
		const { element } = await mount(path, crumbShell(), { extra: { [path]: answer }, routes: [(url) => (url.pathname.endsWith('/cms_relations') ? json({ message: 'down' }, 500) : undefined)] });
		await vi.waitFor(() => expect(text(element.querySelector('[data-view="entry"] .prose'))).toBe('Mia bakes the bread.'), { timeout: 5000 });
		expect(element.querySelector('[data-skeleton]')).toBeNull();
	});
});
