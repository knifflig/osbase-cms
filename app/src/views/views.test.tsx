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
import { clearQueries } from './data';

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
	clearQueries();
	document.body.innerHTML = '';
});

async function mount(path: string, shell = crumbShell()) {
	const { fetch, calls } = cmsFetch([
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
	window.history.replaceState(null, '', path);
	const pages = createPages(config, { request: async (p: string) => ok(answers[p] ?? { kind: 'not-found' }) });
	const cms = initCms(config, shell, pages);
	const router = createRouter(window);
	stops.push(router.start());
	const prefetcher = startPrefetch(window, router, { prefetch: (p) => pages.prefetch(p), viewport: false });
	stops.push(prefetcher.stop);
	await Promise.all([loadMessages('en'), loadMessages('de')]);
	const element = document.createElement('div');
	document.body.append(element);
	root = createRoot(element);
	await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} />));
	return { element, calls };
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
		const cover = element.querySelector('img[fetchpriority="high"]');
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

	it('marks not found noindex while it is shown', async () => {
		const { element } = await mount('/en/nope');
		await vi.waitFor(() => expect(element.querySelector('[data-view="not-found"]')).not.toBeNull(), { timeout: 5000 });
		expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
		act(() => root?.unmount());
		root = undefined;
		expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
	});

	it('shows a logo given as a cms_media key, signed', async () => {
		const shell = crumbShell();
		const key = dough.media[0]?.key ?? '';
		shell.sites = shell.sites.map((s) => ({ ...s, logo: key, logo_wordmark: true, logo_alt: 'Crumb & Co' }));
		const { element } = await mount('/en/nope', shell);
		await vi.waitFor(() => expect(element.querySelector('header img[alt="Crumb & Co"]')?.getAttribute('src')).toContain('/object/sign/'), { timeout: 5000 });
	});
});
