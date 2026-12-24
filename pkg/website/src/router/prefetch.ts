// Prefetching: a link's page is fetched when the pointer rests on it, it gets keyboard focus, or it is in
// the viewport while the browser is idle (not with Save-Data). Into the page cache (src/cms/pages.ts),
// so a click renders at once. Viewport prefetches run at most `concurrency` at a time and at most `limit`
// per page shown, so a long list of links cannot flood the Data API.
import type { Router } from './router';

type Options = {
	/** fetches the page of a CMS address (does nothing when it is cached and fresh); settles when done */
	prefetch: (path: string) => Promise<unknown>;
	/** links in the viewport too (default: unless the reader asked to save data) */
	viewport?: boolean;
	/** viewport prefetches at the same time */
	concurrency?: number;
	/** viewport prefetches per page shown */
	limit?: number;
};

export type Prefetcher = { observe(root?: ParentNode): void; stop(): void };

export function startPrefetch(
	win: Window,
	router: Router,
	{ prefetch, viewport = !(win.navigator as { connection?: { saveData?: boolean } }).connection?.saveData, concurrency = 2, limit = 12 }: Options,
): Prefetcher {
	const doc = win.document;
	const pathOf = (link: HTMLAnchorElement) => {
		if (!link.hasAttribute('href') || link.hasAttribute('download') || (link.target && link.target !== '_self')) return null;
		const path = router.toPath(new URL(link.href, doc.baseURI));
		return path === null || path === router.location().path ? null : path;
	};
	const onIntent = (event: Event) => {
		const link = (event.target as Element | null)?.closest?.('a');
		const path = link && pathOf(link);
		// a hint: a prefetch that fails anyway is no unhandled rejection; opening the page reads it again
		if (path) prefetch(path).catch(() => undefined);
	};
	doc.addEventListener('pointerover', onIntent, { passive: true });
	doc.addEventListener('focusin', onIntent);

	const idle = (fn: () => void) => (typeof win.requestIdleCallback === 'function' ? win.requestIdleCallback(fn, { timeout: 2000 }) : win.setTimeout(fn, 200));
	const seen = new WeakSet<Element>();
	const queue: string[] = [];
	let running = 0;
	let page = '';
	let started = 0;
	const pump = () => {
		for (let path; running < concurrency && (path = queue.shift()); ) {
			running++;
			const done = () => {
				running--;
				pump();
			};
			void prefetch(path).then(done, done);
		}
	};
	const fromViewport = (path: string) => {
		const now = router.location().path;
		if (now !== page) {
			// a new page: its own allowance, and the last page's links are no longer wanted
			page = now;
			started = 0;
			queue.length = 0;
		}
		if (started++ < limit) {
			queue.push(path);
			pump();
		}
	};
	const observer =
		viewport && 'IntersectionObserver' in win
			? new IntersectionObserver((entries) => {
					for (const entry of entries) {
						if (!entry.isIntersecting) continue;
						observer?.unobserve(entry.target);
						const path = pathOf(entry.target as HTMLAnchorElement);
						if (path) idle(() => fromViewport(path));
					}
				})
			: null;

	return {
		/** Watches the links now in the page (call after a page rendered); each link once. */
		observe(root: ParentNode = doc): void {
			if (!observer) return;
			idle(() => {
				for (const link of root.querySelectorAll('a[href]')) {
					if (seen.has(link)) continue;
					seen.add(link);
					observer.observe(link);
				}
			});
		},
		stop(): void {
			doc.removeEventListener('pointerover', onIntent);
			doc.removeEventListener('focusin', onIntent);
			observer?.disconnect();
		},
	};
}
