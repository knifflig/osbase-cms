// The background warm-up: once the first page's view has rendered and its own reads are in, while the browser is idle, the app reads the
// pages a reader is likely to open into the in-memory caches (the page's cms_resolve answer in
// src/cms/pages.ts, its view's chunk, and the view's other reads in src/views/data.ts), one or two at a
// time, so opening one later renders at once and complete instead of part after part; and their images
// (src/app/warm-images.ts). Nothing is stored (memory only, bounded by the caches' caps).
// - scope: in the preview (config.preview) every address of the site (cms_paths); on a public site only
//   the menus' targets
// - order: the pages the page on screen links to, then the menus of the page's language, then its
//   language's other pages, then the other languages
// - images, two at a time in their own queue, in this order: in the preview the page on screen's own
//   (the lazy ones below the fold), then the covers and cards' images of the pages it links to, then
//   those of the other pages, then the rest of their images; at most 400 images a visit (PREVIEW_IMAGES).
//   On a public site only the first 12 covers and cards' images of the menus' pages (PUBLIC_IMAGES). Images wait while the tab is hidden, and
//   are loaded again under the new URLs after a sign-in or sign-out
// - a navigation's own request goes first: nothing new starts while the page on screen is loading
// - stops with Save-Data or a 2G connection, and when stopped
// - shares requests with link prefetching (src/router/prefetch.ts): both go through pages.prefetch,
//   which asks once for a page that is cached and fresh or on its way
// Loaded as its own chunk after the first paint (src/app/app.tsx). Own code: nothing in the stack
// schedules reads in idle time; requestIdleCallback with a setTimeout fallback (WebKit has none).
import type { Cms } from '@/cms/client';
import type { Shell } from '@/cms/contract';
import { rememberShapes } from '@/cms/shapes';
import { homePath, langOf } from '@/cms/site';
import type { MediaRow } from '@/cms/schemas';
import { signer } from '@/media/signer';
import type { Router } from '@/router/router';
import { preloadView } from '@/views/registry';
import { estimateBytes, imageWarmer, loadImage, type ImageJob, type Limits } from './warm-images';

type Connection = { saveData?: boolean; effectiveType?: string };

/** Whether the reader's connection asks for no reads ahead: Save-Data, or 2G. */
export function slowConnection(nav: Pick<Navigator, never> & { connection?: Connection }): boolean {
	const c = nav.connection;
	return !!c && (!!c.saveData || c.effectiveType === '2g' || c.effectiveType === 'slow-2g');
}

/** The addresses to warm, in order, without `current` and duplicates, at most `max`. */
export function warmTargets({ shell, lang, current, rows, max }: { shell: Shell; lang: string; current: string; rows?: readonly { path: string; lang: string }[]; max: number }): string[] {
	const all = [...shell.menus.filter((m) => m.path).map((m) => ({ path: m.path as string, lang: m.lang })), ...(rows ?? [])];
	const ordered = [...all.filter((r) => r.lang === lang), ...all.filter((r) => r.lang !== lang)].map((r) => r.path);
	return [...new Set(ordered)].filter((p) => p !== current).slice(0, max);
}

/** `targets` with the pages in `first` (the ones the page on screen links to) ahead, in their order. */
export function linkedFirst(targets: readonly string[], first: ReadonlySet<string>): string[] {
	return [...targets.filter((p) => first.has(p)), ...targets.filter((p) => !first.has(p))];
}

/** The CMS addresses the links in `root` lead to, in document order. */
export function linkedPaths(root: ParentNode | null, toPath: (url: URL) => string | null): Set<string> {
	const found = new Set<string>();
	for (const a of root?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? []) {
		let url: URL;
		try {
			url = new URL(a.href);
		} catch {
			continue;
		}
		const path = toPath(url);
		if (path) found.add(path);
	}
	return found;
}

export type WarmUp = { stop(): void; done: Promise<void>; images?: () => Promise<void> };

type Options = {
	/** settles when the warm-up may begin (the first page has settled); default: at once */
	ready?: () => Promise<void>;
	/** the addresses in order */
	targets: () => Promise<string[]>;
	/** reads one page into the caches; may reject (ignored) */
	warm: (path: string) => Promise<unknown>;
	/** a navigation is loading: wait */
	busy: () => boolean;
	/** the connection asks for no reads ahead: stop */
	slow: () => boolean;
	/** runs `fn` when the browser is idle */
	idle: (fn: () => void) => void;
	/** waits `ms` (while busy) */
	wait?: (ms: number) => Promise<void>;
	concurrency?: number;
};

export function warmUp({ ready = () => Promise.resolve(), targets, warm, busy, slow, idle, wait = (ms) => new Promise((r) => setTimeout(r, ms)), concurrency = 2 }: Options): WarmUp {
	let stopped = false;
	const whenIdle = () => new Promise<void>((resolve) => idle(resolve));
	const run = async () => {
		await ready().catch(() => undefined);
		await whenIdle();
		if (stopped || slow()) return;
		const queue = await targets().catch(() => [] as string[]);
		const worker = async () => {
			while (!stopped && queue.length) {
				await whenIdle();
				while (!stopped && busy()) await wait(250);
				if (stopped || slow()) {
					stopped = true;
					return;
				}
				const path = queue.shift();
				if (path !== undefined) await warm(path).catch(() => undefined);
			}
		};
		await Promise.all(Array.from({ length: concurrency }, worker));
	};
	return {
		stop: () => {
			stopped = true;
		},
		done: run(),
	};
}

/** requestIdleCallback, else a short timeout (WebKit, iOS). */
export const idleCallback = (win: Window) => (fn: () => void) => {
	if (typeof win.requestIdleCallback === 'function') win.requestIdleCallback(() => fn(), { timeout: 2000 });
	else win.setTimeout(fn, 50);
};

/** At most this many pages warmed: the page cache holds a few more (src/app/init.ts pageCacheSize). */
export const PREVIEW_PAGES = 300;
export const PUBLIC_PAGES = 48;
/**
 * The images a visit loads ahead: the count is the cap; the bytes, counted by the safe estimate of a byte
 * per pixel (Storage does not tell the browser the size), only stop unusually large files. A photo of
 * 1600 × 1067 counts 1.7 MB and weighs about 0.2 MB, so a public visit's 12 images are about 2.4 MB.
 */
export const PREVIEW_IMAGES: Limits = { count: 400, bytes: 700_000_000 };
/** A public site's readers pay for their data: only the first 12 covers and card images of the menus' pages. */
export const PUBLIC_IMAGES: Limits = { count: 12, bytes: 24_000_000 };

/**
 * The URL the view renders for `row`: the app's one signer, so the same one; null when it cannot load.
 * Never one with less than a minute left (signer.fresh waits for the new signature).
 */
export function signedUrl(row: MediaRow): Promise<string | null> {
	const s = signer();
	return new Promise((resolve) => {
		let unsubscribe = () => {};
		const check = () => {
			const url = s.fresh(row.key);
			if (url === undefined) return false;
			unsubscribe();
			resolve(url);
			return true;
		};
		if (check()) return;
		unsubscribe = s.subscribe(() => void check());
		s.request([row]);
	});
}

/** Image jobs of these rows at `tier`; each asks for its URL when it starts. */
export function imageJobs(rows: readonly MediaRow[], tier: number, url: (row: MediaRow) => Promise<string | null> = signedUrl): ImageJob[] {
	return rows.map((row) => ({ key: row.key, tier, url: () => url(row), estimate: estimateBytes(row) }));
}

const loadViews = () => import('@/views/views');

/** Starts the warm-up of this site (the app calls it once the first page's view has committed). */
export function warmUpSite(cms: Cms, router: Router, win: Window = window): WarmUp {
	// the views' chunk is in by the time the first page has rendered; asked only from then on
	let loaded: ReturnType<typeof loadViews> | undefined;
	const views = () => (loaded ??= loadViews());
	const preview = !!cms.config.preview;
	const slow = () => slowConnection(win.navigator as Navigator & { connection?: Connection });
	const busy = () => cms.pages.state(router.location().path).status === 'loading';
	const idle = idleCallback(win);
	// images also wait while the tab is hidden
	const images = imageWarmer({ load: (url) => loadImage(url, win), idle, busy: () => busy() || win.document.hidden, slow, limits: preview ? PREVIEW_IMAGES : PUBLIC_IMAGES });
	// every file handed to the queue, by tier, to hand them in again under a new reader's URLs
	const given: { rows: readonly MediaRow[]; tier: number }[] = [];
	// a page's files are signed in one batch (one request) as they join the queue
	const add = (rows: readonly MediaRow[], tier: number) => {
		if (!rows.length || !images.open()) return;
		given.push({ rows, tier });
		signer().request(rows);
		images.add(imageJobs(rows, tier));
	};
	// a sign-in or sign-out (clearSignedMedia) changes every URL: the files are loaded again under the new ones
	const offClear = signer().onClear(() => {
		images.reset();
		for (const { rows, tier } of given.splice(0)) add(rows, tier);
	});
	// the pages the page on screen links to (its <main>), known once the targets are worked out
	let linked = new Set<string>();
	const pages = warmUp({
		// nothing before the first page has rendered and its own reads are in (data.ts quiet), and the browser is idle
		ready: async () => {
			await new Promise<void>((resolve) => idle(resolve));
			await (await views()).quiet();
		},
		slow,
		busy,
		idle,
		targets: async () => {
			const shell = cms.shell();
			const current = router.location().path;
			const lang = langOf(shell, current);
			linked = linkedPaths(win.document.querySelector('main'), router.toPath);
			if (preview) {
				// the page on screen's own images first (its reads are in: data.ts is quiet)
				const page = cms.pages.peek(current);
				if (page) {
					const own = await (await views()).warmPage(page, page.kind === 'entry' && current === homePath(shell, page.entry.lang));
					add([...own.other, ...own.covers], 0);
				}
			}
			if (!preview) return linkedFirst(warmTargets({ shell, lang, current, max: PUBLIC_PAGES }), linked);
			const rows = await (await views()).paths();
			rememberShapes(rows);
			return linkedFirst(warmTargets({ shell, lang, current, rows, max: PREVIEW_PAGES }), linked);
		},
		warm: async (path) => {
			await cms.pages.prefetch(path);
			const page = cms.pages.peek(path);
			if (!page) return;
			const m = await views();
			preloadView(page.kind);
			const shell = cms.shell();
			const found = await m.warmPage(page, page.kind === 'entry' && path === homePath(shell, page.entry.lang));
			add(found.covers, linked.has(path) ? 1 : 2);
			if (preview) add(found.other, 3);
		},
	});
	return {
		stop: () => {
			pages.stop();
			images.stop();
			offClear();
		},
		done: pages.done,
		images: async () => {
			await pages.done;
			await images.settled();
		},
	};
}
