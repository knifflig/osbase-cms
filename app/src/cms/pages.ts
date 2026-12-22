// The resolved pages (cms_resolve) the reader has seen or is likely to see next, in an in-memory LRU.
// - load(path): a cached page at once, revalidated in the background (stale-while-revalidate); a page
//   being fetched shares its request
// - prefetch(path): fetches a page that is not cached or is older than `fresh` (hover, focus, viewport)
// - invalidate(paths | 'all'): fetches those pages again (live updates, src/live); subscribers hear of
//   every page whose content changed
// - an answer older than the newest one applied to a page is dropped; the page last load()ed (the one on
//   screen) is never evicted by prefetching
// - an address cms_resolve does not know may be a collection entry under a content base
//   (`/en/recipes/categories/bread`): `scoped` (src/views/scoped.ts, loaded only then) resolves it, so a
//   real entry at the address always wins
// Own code: TanStack Query and SWR were checked; both bring a React layer and options this needs none of,
// several kB gzip more on a first page that has no room for them (.size-limit.js), against about a hundred
// lines here on top of src/cms/lru.ts.
import type { Config } from '@/boot/config';
import type { Answer } from '@/boot/start';
import { Lru } from './lru';
import { rpc } from './rest';
import { scopeOf } from './scope';
import type { Resolved } from './schemas';
import { validation } from './validation';

/** `seq`: requests started for this page; `done`: the newest of them whose answer was applied. */
type Slot = { value?: Resolved; error?: unknown; pending?: Promise<Resolved>; at: number; seq: number; done: number };

export type PageState = { status: 'loading' } | { status: 'ready'; page: Resolved } | { status: 'error'; error: unknown };

const LOADING: PageState = { status: 'loading' };

export type Pages = ReturnType<typeof createPages>;

/** The answer of cms_resolve, validated (zod comes in its own chunk, src/cms/validate.ts). */
export async function parseResolved(answer: Answer): Promise<Resolved> {
	return (await validation()).parseResolved(answer);
}

/** Whether an address has room for a base, a collection and a slug (`/en/recipes/categories/bread`, or without a prefix). */
const mayBeScoped = (path: string) => path.split('/').length >= 4;

export function createPages(
	config: Config,
	{
		max = 64,
		fresh = 30_000,
		now = Date.now,
		request = (path: string) => rpc(config, 'cms_resolve', { p_site: config.site, p_path: path }),
		scoped = (path: string, resolve: (path: string) => Promise<Resolved>): Promise<Resolved | null> =>
			mayBeScoped(path) ? import('@/views/scoped').then((m) => m.resolveScoped(path, resolve)) : Promise.resolve(null),
	}: {
		max?: number;
		fresh?: number;
		now?: () => number;
		request?: (path: string) => Promise<Answer>;
		scoped?: (path: string, resolve: (path: string) => Promise<Resolved>) => Promise<Resolved | null>;
	} = {},
) {
	const cache = new Lru<string, Slot>(max);
	const states = new Map<string, PageState>();
	const listeners = new Set<(path: string) => void>();
	let pinned: string | undefined;

	const notify = (path: string) => {
		states.delete(path);
		for (const listener of listeners) listener(path);
	};

	/** `reading`: a reader waits for this page (load), so a failed first answer shows as its error. */
	function fetchInto(path: string, answer: Promise<Answer>, reading = true): Promise<Resolved> {
		const slot: Slot = cache.peek(path) ?? { at: 0, seq: 0, done: 0 };
		const seq = ++slot.seq;
		const settle = () => {
			if (seq === slot.seq) slot.pending = undefined;
			// an answer that overtook this one was applied already: this one is out of date
			if (seq < slot.done) return false;
			slot.done = seq;
			return true;
		};
		const pending = answer
			.then(parseResolved)
			// not found: maybe a collection entry under a content base; any failure there keeps the not-found
			.then((value) =>
				value.kind === 'not-found'
					? scoped(path, (target) => request(target).then(parseResolved)).then(
							(page) => page ?? value,
							() => value,
						)
					: value,
			)
			.then(
			(value) => {
				if (!settle()) return slot.value ?? value;
				const changed = JSON.stringify(value) !== JSON.stringify(slot.value);
				Object.assign(slot, { value, error: undefined, at: now() });
				if (changed) notify(path);
				return value;
			},
			(error: unknown) => {
				// a failed revalidation keeps the page the reader has; a first load shows the error (a failed
				// prefetch does not: a click on the link loads the page as if it had never been asked)
				if (settle() && !slot.value && reading) {
					slot.error = error;
					notify(path);
				}
				throw error;
			},
		);
		slot.pending = pending;
		// the page on screen becomes the newest first, so adding this one cannot evict it
		if (pinned !== undefined) cache.get(pinned);
		cache.set(path, slot);
		for (const key of states.keys()) if (!cache.has(key)) states.delete(key);
		return pending;
	}

	const quiet = (p: Promise<unknown>) => void p.catch(() => undefined);

	return {
		/** Takes the boot script's first answer for `path` instead of asking again. */
		seed(path: string, answer: Promise<Answer>): void {
			if (!cache.has(path)) quiet(fetchInto(path, answer));
		},
		/** The page: from the cache at once (and revalidated in the background), else fetched. */
		load(path: string): Promise<Resolved> {
			pinned = path;
			const slot = cache.get(path);
			if (slot?.pending) return slot.pending;
			if (slot?.value) {
				quiet(fetchInto(path, request(path)));
				return Promise.resolve(slot.value);
			}
			return fetchInto(path, request(path));
		},
		/** Fetches a page the reader may open next, unless a fresh copy is cached or on its way; never rejects. */
		prefetch(path: string): Promise<void> {
			const slot = cache.peek(path);
			if (slot?.pending || (slot?.value && now() - slot.at < fresh)) return Promise.resolve();
			return fetchInto(path, request(path), false).then(
				() => undefined,
				() => undefined,
			);
		},
		/** The cached page, if any. */
		peek(path: string): Resolved | undefined {
			return cache.peek(path)?.value;
		},
		/** For useSyncExternalStore: a stable state object per path until it changes. */
		state(path: string): PageState {
			let state = states.get(path);
			if (!state) {
				const slot = cache.peek(path);
				state = slot?.value ? { status: 'ready', page: slot.value } : slot?.error ? { status: 'error', error: slot.error } : LOADING;
				states.set(path, state);
			}
			return state;
		},
		/** Fetches these cached pages again (all of them for 'all'); the changed ones notify. */
		invalidate(paths: readonly string[] | 'all'): void {
			const changed = paths === 'all' ? [...cache.keys()] : [...paths];
			// a base-scoped page changes with the collection entry it shows
			if (paths !== 'all') for (const key of cache.keys()) if (paths.includes(scopeOf(cache.peek(key)?.value)?.target ?? '')) changed.push(key);
			for (const path of new Set(changed)) {
				if (cache.has(path)) quiet(fetchInto(path, request(path)));
			}
		},
		/** Forgets a page whose first load failed, so the next load asks again. */
		retry(path: string): Promise<Resolved> {
			const slot = cache.peek(path);
			if (slot && !slot.value) {
				cache.delete(path);
				notify(path);
			}
			return this.load(path);
		},
		subscribe(listener: (path: string) => void): () => void {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}
