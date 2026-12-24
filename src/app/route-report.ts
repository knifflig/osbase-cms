// The preview's route for its parent frame: inside a frame (Obsidian's preview tab), the app in preview
// mode posts its CMS address and the document's title to the parent, { type: 'osbase-cms:route', path,
// title }: once at start, after every navigation and whenever the title changes (the head manager sets
// it once the page is in). The parent may be on another origin and cannot read the frame's address
// itself. Never outside preview mode or outside a frame.
import type { Router } from '@/router/router';

export const ROUTE_MESSAGE = 'osbase-cms:route';

/** Starts reporting (a no-op unless `preview` and framed); returns the stop function. */
export function reportRoute(win: Window, router: Pick<Router, 'location' | 'subscribe'>, preview: boolean | undefined): () => void {
	if (!preview || win.parent === win) return () => undefined;
	const doc = win.document;
	let last = '';
	const post = () => {
		const { path } = router.location();
		const title = doc.title;
		const key = `${path}\n${title}`;
		if (key === last) return;
		last = key;
		win.parent.postMessage({ type: ROUTE_MESSAGE, path, title }, '*');
	};
	post();
	const stop = router.subscribe(post);
	const titles = new MutationObserver(post);
	titles.observe(doc.head, { childList: true, subtree: true, characterData: true });
	return () => {
		stop();
		titles.disconnect();
	};
}
