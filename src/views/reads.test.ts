import { afterEach, describe, expect, it, vi } from 'vitest';
import { initCms } from '@/cms/client';
import { cmsFetch, config, crumbShell, json } from '@/test/cms';
import { entries, quiet, resetQueries } from './data';
import { linking } from './reads';

afterEach(() => {
	vi.unstubAllGlobals();
	resetQueries();
});

describe('the shared reads', () => {
	it('a failed read of the posts linking to an entry is not kept: the next render asks again', async () => {
		let down = true;
		const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/cms_relations') && down ? json({ message: 'down' }, 500) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		const entry = { path: '/en/authors/mia', lang: 'en' };
		await expect(linking(entry)).rejects.toThrow();
		down = false;
		await expect(linking(entry)).resolves.toMatchObject({ posts: [], isCategory: false });
		expect(calls.filter((c) => c.url.includes('/cms_relations'))).toHaveLength(2);
	});

	it('keeps the most recently used reads: one asked again outlives newer ones', async () => {
		const { fetch, calls } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		const first = entries({ lang: 'en', parent: '/p0' });
		entries({ lang: 'en', parent: '/p1' });
		for (let i = 2; i < 1000; i++) entries({ lang: 'en', parent: `/p${i}` });
		// the page on screen asks for its read again: it becomes the newest
		expect(entries({ lang: 'en', parent: '/p0' })).toBe(first);
		entries({ lang: 'en', parent: '/p1000' });
		expect(entries({ lang: 'en', parent: '/p0' })).toBe(first);
		const before = calls.length;
		entries({ lang: 'en', parent: '/p1' });
		expect(calls.length).toBe(before + 1);
		await quiet();
	});

	it('quiet() settles once no read is on its way', async () => {
		let release: () => void = () => undefined;
		const held = new Promise<void>((r) => (release = r));
		const { fetch } = cmsFetch([async (url) => (url.pathname.endsWith('/cms_entries') ? (await held, json([])) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		initCms(config, crumbShell());
		void entries({ lang: 'en' });
		let done = false;
		const waiting = quiet().then(() => (done = true));
		await new Promise((r) => setTimeout(r, 10));
		expect(done).toBe(false);
		release();
		await waiting;
		expect(done).toBe(true);
	});
});
