// The shape of a page before its view can render (the skeleton the main area shows meanwhile): from its
// resolved answer when that is in, else from its row in cms_paths when the warm-up has read them
// (src/app/warm-up.ts), else unknown.
import type { Resolved } from './schemas';

export type Shape = 'post' | 'book' | 'page' | 'collection' | 'listing' | 'generic';

const known = new Map<string, Shape>();

const byArea = (area: string): Shape => (area === 'content' ? 'post' : area === 'collection' ? 'collection' : 'page');

/** Notes the shapes of addresses from cms_paths rows. */
export function rememberShapes(rows: readonly { path: string; kind: string; area: string }[]): void {
	for (const row of rows) known.set(row.path, row.kind === 'listing' ? 'listing' : byArea(row.area));
}

/** A page's shape: from its answer, else from cms_paths, else generic. */
export function shapeOf(path: string, page?: Resolved | null): Shape {
	if (page?.kind === 'listing') return 'listing';
	if (page?.kind === 'entry') {
		const e = page.entry;
		if (e.area === 'content' && ((!!e.post && e.post !== e.path) || !!e.next || !!e.prev)) return 'book';
		return byArea(e.area);
	}
	return page ? 'generic' : (known.get(path) ?? 'generic');
}

/** Forgets every shape (tests). */
export function forgetShapes(): void {
	known.clear();
}
