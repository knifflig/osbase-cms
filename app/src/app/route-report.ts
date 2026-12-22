// The preview's route for its parent frame: inside a frame (Obsidian's preview tab), the app in preview
// mode posts its CMS address to the parent once at start and after every navigation,
// { type: 'osbase-cms:route', path }. The parent may be on another origin and cannot read the frame's
// address itself. Only the path is sent; never outside preview mode or outside a frame.
import type { Router } from '@/router/router';

export const ROUTE_MESSAGE = 'osbase-cms:route';

/** Starts reporting (a no-op unless `preview` and framed); returns the stop function. */
export function reportRoute(win: Window, router: Pick<Router, 'location' | 'subscribe'>, preview: boolean | undefined): () => void {
	if (!preview || win.parent === win) return () => undefined;
	let last: string | undefined;
	const post = () => {
		const { path } = router.location();
		if (path === last) return;
		last = path;
		win.parent.postMessage({ type: ROUTE_MESSAGE, path }, '*');
	};
	post();
	return router.subscribe(post);
}
