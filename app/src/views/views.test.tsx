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

async function mount(path: string, shell = crumbShell(), { hash = false, extra = {} as Record<string, unknown>, routes = [] as Parameters<typeof cmsFetch>[0] } = {}) {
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
	const cms = initCms(hash ? { ...config, router: 'hash' } : config, shell, pages);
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
		// the router leaves a click to the browser, and keeps the route in front of the anchor
		const link = anchors.find((a) => a.getAttribute('href') === '#shape-the-loaf');
		const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
		link?.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(false);
		await act(async () => {
			window.location.hash = '#shape-the-loaf';
		});
		await vi.waitFor(() => expect(router.location().anchor).toBe('shape-the-loaf'));
		expect(router.location().path).toBe(path);
		expect(window.location.hash).toBe(`#${path}#shape-the-loaf`);
		expect(text(element.querySelector('h1'))).toBe('Mix the dough');
	});

	it('a collection entry shows its body when the read of the posts linking to it fails', async () => {
		const path = '/en/authors/mia';
		const answer = { ...dough, entry: { ...dough.entry, area: 'collection', base: 'authors', path, post: null, prev: null, next: null, title: 'Mia', body: 'Mia bakes the bread.' } };
		const { element } = await mount(path, crumbShell(), { extra: { [path]: answer }, routes: [(url) => (url.pathname.endsWith('/cms_relations') ? json({ message: 'down' }, 500) : undefined)] });
		await vi.waitFor(() => expect(text(element.querySelector('[data-view="entry"] .prose'))).toBe('Mia bakes the bread.'), { timeout: 5000 });
		expect(element.querySelector('[data-skeleton]')).toBeNull();
	});
});
