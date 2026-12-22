// The view of each resolved kind, loaded lazily. `redirect` has no view: the app navigates
// (src/app/app.tsx). Use lazyView, not React.lazy, so boot can start a view's chunk early (preloadView).
// Entry, listing and not found share one chunk (src/views/views.ts), which starts loading with the app,
// and with it, side by side, the markdown chunk: both in parallel with the boot script's first
// cms_resolve. `login-required` is the sign-in view (src/auth).
import { lazyView, type LazyView } from './lazy-view';
import type { ViewKind, ViewProps } from './types';

type Views = { [K in ViewKind]: LazyView<ViewProps<K>> };

const quiet = () => undefined;
// the entry view imports the markdown chunk too; asked here, it does not wait for the views' chunk
const chunk = (import('@/markdown/markdown').catch(quiet), import('./views'));
chunk.catch(quiet);

const signIn = lazyView(() => import('@/auth/sign-in-view'));

export const views: Views = {
	entry: lazyView(() => chunk.then((m) => ({ default: m.entry }))),
	listing: lazyView(() => chunk.then((m) => ({ default: m.listing }))),
	'not-found': lazyView(() => chunk.then((m) => ({ default: m.notFound }))),
	'login-required': signIn,
};

/** Starts loading the chunk of a kind's view (nothing for a kind without one); never rejects. */
export function preloadView(kind: unknown): void {
	const view = typeof kind === 'string' && Object.hasOwn(views, kind) ? views[kind as ViewKind] : undefined;
	void view?.preload().catch(() => undefined);
}

/** The site's logo for the header (src/components/site/site-logo.tsx), from the views' chunk. */
export const SiteLogo = lazyView(() => chunk.then((m) => ({ default: m.SiteLogo })));

/** The site's favicon (src/components/site/site-favicon.tsx), from the views' chunk. */
export const SiteFavicon = lazyView(() => chunk.then((m) => ({ default: m.SiteFavicon })));

/** The theme's custom fonts from the vault, signed (src/components/site/theme-fonts.tsx), from the views' chunk. */
export const ThemeFonts = lazyView(() => chunk.then((m) => ({ default: m.ThemeFonts })));
