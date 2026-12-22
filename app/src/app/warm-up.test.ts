import { describe, expect, it, vi } from 'vitest';
import { createPages } from '@/cms/pages';
import { config, crumb, crumbShell, ok } from '@/test/cms';
import { slowConnection, warmTargets, warmUp } from './warm-up';

const now = () => Promise.resolve();
const shell = crumbShell();
const menuPaths = (lang: string) => [...new Set(shell.menus.filter((m) => m.path && m.lang === lang).map((m) => m.path as string))];

/** A warm-up with idle time at once and warm() calls the test settles itself. */
function harness(paths: string[], { busy = (): boolean => false, slow = (): boolean => false, concurrency = 2 }: { busy?: () => boolean; slow?: () => boolean; concurrency?: number } = {}) {
	const started: string[] = [];
	const open = new Map<string, () => void>();
	const run = warmUp({
		targets: () => Promise.resolve(paths),
		warm: (path) =>
			new Promise<void>((resolve) => {
				started.push(path);
				open.set(path, resolve);
			}),
		busy,
		slow,
		idle: (fn) => void now().then(fn),
		wait: () => new Promise((r) => setTimeout(r, 1)),
		concurrency,
	});
	const finish = (path: string) => open.get(path)?.();
	return { run, started, open, finish };
}

describe('warmTargets', () => {
	it('on a public site: the menus’ targets, the page’s language first, without the page itself', () => {
		const targets = warmTargets({ shell, lang: 'en', current: '/en', max: 48 });
		const en = menuPaths('en').filter((p) => p !== '/en');
		expect(targets.slice(0, en.length)).toEqual(en);
		expect(targets).not.toContain('/en');
		expect(new Set(targets)).toEqual(new Set(shell.menus.filter((m) => m.path && m.path !== '/en').map((m) => m.path)));
	});

	it('in the preview: then every address of the site, its language first, each once, at most max', () => {
		const rows = [
			{ path: '/de/journal', lang: 'de' },
			{ path: '/en/recipes/focaccia', lang: 'en' },
			{ path: '/en/journal', lang: 'en' },
		];
		const targets = warmTargets({ shell, lang: 'en', current: '/en', rows, max: 300 });
		expect(targets.indexOf('/en/recipes/focaccia')).toBeLessThan(targets.indexOf('/de/journal'));
		expect(targets.filter((p) => p === '/en/journal')).toHaveLength(1);
		expect(warmTargets({ shell, lang: 'en', current: '/en', rows, max: 2 })).toHaveLength(2);
	});
});

describe('warmUp', () => {
	it('warms in order, at most two at a time', async () => {
		const { started, finish, run } = harness(['/a', '/b', '/c', '/d']);
		await vi.waitFor(() => expect(started).toEqual(['/a', '/b']));
		finish('/b');
		await vi.waitFor(() => expect(started).toEqual(['/a', '/b', '/c']));
		finish('/a');
		finish('/c');
		await vi.waitFor(() => expect(started).toEqual(['/a', '/b', '/c', '/d']));
		finish('/d');
		await run.done;
	});

	it('starts nothing while a navigation loads, and goes on after it', async () => {
		let loading = true;
		const { started, finish, run } = harness(['/a'], { busy: () => loading });
		await new Promise((r) => setTimeout(r, 20));
		expect(started).toEqual([]);
		loading = false;
		await vi.waitFor(() => expect(started).toEqual(['/a']));
		finish('/a');
		await run.done;
	});

	it('does nothing with Save-Data or on 2G, and stops when the connection becomes slow', async () => {
		expect(slowConnection({ connection: { saveData: true } })).toBe(true);
		expect(slowConnection({ connection: { effectiveType: 'slow-2g' } })).toBe(true);
		expect(slowConnection({ connection: { effectiveType: '2g' } })).toBe(true);
		expect(slowConnection({ connection: { effectiveType: '4g' } })).toBe(false);
		expect(slowConnection({})).toBe(false);
		const off = harness(['/a'], { slow: () => true });
		await off.run.done;
		expect(off.started).toEqual([]);
		let slow = false;
		const later = harness(['/a', '/b', '/c'], { slow: () => slow, concurrency: 1 });
		await vi.waitFor(() => expect(later.started).toEqual(['/a']));
		slow = true;
		later.finish('/a');
		await later.run.done;
		expect(later.started).toEqual(['/a']);
	});

	it('reads nothing, not even the list of addresses, before it is ready (the first page has settled)', async () => {
		let open: () => void = () => undefined;
		const ready = new Promise<void>((r) => (open = r));
		const targets = vi.fn(() => Promise.resolve(['/a']));
		const warm = vi.fn(() => Promise.resolve());
		const run = warmUp({ ready: () => ready, targets, warm, busy: () => false, slow: () => false, idle: (fn) => void now().then(fn) });
		await new Promise((r) => setTimeout(r, 20));
		expect(targets).not.toHaveBeenCalled();
		open();
		await run.done;
		expect(warm).toHaveBeenCalledWith('/a');
	});

	it('stops when told to', async () => {
		const { started, finish, run } = harness(['/a', '/b', '/c'], { concurrency: 1 });
		await vi.waitFor(() => expect(started).toEqual(['/a']));
		run.stop();
		finish('/a');
		await run.done;
		expect(started).toEqual(['/a']);
	});

	it('shares its requests with link prefetching: a page on its way or cached is asked once', async () => {
		const answers = crumb.resolve as Record<string, unknown>;
		const request = vi.fn(async (p: string) => ok(answers[p] ?? { kind: 'not-found' }));
		const pages = createPages(config, { request });
		const hovered = pages.prefetch('/en/journal');
		const run = warmUp({ targets: () => Promise.resolve(['/en/journal', '/en/journal', '/en']), warm: (p) => pages.prefetch(p), busy: () => false, slow: () => false, idle: (fn) => void now().then(fn) });
		await Promise.all([hovered, run.done]);
		expect(request.mock.calls.map(([p]) => p).sort()).toEqual(['/en', '/en/journal']);
	});
});

describe('warmUpSite', () => {
	async function site(preview: boolean) {
		const { initCms } = await import('@/cms/client');
		const { createRouter } = await import('@/router/router');
		const { cmsFetch, json } = await import('@/test/cms');
		const { warmUpSite } = await import('./warm-up');
		const rows = [
			{ path: '/en/recipes/focaccia', lang: 'en', kind: 'entry', area: 'content', base: 'recipes', access: 'public', title: 'Focaccia', description: null },
			{ path: '/de/journal', lang: 'de', kind: 'listing', area: 'content', base: 'posts', access: 'public', title: null, description: null },
		];
		const { fetch } = cmsFetch([(url) => (url.pathname.endsWith('/cms_paths') ? json(rows) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		window.history.replaceState(null, '', '/en');
		const answers = crumb.resolve as Record<string, unknown>;
		const request = vi.fn(async (p: string) => ok(answers[p] ?? { kind: 'not-found' }));
		const pages = createPages(config, { request });
		const cms = initCms({ ...config, preview }, shell, pages);
		const router = createRouter(window);
		// the page on screen is in
		await pages.load('/en');
		request.mockClear();
		const run = warmUpSite(cms, router, window);
		await run.done;
		vi.unstubAllGlobals();
		return request.mock.calls.map(([p]) => p);
	}

	it('in the preview warms every address of the site; on a public site only the menus’ targets', async () => {
		const preview = await site(true);
		expect(preview).toEqual(expect.arrayContaining(['/en/recipes/focaccia', '/de/journal']));
		const pub = await site(false);
		expect(pub).not.toContain('/en/recipes/focaccia');
		expect(new Set(pub)).toEqual(new Set(shell.menus.filter((m) => m.path && m.path !== '/en').map((m) => m.path)));
		expect(localStorage.length).toBe(0);
	});
});
