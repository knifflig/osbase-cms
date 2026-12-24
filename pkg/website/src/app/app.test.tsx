import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import type { Resolved } from '@/cms/schemas';
import { loadMessages } from '@/i18n/messages';
import { startPrefetch } from '@/router/prefetch';
import { createRouter } from '@/router/router';
import { cmsFetch, config, crumb, crumbShell, ok } from '@/test/cms';
import { App } from './app';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let stops: (() => void)[] = [];
afterEach(() => {
	vi.unstubAllGlobals();
	act(() => root?.unmount());
	for (const stop of stops) stop();
	stops = [];
	document.body.innerHTML = '';
});

type Scoped = (path: string, resolve: (path: string) => Promise<Resolved>) => Promise<Resolved | null>;

type OnShown = (shown: Promise<void>) => Promise<void> | undefined;

async function mount(path: string, { shell = crumbShell(), routes = [] as Parameters<typeof cmsFetch>[0], extra = {} as Record<string, unknown>, scoped = undefined as Scoped | undefined, fail = false, onShown = undefined as OnShown | undefined } = {}) {
	vi.stubGlobal('fetch', cmsFetch(routes).fetch);
	window.history.replaceState(null, '', path);
	const answers = { ...(crumb.resolve as Record<string, unknown>), ...extra };
	const request = vi.fn(async (p: string) => {
		if (fail) throw new Error('the CMS is down');
		return ok(answers[p] ?? { kind: 'not-found' });
	});
	const pages = createPages(config, { request, scoped });
	const cms = initCms(config, shell, pages);
	const router = createRouter(window);
	stops.push(router.start());
	const prefetcher = startPrefetch(window, router, { prefetch: (p) => pages.prefetch(p), viewport: false });
	stops.push(prefetcher.stop);
	await Promise.all([loadMessages('en'), loadMessages('de')]);
	const element = document.createElement('div');
	document.body.append(element);
	root = createRoot(element);
	await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} onShown={onShown} />));
	return { request, router, element };
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

describe('the app shell', () => {
	it('renders the header, the menus and the resolved page from the CMS', async () => {
		const { element } = await mount('/en/journal/sourdough-course/mix-the-dough');
		// the first test loads the views' and the markdown chunks
		await vi.waitFor(() => expect(text(element.querySelector('h1'))).toBe('Mix the dough'), { timeout: 5000 });
		expect(text(element.querySelector('header a'))).toContain('Crumb & Co');
		const nav = [...element.querySelectorAll('header nav a')].map((a) => text(a));
		expect(nav).toEqual(expect.arrayContaining(['About us', 'Journal', 'Recipes']));
		expect(element.querySelector('[data-here]')?.textContent).toContain('Journal');
		expect([...element.querySelectorAll('footer a')].map((a) => text(a))).toEqual(expect.arrayContaining(['Contact', 'Imprint', 'Privacy policy']));
		expect(element.querySelector('[data-view]')?.getAttribute('data-view')).toBe('entry');
		expect(document.documentElement.lang).toBe('en');
		expect(document.title).toContain('Mix the dough');
	});
	it('keeps the page when the site logo cannot load', async () => {
		const shell = crumbShell();
		for (const site of shell.sites) site.logo = 'u/site/attachments/logo.png';
		const failing = (url: URL) => (url.pathname.endsWith('/cms_media') ? new Response('{}', { status: 500 }) : undefined);
		const { element } = await mount('/en/journal/sourdough-course/mix-the-dough', { shell, routes: [failing] });
		await vi.waitFor(() => expect(text(element.querySelector('h1'))).toBe('Mix the dough'));
		expect(text(element.querySelector('header a'))).toContain('Crumb & Co');
		expect(element.querySelector('header img')).toBeNull();
	});

	it('navigates on a click without a reload and renders the next page', async () => {
		const { element } = await mount('/en/journal/sourdough-course/mix-the-dough');
		await vi.waitFor(() => expect(text(element.querySelector('h1'))).toBe('Mix the dough'));
		const journal = [...element.querySelectorAll('header nav a')].find((a) => text(a) === 'Journal');
		await act(async () => {
			journal?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
		});
		expect(window.location.pathname).toBe('/en/journal');
		await vi.waitFor(() => expect(element.querySelector('[data-view]')?.getAttribute('data-view')).toBe('listing'));
		expect(text(element.querySelector('h1'))).toBe('Journal');
	});
	it('sends the site root to the main language home', async () => {
		const { element } = await mount('/');
		await vi.waitFor(() => expect(window.location.pathname).toBe('/en'));
		await vi.waitFor(() => expect(element.querySelector('[data-view]')).not.toBeNull());
	});
	it('shows not found, and offers the other language', async () => {
		const { element } = await mount('/en/nope');
		await vi.waitFor(() => expect(text(element.querySelector('h1'))).toBe('Page not found'));
		const languages = [...element.querySelectorAll('a[hreflang]')].map((a) => a.getAttribute('href'));
		expect(languages).toEqual(expect.arrayContaining(['/de']));
	});
	it('switches a category under a content base to its translation under the same base', async () => {
		const path = '/en/journal/categories/bread';
		const { element } = await mount(path, {
			scoped: async (p, resolve) => {
				if (p !== path) return null;
				const page = await resolve('/en/journal/sourdough-course/mix-the-dough');
				const scope = { base: 'posts', overview: '/en/journal', path, target: '/en/categories/bread', translations: { en: path, de: '/de/journal/kategorien/brot' } };
				return page.kind === 'entry' ? ({ ...page, entry: { ...page.entry, translations: { de: '/de/kategorien/brot' } }, scope } as Resolved) : null;
			},
		});
		await vi.waitFor(() => expect(element.querySelector('a[hreflang="de"]')?.getAttribute('href')).toBe('/de/journal/kategorien/brot'));
	});
	it('follows redirects, and stops with a message when they go round in a circle', async () => {
		const { element } = await mount('/en/a', {
			extra: {
				'/en/a': { kind: 'redirect', to_path: '/en/b', status: 301 },
				'/en/b': { kind: 'redirect', to_path: '/en/a', status: 301 },
			},
		});
		await vi.waitFor(() => expect(text(element.querySelector('[role=alert] p'))).toContain('redirects in a circle'));
	});

	// a published page shows the app's render once the first page is shown (src/app/reveal.ts): a page
	// that ends in a message must report it too, or the snapshot stays while the hidden app takes clicks
	it('reports the first page as shown when its read fails, once its message is in', async () => {
		let shown = false;
		const onShown: OnShown = (p) => {
			void p.then(() => (shown = true));
			return undefined;
		};
		const { element } = await mount('/en/journal', { fail: true, onShown });
		await vi.waitFor(() => expect(element.querySelector('[role=alert]')).not.toBeNull());
		expect(element.querySelector('[data-chunk-pending]')).toBeNull();
		await vi.waitFor(() => expect(shown).toBe(true));
	});
	it('reports the first page as shown when its redirects go round in a circle', async () => {
		let shown = false;
		const onShown: OnShown = (p) => {
			void p.then(() => (shown = true));
			return undefined;
		};
		await mount('/en/a', {
			extra: {
				'/en/a': { kind: 'redirect', to_path: '/en/b', status: 301 },
				'/en/b': { kind: 'redirect', to_path: '/en/a', status: 301 },
			},
			onShown,
		});
		await vi.waitFor(() => expect(shown).toBe(true));
	});
});
