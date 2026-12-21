// Prefetching: a link's page is fetched when the pointer rests on it, it gets keyboard focus, or it is in
// the viewport while the browser is idle (not with Save-Data). Into the page cache (src/cms/pages.ts),
// so a click renders at once.
import type { Router } from './router';

type Options = {
	/** fetches the page of a CMS address (does nothing when it is cached and fresh) */
	prefetch: (path: string) => void;
	/** links in the viewport too (default: unless the reader asked to save data) */
	viewport?: boolean;
};

export function startPrefetch(win: Window, router: Router, { prefetch, viewport = !(win.navigator as { connection?: { saveData?: boolean } }).connection?.saveData }: Options) {
	const doc = win.document;
	const pathOf = (link: HTMLAnchorElement) => {
		if (!link.hasAttribute('href') || link.hasAttribute('download') || (link.target && link.target !== '_self')) return null;
		const path = router.toPath(new URL(link.href, doc.baseURI));
		return path === null || path === router.location().path ? null : path;
	};
	const onIntent = (event: Event) => {
		const link = (event.target as Element | null)?.closest?.('a');
		const path = link && pathOf(link);
		if (path) prefetch(path);
	};
	doc.addEventListener('pointerover', onIntent, { passive: true });
	doc.addEventListener('focusin', onIntent);

	const idle = (fn: () => void) => (typeof win.requestIdleCallback === 'function' ? win.requestIdleCallback(fn, { timeout: 2000 }) : win.setTimeout(fn, 200));
	const seen = new WeakSet<Element>();
	const observer =
		viewport && 'IntersectionObserver' in win
			? new IntersectionObserver((entries) => {
					for (const entry of entries) {
						if (!entry.isIntersecting) continue;
						observer?.unobserve(entry.target);
						const path = pathOf(entry.target as HTMLAnchorElement);
						if (path) idle(() => prefetch(path));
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
