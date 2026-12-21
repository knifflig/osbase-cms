// The view of each resolved kind, loaded lazily (each its own chunk). The views package replaces the
// placeholders here with the real views (entry, listing, not found, sign-in) without touching the app
// shell. `redirect` has no view: the app navigates (src/app/page.tsx).
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ViewKind, ViewProps } from './types';

type Views = { [K in ViewKind]: LazyExoticComponent<ComponentType<ViewProps<K>>> };

const placeholder = lazy(() => import('./placeholder'));

export const views: Views = {
	entry: placeholder,
	listing: placeholder,
	'not-found': placeholder,
	'login-required': placeholder,
};
