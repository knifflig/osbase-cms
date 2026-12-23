// The page cache's lookup for addresses cms_resolve does not know (src/cms/pages.ts `scoped`): a
// collection entry under a content base (`/en/recipes/categories/bread`) is resolved by
// src/views/scoped.ts, a chunk of the views loaded only for an address that has room for one. Wired here,
// in the app, so src/cms never imports the views.
import type { Resolved } from '@/cms/schemas';

/** Whether an address has room for a base, a collection and a slug (`/en/recipes/categories/bread`, or without a prefix). */
export const mayBeScoped = (path: string) => path.split('/').length >= 4;

/** A base-scoped page at `path`, or null; a short address never loads the views' resolver. */
export const scopedPage = (path: string, resolve: (path: string) => Promise<Resolved>): Promise<Resolved | null> =>
	mayBeScoped(path) ? import('@/views/scoped').then((m) => m.resolveScoped(path, resolve)) : Promise.resolve(null);
