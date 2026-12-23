// React.lazy with the loader kept as preload(): src/app/init.ts starts the chunk of the first page's view
// as soon as cms_resolve has answered, in parallel with the shell, instead of when the view first renders.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export type Preload = { preload: () => Promise<unknown> };
export type LazyView<P> = LazyExoticComponent<ComponentType<P>> & Preload;

/** What React.lazy accepts, read from its own signature (so this file needs no `any` of its own). */
type Lazyable = Awaited<ReturnType<Parameters<typeof lazy>[0]>>['default'];

export function lazyView<T extends Lazyable>(load: () => Promise<{ default: T }>): LazyExoticComponent<T> & Preload {
	return Object.assign(lazy(load), { preload: load });
}
