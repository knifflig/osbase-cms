import { describe, expect, it, vi } from 'vitest';
import type { Answer } from '@/boot/start';
import { config, crumb, ok } from '@/test/cms';
import { createPages } from './pages';
import type { Resolved } from './schemas';
import { scopeOf } from './scope';

const entryPath = '/en/journal/sourdough-course/mix-the-dough';
const answers = crumb.resolve as Record<string, unknown>;

function setup() {
	let clock = 0;
	const request = vi.fn(async (path: string): Promise<Answer> => ok(answers[path] ?? { kind: 'not-found' }));
	const pages = createPages(config, { max: 3, fresh: 1000, now: () => clock, request });
	return { pages, request, tick: (ms: number) => (clock += ms) };
}

describe('the page cache', () => {
	it('takes the boot script answer instead of asking again', async () => {
		const { pages, request } = setup();
		pages.seed(entryPath, Promise.resolve(ok(answers[entryPath])));
		const page = await pages.load(entryPath);
		expect(page.kind).toBe('entry');
		expect(request).not.toHaveBeenCalled();
	});
	it('renders a cached page at once and revalidates it in the background', async () => {
		const { pages, request } = setup();
		await pages.load('/en/journal');
		expect(pages.state('/en/journal').status).toBe('ready');
		const again = pages.load('/en/journal');
		expect(pages.peek('/en/journal')?.kind).toBe('listing');
		await again;
		expect(request).toHaveBeenCalledTimes(2);
	});
	it('prefetches only what is not cached and fresh, and shares requests in flight', async () => {
		const { pages, request, tick } = setup();
		pages.prefetch('/en/journal');
		pages.prefetch('/en/journal');
		await pages.load('/en/journal');
		expect(request).toHaveBeenCalledTimes(1);
		pages.prefetch('/en/journal');
		expect(request).toHaveBeenCalledTimes(1);
		tick(2000);
		pages.prefetch('/en/journal');
		expect(request).toHaveBeenCalledTimes(2);
	});
	it('notifies a changed page after invalidate, and not an unchanged one', async () => {
		const { pages, request } = setup();
		await pages.load('/en/journal');
		const listener = vi.fn();
		pages.subscribe(listener);
		pages.invalidate('all');
		await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
		expect(listener).not.toHaveBeenCalled();
		request.mockResolvedValueOnce(ok({ ...(answers['/en/journal'] as object), title: 'News' }));
		pages.invalidate(['/en/journal', '/en/not-cached']);
		await vi.waitFor(() => expect(listener).toHaveBeenCalledWith('/en/journal'));
		expect(pages.state('/en/journal')).toMatchObject({ status: 'ready', page: { title: 'News' } });
		expect(request).toHaveBeenCalledTimes(3);
	});
	it('shows the error of a first load, keeps a page when a revalidation fails, and retries', async () => {
		const { pages, request } = setup();
		request.mockResolvedValueOnce(ok({ message: 'boom' }, 500));
		await expect(pages.load('/en')).rejects.toThrow('HTTP 500');
		expect(pages.state('/en').status).toBe('error');
		await expect(pages.retry('/en')).resolves.toMatchObject({ kind: 'entry' });
		request.mockResolvedValueOnce(ok({ message: 'boom' }, 500));
		await pages.load('/en');
		await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
		expect(pages.state('/en').status).toBe('ready');
	});
	it('a failed prefetch is no error of the page: opening it then loads it as new', async () => {
		const { pages, request } = setup();
		request.mockResolvedValueOnce(ok({ message: 'boom' }, 500));
		await pages.prefetch('/en');
		expect(pages.state('/en').status).toBe('loading');
		await expect(pages.load('/en')).resolves.toMatchObject({ kind: 'entry' });
		expect(request).toHaveBeenCalledTimes(2);
		expect(pages.state('/en').status).toBe('ready');
	});
	it('keeps at most `max` pages', async () => {
		const { pages } = setup();
		for (const path of ['/a', '/b', '/c', '/d']) await pages.load(path);
		expect(pages.peek('/a')).toBeUndefined();
		expect(pages.peek('/d')?.kind).toBe('not-found');
	});
	it('forgets the state of an evicted page and never evicts the page on screen', async () => {
		const { pages } = setup();
		await pages.load('/en');
		await pages.load('/a');
		expect(pages.state('/a').status).toBe('ready');
		await pages.load('/en');
		for (const path of ['/b', '/c', '/d']) pages.prefetch(path);
		await vi.waitFor(() => expect(pages.peek('/d')).toBeDefined());
		expect(pages.peek('/en')?.kind).toBe('entry');
		expect(pages.peek('/a')).toBeUndefined();
		expect(pages.state('/a').status).toBe('loading');
	});
	it('drops an answer that is older than the one already applied', async () => {
		const { pages, request } = setup();
		let answerOld: (a: Answer) => void = () => undefined;
		pages.seed('/en', new Promise<Answer>((r) => (answerOld = r)));
		request.mockResolvedValueOnce(ok({ kind: 'not-found' }));
		pages.invalidate(['/en']);
		await vi.waitFor(() => expect(pages.peek('/en')?.kind).toBe('not-found'));
		answerOld(ok(answers['/en']));
		await new Promise((r) => setTimeout(r, 0));
		expect(pages.peek('/en')?.kind).toBe('not-found');
		expect(pages.state('/en')).toMatchObject({ status: 'ready', page: { kind: 'not-found' } });
	});

	describe('a collection entry under a content base', () => {
		const scopedPath = '/en/journal/categories/bread';
		const category = { ...(answers[entryPath] as { entry: object }), entry: { ...(answers[entryPath] as { entry: object }).entry, area: 'collection', path: '/en/categories/bread' } };
		function scopedSetup(real?: unknown) {
			const request = vi.fn(async (path: string): Promise<Answer> => ok(path === scopedPath ? (real ?? { kind: 'not-found' }) : path === '/en/categories/bread' ? category : { kind: 'not-found' }));
			const scoped = vi.fn(async (path: string, resolve: (p: string) => Promise<Resolved>): Promise<Resolved | null> => {
				if (path !== scopedPath) return null;
				const page = await resolve('/en/categories/bread');
				return { ...page, scope: { base: 'posts', overview: '/en/journal', path, target: '/en/categories/bread' } } as Resolved;
			});
			return { pages: createPages(config, { request, scoped }), request, scoped };
		}
		it('is asked for only after cms_resolve found nothing', async () => {
			const { pages, scoped } = scopedSetup();
			const page = await pages.load(scopedPath);
			expect(scoped).toHaveBeenCalledWith(scopedPath, expect.any(Function));
			expect(page.kind).toBe('entry');
			expect(scopeOf(page)).toMatchObject({ base: 'posts', target: '/en/categories/bread' });
		});
		it('never hides a real entry at the address', async () => {
			const { pages, scoped } = scopedSetup(answers[entryPath]);
			const page = await pages.load(scopedPath);
			expect(scoped).not.toHaveBeenCalled();
			expect(scopeOf(page)).toBeUndefined();
		});
		it('keeps the not-found when the address is no such page or the lookup fails', async () => {
			const { pages, scoped } = scopedSetup();
			await expect(pages.load('/en/journal/nope/x')).resolves.toMatchObject({ kind: 'not-found' });
			scoped.mockRejectedValueOnce(new Error('offline'));
			await expect(pages.load('/en/journal/other/x')).resolves.toMatchObject({ kind: 'not-found' });
		});
		it('reloads with the collection entry it shows', async () => {
			const { pages, request } = scopedSetup();
			await pages.load(scopedPath);
			request.mockClear();
			pages.invalidate(['/en/categories/bread']);
			await vi.waitFor(() => expect(request).toHaveBeenCalledWith(scopedPath));
		});
		it('stays not found without a lookup (the app passes one in, src/app/scoped-pages.ts)', async () => {
			const request = vi.fn(async (path: string): Promise<Answer> => ok(path === '/en/categories/bread' ? category : { kind: 'not-found' }));
			const pages = createPages(config, { request });
			await expect(pages.load(scopedPath)).resolves.toMatchObject({ kind: 'not-found' });
			expect(request).toHaveBeenCalledTimes(1);
		});
	});
});
