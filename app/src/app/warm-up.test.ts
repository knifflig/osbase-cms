import { describe, expect, it, vi } from 'vitest';
import { createPages } from '@/cms/pages';
import { config, crumb, crumbShell, ok } from '@/test/cms';
import { estimateBytes } from './warm-images';
import { linkedFirst, linkedPaths, PREVIEW_IMAGES, PUBLIC_IMAGES, slowConnection, warmTargets, warmUp } from './warm-up';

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

describe('linkedFirst and linkedPaths', () => {
	it('puts the pages the page on screen links to first, in their order', () => {
		expect(linkedFirst(['/a', '/b', '/c', '/d'], new Set(['/d', '/b']))).toEqual(['/b', '/d', '/a', '/c']);
	});

	it('takes the CMS addresses of the links, without other sites and duplicates', () => {
		const main = document.createElement('main');
		main.innerHTML = '<a href="/en/recipes">a</a><a href="https://elsewhere.test/x">b</a><a href="/en/journal">c</a><a href="/en/recipes#steps">d</a>';
		const toPath = (url: URL) => (url.origin === window.location.origin ? url.pathname : null);
		expect([...linkedPaths(main, toPath)]).toEqual(['/en/recipes', '/en/journal']);
		expect(linkedPaths(null, toPath).size).toBe(0);
	});
});

describe('warmUpSite, images', () => {
	const MIX = '/en/journal/sourdough-course/mix-the-dough';
	const answers = crumb.resolve as Record<string, { entry?: { banner?: string | null; cover?: string | null }; media?: { key: string; download: string | null }[] }>;
	const fileOf = (key: string | null | undefined) => key?.replace(/^.*\//, '') ?? '';
	const home = answers['/en'] ?? {};
	const homeLead = fileOf(home.entry?.banner ?? home.entry?.cover);
	const homeBody = fileOf(home.media?.find((m) => m.key !== (home.entry?.banner ?? home.entry?.cover))?.key);
	const mixCover = fileOf(answers[MIX]?.entry?.cover);

	async function site(preview: boolean, { slow = false, hidden = false, after }: { slow?: boolean; hidden?: boolean; after?: (run: { images?: () => Promise<void> }, clear: () => void, loaded: string[]) => Promise<void> } = {}) {
		vi.resetModules();
		const { initCms } = await import('@/cms/client');
		const { createRouter } = await import('@/router/router');
		const { cmsFetch, json } = await import('@/test/cms');
		const { warmUpSite } = await import('./warm-up');
		const rows = [{ path: MIX, lang: 'en', kind: 'entry', area: 'content', base: 'posts', access: 'public', title: 'Mix', description: null }];
		const { fetch } = cmsFetch([
			(url) => (url.pathname.endsWith('/cms_paths') ? json(rows) : undefined),
			(url, init) => {
				if (!url.pathname.includes('/storage/v1/object/sign/')) return undefined;
				const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
				return json(paths.map((path) => ({ path, signedURL: `/object/sign/vault-attachments/${path}?token=t` })));
			},
		]);
		vi.stubGlobal('fetch', fetch);
		const loaded: string[] = [];
		const urls: string[] = [];
		class FakeImage {
			fetchPriority = '';
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			set src(url: string) {
				urls.push(url);
				loaded.push(fileOf(url.replace(/\?.*$/, '')));
				setTimeout(() => this.onload?.(), 0);
			}
		}
		const jsdomImage = window.Image;
		window.Image = FakeImage as unknown as typeof Image;
		Object.defineProperty(navigator, 'connection', { value: { saveData: slow }, configurable: true });
		window.history.replaceState(null, '', '/en');
		const pages = createPages(config, { request: async (p: string) => ok((answers as Record<string, unknown>)[p] ?? { kind: 'not-found' }) });
		const cms = initCms({ ...config, preview }, shell, pages);
		await pages.load('/en');
		Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
		const run = warmUpSite(cms, createRouter(window), window);
		if (hidden) await new Promise((r) => setTimeout(r, 400));
		else await run.images?.();
		const { clearSignedMedia } = await import('@/media/signer');
		await after?.(run, clearSignedMedia, loaded);
		run.stop();
		vi.unstubAllGlobals();
		window.Image = jsdomImage;
		Object.defineProperty(navigator, 'connection', { value: undefined, configurable: true });
		Object.defineProperty(document, 'hidden', { value: false, configurable: true });
		return { loaded, urls };
	}

	it('in the preview: the page on screen’s own images first (the body’s before its lead), then the warmed pages’ covers', async () => {
		const { loaded } = await site(true);
		expect(loaded.slice(0, 2)).toEqual([homeBody, homeLead]);
		expect(loaded).toContain(mixCover);
		expect(new Set(loaded).size).toBe(loaded.length);
	});

	it('on a public site: not the page on screen’s images nor the other pages’, only the menus’ pages’ covers', async () => {
		const { loaded } = await site(false);
		expect(loaded).not.toContain(homeBody);
		expect(loaded).not.toContain(mixCover);
	});

	it('loads nothing with Save-Data', async () => {
		const { loaded } = await site(true, { slow: true });
		expect(loaded).toEqual([]);
	});

	it('loads nothing while the tab is hidden', async () => {
		const { loaded } = await site(true, { hidden: true });
		expect(loaded).toEqual([]);
	});

	it('loads the images again under the new URLs after a sign-in or sign-out', async () => {
		let before = 0;
		const { loaded, urls } = await site(true, {
			after: async (run, clear, sofar) => {
				before = sofar.length;
				clear();
				await new Promise((r) => setTimeout(r, 50));
				await run.images?.();
			},
		});
		expect(before).toBeGreaterThan(0);
		expect(loaded.length).toBe(2 * before);
		expect(loaded.slice(before)).toEqual(loaded.slice(0, before));
		expect(urls).toHaveLength(loaded.length);
	});

	it('a public site’s readers pay for their data: 12 images a visit at most, the preview 400; the count binds first', () => {
		expect(PUBLIC_IMAGES.count).toBe(12);
		expect(PREVIEW_IMAGES.count).toBe(400);
		// a photo of 1600 × 1067 by the safe estimate: the bytes stop no visit of such photos before its count
		const photo = estimateBytes({ width: 1600, height: 1067 });
		expect(PUBLIC_IMAGES.bytes).toBeGreaterThanOrEqual(PUBLIC_IMAGES.count * photo);
		expect(PREVIEW_IMAGES.bytes).toBeGreaterThanOrEqual(PREVIEW_IMAGES.count * photo);
	});
});
