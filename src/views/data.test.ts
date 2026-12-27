import { createElement, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emitListingChange } from '@/live/bus';
import { initCms } from '@/cms/client';
import { API_3 } from '@/cms/naming';
import { cmsFetch, config, crumbShell, json } from '@/test/cms';
import { clearQueries, entries, inList, mediaFor, NO_ENTRIES, resetQueries, useQuery } from './data';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
	resetQueries();
	window.history.replaceState(null, '');
});

describe('the views\' reads', () => {
	it('quotes in.() values (keys and paths have dots, slashes and commas)', () => {
		expect(decodeURIComponent(inList(['a/b.jpg', 'x,"y"']))).toBe('in.("a/b.jpg","x,\\"y\\"")');
	});

	it('reads entries without bodies, once per query, for the site', async () => {
		const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/cms_entries') ? json([{ path: '/en/a', title: 'A' }].map((r) => ({ ...JSON.parse(JSON.stringify(baseRow)), ...r }))) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		const first = entries({ lang: 'en', area: 'content', parent: null });
		expect(entries({ area: 'content', parent: null, lang: 'en' })).toBe(first);
		const rows = await first;
		expect(rows[0]?.body).toBeNull();
		const url = new URL(calls[0]?.url ?? '');
		expect(url.searchParams.get('site')).toBe('eq.crumb');
		expect(url.searchParams.get('parent')).toBe('is.null');
		expect(url.searchParams.get('select')).not.toContain('body');
		expect(calls).toHaveLength(1);
	});

	it('filters the views by vault_id against API 3', async () => {
		const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/cms_entries') ? json([]) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		initCms({ ...config, naming: API_3 }, crumbShell({ api_version: '3.0' }));
		await entries({ lang: 'de', area: 'content', parent: null });
		const url = new URL(calls[0]?.url ?? '');
		expect(url.searchParams.get('vault_id')).toBe('eq.crumb');
		expect(url.searchParams.has('site')).toBe(false);
	});

	it('answers empty queries without a request, with one promise', async () => {
		const { fetch, calls } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		expect(mediaFor([])).toBe(mediaFor([]));
		expect(await NO_ENTRIES).toEqual([]);
		expect(calls).toHaveLength(0);
	});

	it('forgets a failed read, so the next render asks again', async () => {
		let fail = true;
		const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/cms_media') ? (fail ? json({ message: 'down' }, 500) : json([])) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		await expect(mediaFor(['a/b.jpg'])).rejects.toThrow();
		fail = false;
		await expect(mediaFor(['a/b.jpg'])).resolves.toEqual(new Map());
		expect(calls).toHaveLength(2);
	});
});

describe('stale while revalidating', () => {
	function media() {
		let n = 0;
		const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/cms_media') ? json([{ key: `k${++n}`, name: null, mime: null, kind: 'image', alt: null, caption: null, credit: null, width: null, height: null, download: null, render: null, version: null }]) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		return calls;
	}

	it('keeps an answer for the whole navigation, however old', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const calls = media();
		window.history.replaceState({ key: 'a' }, '');
		const first = mediaFor(['x/a.jpg']);
		await first;
		vi.setSystemTime(Date.now() + 120_000);
		expect(mediaFor(['x/a.jpg'])).toBe(first);
		expect(calls).toHaveLength(1);
	});

	it('revalidates an old answer on the next navigation, and swaps it only once settled', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const calls = media();
		window.history.replaceState({ key: 'a' }, '');
		const first = mediaFor(['x/a.jpg']);
		expect([...(await first).keys()]).toEqual(['k1']);
		vi.setSystemTime(Date.now() + 120_000);
		window.history.replaceState({ key: 'b' }, '');
		// the old answer at once, the new one asked in the background
		expect(mediaFor(['x/a.jpg'])).toBe(first);
		expect(calls).toHaveLength(2);
		await vi.waitFor(() => expect(mediaFor(['x/a.jpg'])).not.toBe(first));
		const next = mediaFor(['x/a.jpg']) as Promise<Map<string, unknown>> & { status?: string };
		// settled before it is handed out: use() reads it without suspending
		expect(next.status).toBe('fulfilled');
		expect([...(await next).keys()]).toEqual(['k2']);
	});

	it('asks again after clearQueries, keeping the answer until the new one is in', async () => {
		const calls = media();
		const first = mediaFor(['x/a.jpg']);
		await first;
		clearQueries();
		expect(mediaFor(['x/a.jpg'])).toBe(first);
		expect(calls).toHaveLength(2);
		await vi.waitFor(() => expect(mediaFor(['x/a.jpg'])).not.toBe(first));
	});

	it('shows the new answer in mounted readers after a live change, without suspending again', async () => {
		// the refreshed answer arrives on its own, outside act()
		(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
		media();
		const fallbacks = vi.fn(() => null);
		function Keys() {
			return [...useQuery(() => mediaFor(['x/a.jpg'])).keys()].join();
		}
		const element = document.createElement('div');
		const root = createRoot(element);
		root.render(createElement(Suspense, { fallback: createElement(fallbacks) }, createElement(Keys)));
		await vi.waitFor(() => expect(element.textContent).toBe('k1'));
		const suspended = fallbacks.mock.calls.length;
		emitListingChange(['posts']);
		await vi.waitFor(() => expect(element.textContent).toBe('k2'));
		expect(fallbacks.mock.calls.length).toBe(suspended);
		root.unmount();
	});
});

const baseRow = { area: 'content', base: 'posts', lang: 'en', slug: 'a', path: '', title: '', meta_title: null, description: null, excerpt: null, date: null, updated: null, published: true, featured: null, noindex: null, canonical: null, order: null, position: null, depth: 0, tags: null, cover: null, cover_alt: null, banner: null, banner_alt: null, og_image: null, icon: null, parent: null, prev: null, next: null, post: null, post_title: null, same: null, relations: null, translations: null, data: null, word_count: null, reading_time: null };
