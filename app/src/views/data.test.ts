import { afterEach, describe, expect, it, vi } from 'vitest';
import { initCms } from '@/cms/client';
import { cmsFetch, config, crumbShell, json } from '@/test/cms';
import { clearQueries, entries, inList, mediaFor, NO_ENTRIES } from './data';

afterEach(() => {
	vi.unstubAllGlobals();
	clearQueries();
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

const baseRow = { area: 'content', base: 'posts', lang: 'en', slug: 'a', path: '', title: '', meta_title: null, description: null, excerpt: null, date: null, updated: null, published: true, featured: null, noindex: null, canonical: null, order: null, position: null, depth: 0, tags: null, cover: null, cover_alt: null, banner: null, banner_alt: null, og_image: null, icon: null, parent: null, prev: null, next: null, post: null, post_title: null, same: null, relations: null, translations: null, data: null, word_count: null, reading_time: null };
