// The resolved pages (cms_resolve) the reader has seen or is likely to see next, in an in-memory LRU.
// - load(path): a cached page at once, revalidated in the background (stale-while-revalidate); a page
//   being fetched shares its request
// - prefetch(path): fetches a page that is not cached or is older than `fresh` (hover, focus, viewport)
// - invalidate(paths | 'all'): fetches those pages again (live updates, src/live); subscribers hear of
//   every page whose content changed
import type { Config } from '@/boot/config';
import type { Answer } from '@/boot/start';
import { Lru } from './lru';
import { bodyOf, rpc } from './rest';
import { parseAs, resolved, type Resolved } from './schemas';

type Slot = { value?: Resolved; error?: unknown; pending?: Promise<Resolved>; at: number };

export type PageState = { status: 'loading' } | { status: 'ready'; page: Resolved } | { status: 'error'; error: unknown };

const LOADING: PageState = { status: 'loading' };

export type Pages = ReturnType<typeof createPages>;

/** The answer of cms_resolve, validated. */
export function parseResolved(answer: Answer): Resolved {
	return parseAs('cms_resolve', resolved, bodyOf('cms_resolve', answer));
}

export function createPages(
	config: Config,
	{ max = 64, fresh = 30_000, now = Date.now, request = (path: string) => rpc(config, 'cms_resolve', { p_site: config.site, p_path: path }) } = {},
) {
	const cache = new Lru<string, Slot>(max);
	const states = new Map<string, PageState>();
	const listeners = new Set<(path: string) => void>();

	const notify = (path: string) => {
		states.delete(path);
		for (const listener of listeners) listener(path);
	};

	function fetchInto(path: string, answer: Promise<Answer>): Promise<Resolved> {
		const slot: Slot = cache.peek(path) ?? { at: 0 };
		const pending = answer.then(parseResolved).then(
			(value) => {
				const changed = JSON.stringify(value) !== JSON.stringify(slot.value);
				Object.assign(slot, { value, error: undefined, pending: undefined, at: now() });
				if (changed) notify(path);
				return value;
			},
			(error: unknown) => {
				slot.pending = undefined;
				// a failed revalidation keeps the page the reader has; a first load shows the error
				if (!slot.value) {
					slot.error = error;
					notify(path);
				}
				throw error;
			},
		);
		slot.pending = pending;
		cache.set(path, slot);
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
			const slot = cache.get(path);
			if (slot?.pending) return slot.pending;
			if (slot?.value) {
				quiet(fetchInto(path, request(path)));
				return Promise.resolve(slot.value);
			}
			return fetchInto(path, request(path));
		},
		/** Fetches a page the reader may open next, unless a fresh copy is cached or on its way. */
		prefetch(path: string): void {
			const slot = cache.peek(path);
			if (slot?.pending || (slot?.value && now() - slot.at < fresh)) return;
			quiet(fetchInto(path, request(path)));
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
			for (const path of paths === 'all' ? [...cache.keys()] : paths) {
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
