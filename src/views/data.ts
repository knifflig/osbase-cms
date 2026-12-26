// The CMS reads the views need besides cms_resolve (the starter's lib/cms/queries.ts and
// supabase.ts read them on the server; here the browser reads the same views with plain fetch, through
// src/cms/rest.ts, so a signed-in reader's token counts). Each answer is one promise, kept in memory for
// this visit (privacy: nothing is stored), so use() gets the same promise on every render and pages that
// share a query (a blog's posts) ask once. Stale while revalidating: an answer older than FRESH is asked
// again on the next navigation that uses it (or at once after clearQueries), and the settled promise
// stays until the new one has settled; then the components that read it (useQuery) render again, with no
// suspending in between.
import { vaultFilter } from '@/cms/naming';
import { use, useSyncExternalStore } from 'react';
import { cms } from '@/cms/client';
import { bodyOf, select } from '@/cms/rest';
import { onListingChange } from '@/live/bus';
import { entryRow, mediaRow, parseRows, type MediaRow } from '@/cms/schemas';
import { newestFirst } from './queries';
import { LIST_COLUMNS, pathRow, relationRow, withoutBody, type ListEntry, type PathRow, type RelationRow } from './rows';

type Slot = { promise: Promise<unknown>; at: number; nav: unknown; refreshing?: boolean; forced?: boolean };
type Tracked<T> = Promise<T> & { status?: 'pending' | 'fulfilled' | 'rejected'; value?: T; reason?: unknown };

const FRESH = 60_000;
// room for the reads of the pages the background warm-up reads ahead (src/app/warm-up.ts)
const MAX = 1000;
const cache = new Map<string, Slot>();
const listeners = new Set<() => void>();
let version = 0;

const notify = () => {
	version++;
	for (const listener of listeners) listener();
};

// live updates (src/live/realtime.ts) name the content bases that changed: listings, cards and every
// other list read here may show them, so all answers revalidate
onListingChange(() => clearQueries());

/** Marks a promise's outcome the way React's use() reads it, so a settled answer never suspends. */
function track<T>(promise: Promise<T>): Promise<T> {
	const p = promise as Tracked<T>;
	p.status = 'pending';
	// block bodies: returning p itself would make the handler's promise adopt (and re-raise) its outcome
	p.then(
		(value) => {
			p.status = 'fulfilled';
			p.value = value;
		},
		(reason: unknown) => {
			p.status = 'rejected';
			p.reason = reason;
		},
	);
	return p;
}

// one promise each for empty answers: use() needs the same promise on every render
const NO_ENTRIES: Promise<ListEntry[]> = track(Promise.resolve([]));
const NO_MEDIA: Promise<Map<string, MediaRow>> = track(Promise.resolve(new Map<string, MediaRow>()));
export { NO_ENTRIES };

/** This history entry (the router keeps a key in history.state): answers revalidate across navigations. */
const navigation = (): unknown => (window.history.state as { key?: unknown } | null)?.key;

/**
 * Asks every answer again (the content or the reader changed): the components that read one render
 * again and revalidate it in the background; each answer stays until its new one is in.
 */
export function clearQueries(): void {
	for (const slot of cache.values()) slot.forced = true;
	notify();
}

/** Settles once no read is on its way (the warm-up waits for the first page's reads). */
export async function quiet(): Promise<void> {
	for (;;) {
		const open = [...cache.values()].map((slot) => slot.promise as Tracked<unknown>).filter((p) => p.status === 'pending');
		if (!open.length) return;
		await Promise.allSettled(open);
	}
}

/** Whether a read is on its way (a published page waits until none is: src/app/reveal.ts). */
export function reading(): boolean {
	return [...cache.values()].some((slot) => (slot.promise as Tracked<unknown>).status === 'pending');
}

/** Forgets every answer at once (tests). */
export function resetQueries(): void {
	cache.clear();
}


function cached<T>(key: string, run: () => Promise<T>): Promise<T> {
	const now = Date.now();
	const nav = navigation();
	const slot = cache.get(key);
	if (!slot) {
		const promise = track(run());
		// a failed first read is not kept: the next render asks again
		promise.catch(() => {
			if (cache.get(key)?.promise === promise) cache.delete(key);
		});
		cache.set(key, { promise, at: now, nav });
		if (cache.size > MAX) cache.delete(cache.keys().next().value as string);
		return promise;
	}
	// least recently used goes first: a read asked again becomes the newest, so the warm-up's reads never
	// push out those of the page on screen
	cache.delete(key);
	cache.set(key, slot);
	const stale = slot.forced || (now - slot.at >= FRESH && slot.nav !== nav);
	slot.nav = nav;
	if (stale && !slot.refreshing) {
		slot.refreshing = true;
		slot.forced = false;
		const next = track(run());
		next.then(
			() => {
				cache.set(key, { promise: next, at: Date.now(), nav });
				notify();
			},
			// a failed revalidation keeps the answer the reader has
			() => {
				slot.refreshing = false;
			},
		);
	}
	return slot.promise as Promise<T>;
}

/**
 * use() for an answer of this module: renders again when a revalidated answer replaces it. Takes the
 * read, not its promise, and is not compiled ('use no memo'): the React Compiler keeps a call with
 * unchanged arguments, which would keep the old answer; here the read is asked on every render.
 */
export function useQuery<T>(read: () => Promise<T>): T {
	'use no memo';
	useSyncExternalStore(subscribe, getVersion, getVersion);
	return use(read());
}
const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};
const getVersion = () => version;

/** A PostgREST filter value: eq.<value>, or is.null. */
const eq = (value: string | number | null) => (value === null ? 'is.null' : `eq.${encodeURIComponent(String(value))}`);
/** A PostgREST in.(…) list, each value quoted (keys and paths have dots, slashes and commas). */
export const inList = (values: readonly string[]) => `in.(${values.map((v) => encodeURIComponent(`"${v.replace(/["\\]/g, '\\$&')}"`)).join(',')})`;

async function read<T>(view: string, schema: Parameters<typeof parseRows<T>>[1], query: string, adapt = (rows: unknown) => rows): Promise<T[]> {
	const { config } = cms();
	const answer = await select(config, view, `${vaultFilter(config)}&${query}`);
	return parseRows(view, schema, adapt(bodyOf(view, answer)));
}

export type EntryFilter = Partial<Record<'area' | 'base' | 'lang' | 'post' | 'parent' | 'depth', string | number | null>>;

/** cms_entries without bodies, by column values, in the CMS's order (position). */
export function entries(filter: EntryFilter): Promise<ListEntry[]> {
	const where = Object.entries(filter)
		.filter(([, v]) => v !== undefined)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([k, v]) => `${k}=${eq(v)}`)
		.join('&');
	return cached(`entries?${where}`, () => read('cms_entries', entryRow, `select=${LIST_COLUMNS}&${where}&order=position`, withoutBody));
}

/** cms_entries at these addresses (titles of the previous and next page). */
export function entriesAt(paths: readonly string[]): Promise<ListEntry[]> {
	const list = [...new Set(paths)].sort();
	if (!list.length) return NO_ENTRIES;
	return cached(`entriesAt?${list.join('\n')}`, () => read('cms_entries', entryRow, `select=${LIST_COLUMNS}&path=${inList(list)}`, withoutBody));
}

/** Every public address of the site (cms_paths). */
export function paths(): Promise<PathRow[]> {
	return cached('paths', () => read('cms_paths', pathRow, 'order=path'));
}

/** The link properties that point at `target` (cms_relations). */
export function relationsTo(target: string): Promise<RelationRow[]> {
	return cached(`relationsTo?${target}`, () => read('cms_relations', relationRow, `target=${eq(target)}&order=position`));
}

// keys per cms_media request: `key=in.(…)` goes into the URL, and keys are long
const MEDIA_CHUNK = 40;

/** The cms_media rows of these storage keys (see queries.ts storageKeys), by key. */
export function mediaFor(keys: readonly string[]): Promise<Map<string, MediaRow>> {
	const list = [...new Set(keys)].sort();
	if (!list.length) return NO_MEDIA;
	return cached(`media?${list.join('\n')}`, async () => {
		const chunks: string[][] = [];
		for (let i = 0; i < list.length; i += MEDIA_CHUNK) chunks.push(list.slice(i, i + MEDIA_CHUNK));
		const rows = await Promise.all(chunks.map((k) => read('cms_media', mediaRow, `key=${inList(k)}`)));
		return new Map(rows.flat().map((m) => [m.key, m]));
	});
}

/**
 * The site's file with this name (case as written), for `<img src="hero-card.svg">` in a note's HTML
 * whose page has no row of that name (src/markdown/html.ts); undefined when the reader may not see it.
 */
export function mediaNamed(name: string): Promise<MediaRow | undefined> {
	return cached(`mediaNamed?${name}`, async () => (await read('cms_media', mediaRow, `name=${eq(name)}&order=key&limit=1`))[0]);
}

/** The content entries in `lang` whose link properties point at `path`, newest first. */
export function postsLinkingTo(path: string, lang: string): Promise<ListEntry[]> {
	return cached(`postsLinkingTo?${lang}\n${path}`, async () => {
		const sources = new Set((await relationsTo(path)).filter((r) => r.lang === lang).map((r) => r.source));
		if (!sources.size) return [];
		return (await entries({ area: 'content', lang })).filter((e) => sources.has(e.path)).sort(newestFirst);
	});
}

/**
 * A derived answer (worked out from other reads), kept like a read so use() gets one promise per key.
 * `key` must name everything `run` depends on.
 */
export function derived<T>(key: string, run: () => Promise<T>): Promise<T> {
	return cached(`derived?${key}`, run);
}
