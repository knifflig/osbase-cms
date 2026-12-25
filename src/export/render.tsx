// Renders the pages of a site to HTML snapshots, with the app's own views, head manager and messages
// (built with vite.export.config.ts into dist/export/render.js, outside the client bundle and its
// budgets; dist/export/publish.js, src/export/publish.ts, runs it in Node, the plugin may later run it in Obsidian). Anonymous reads
// only: a snapshot is what any reader may see. React 19's prerender (react-dom/static) waits for every
// Suspense boundary, so the HTML holds the page with its reads in. The views run against a DOM: the
// caller passes a Window (happy-dom in Node), set up here as the globals the app uses.
// The snapshot is for readers without JavaScript; in a browser the app renders the current page over it
// (src/app/reveal.ts). Images are published copies (src/media/copies.ts) whose names come from
// copyName; the caller writes the files of `media`, and puts each SVG of `svgs` in as a data: URL. With
// `images: 'alt'` (the machine version) each image is its alt text instead, and no file is listed.
// Own code: no upstream renderer knows the CMS's views; checked: Vite's SSR build (used here), React's
// prerender (used here) and hydration, which this app does not use (it would show the snapshot first).
import type { RenderConfig, Renderer, RenderOptions } from './snapshot';

export * from './files';
export { storageObject, svgDataUrl, SVG_MAX } from '@/media/sign';
export type { RenderConfig, Rendered, Renderer, RenderOptions } from './snapshot';

/** The names the app reads from the global scope, taken from `win` (Node has none of them, or its own navigator). */
const DOM_GLOBALS = ['window', 'self', 'document', 'location', 'history', 'navigator', 'localStorage', 'sessionStorage'];

/** Makes `win` the app's global window: its document, location and storage, and every DOM name Node lacks. */
export function installWindow(win: Window): void {
	const scope = globalThis as Record<string, unknown>;
	const define = (name: string) => Object.defineProperty(globalThis, name, { configurable: true, get: () => (win as unknown as Record<string, unknown>)[name] });
	for (const name of DOM_GLOBALS) define(name);
	for (const name of Object.getOwnPropertyNames(win)) if (!(name in scope)) define(name);
}

/**
 * The renderer of one site. `template` is the build's index.html with the site's <base href>; `origin` the
 * site's origin (`https://knifflig.github.io`). Fails when the CMS does not answer.
 */
export async function createRenderer(win: Window & { happyDOM?: { setURL(url: string): void } }, config: RenderConfig, template: string, origin: string, base: string, options: RenderOptions = {}): Promise<Renderer> {
	installWindow(win);
	// only now: the app's modules read the window when they load
	const { startRenderer } = await import('./snapshot');
	return startRenderer(win, config, template, origin, base, options);
}
