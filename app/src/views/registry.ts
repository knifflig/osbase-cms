// The view of each resolved kind, loaded lazily (each its own chunk). The views package replaces the
// placeholders here with the real views (entry, listing, not found, sign-in) without touching the app
// shell. `redirect` has no view: the app navigates (src/app/app.tsx). Use lazyView, not React.lazy, so
// boot can start a view's chunk early (preloadView).
import { lazyView, type LazyView } from './lazy-view';
import type { ViewKind, ViewProps } from './types';

type Views = { [K in ViewKind]: LazyView<ViewProps<K>> };

const placeholder = lazyView(() => import('./placeholder'));
const signIn = lazyView(() => import('@/auth/sign-in-view'));

export const views: Views = {
	entry: placeholder,
	listing: placeholder,
	'not-found': placeholder,
	'login-required': signIn,
};

/** Starts loading the chunk of a kind's view (nothing for a kind without one); never rejects. */
export function preloadView(kind: unknown): void {
	const view = typeof kind === 'string' && Object.hasOwn(views, kind) ? views[kind as ViewKind] : undefined;
	void view?.preload().catch(() => undefined);
}
