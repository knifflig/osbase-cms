// The background warm-up: once the first page's view has rendered and its own reads are in, while the browser is idle, the app reads the
// pages a reader is likely to open into the in-memory caches (the page's cms_resolve answer in
// src/cms/pages.ts, its view's chunk, and the view's other reads in src/views/data.ts), one or two at a
// time, so opening one later renders at once and complete instead of part after part. Images are neither
// loaded nor signed. Nothing is stored (memory only, bounded by the caches' caps).
// - scope: in the preview (config.preview) every address of the site (cms_paths); on a public site only
//   the menus' targets
// - order: the menus of the page's language, then its language's other pages, then the other languages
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
import type { Router } from '@/router/router';
import { preloadView } from '@/views/registry';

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

export type WarmUp = { stop(): void; done: Promise<void> };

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

const loadViews = () => import('@/views/views');

/** Starts the warm-up of this site (the app calls it once the first page's view has committed). */
export function warmUpSite(cms: Cms, router: Router, win: Window = window): WarmUp {
	// the views' chunk is in by the time the first page has rendered; asked only from then on
	let loaded: ReturnType<typeof loadViews> | undefined;
	const views = () => (loaded ??= loadViews());
	return warmUp({
		// nothing before the first page has rendered and its own reads are in (data.ts quiet), and the browser is idle
		ready: async () => {
			await new Promise<void>((resolve) => idleCallback(win)(resolve));
			await (await views()).quiet();
		},
		slow: () => slowConnection(win.navigator as Navigator & { connection?: Connection }),
		busy: () => cms.pages.state(router.location().path).status === 'loading',
		idle: idleCallback(win),
		targets: async () => {
			const shell = cms.shell();
			const current = router.location().path;
			const lang = langOf(shell, current);
			if (!cms.config.preview) return warmTargets({ shell, lang, current, max: PUBLIC_PAGES });
			const rows = await (await views()).paths();
			rememberShapes(rows);
			return warmTargets({ shell, lang, current, rows, max: PREVIEW_PAGES });
		},
		warm: async (path) => {
			await cms.pages.prefetch(path);
			const page = cms.pages.peek(path);
			if (!page) return;
			const m = await views();
			preloadView(page.kind);
			const shell = cms.shell();
			await m.warmPage(page, page.kind === 'entry' && path === homePath(shell, page.entry.lang));
		},
	});
}
