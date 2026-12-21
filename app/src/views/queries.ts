// What the views work out from CMS rows, ported from the starter's docs/lib/cms/queries.ts,
// docs/lib/cms/paths.ts and docs/components/site/docs-sidebar.tsx. Pure: the rows come from data.ts.
import type { ListEntry } from './rows';

/** The link property that puts a post in a category (cms_relations.property, cms_entries.relations). */
export const CATEGORY = 'category';

/** Newest first by date (entries without a date last), then by address. */
export function newestFirst(a: Pick<ListEntry, 'date' | 'path'>, b: Pick<ListEntry, 'date' | 'path'>): number {
	const time = (e: Pick<ListEntry, 'date'>) => (e.date ? Date.parse(e.date) : Number.NEGATIVE_INFINITY);
	return time(b) - time(a) || a.path.localeCompare(b.path);
}

/** The addresses an entry's link property points at (cms_entries.relations). */
export const linkedPaths = (entry: Pick<ListEntry, 'relations'>, property: string): string[] =>
	(entry.relations?.[property] ?? []).flatMap((r) => (r.path ? [r.path] : []));

/**
 * The category entries (`items`: the collections' entries of the language) that at least one of `posts`
 * links to through its `category` property, in the collection's order (parents before their children,
 * siblings by position): the tabs of a blog overview.
 */
export function categoriesWithPosts(posts: readonly ListEntry[], items: readonly ListEntry[]): ListEntry[] {
	const used = new Set(posts.flatMap((p) => linkedPaths(p, CATEGORY)));
	if (!used.size) return [];
	const byPath = new Map(items.map((e) => [e.path, e]));
	// the positions from the collection's root down to the entry, compared level by level
	const rank = (e: ListEntry, seen = new Set<string>()): number[] => {
		const up = e.parent ? byPath.get(e.parent) : undefined;
		seen.add(e.path);
		return [...(up && !seen.has(up.path) ? rank(up, seen) : []), e.position ?? 0];
	};
	const order = (a: ListEntry, b: ListEntry) => {
		const [ra, rb] = [rank(a), rank(b)];
		for (let i = 0; i < Math.min(ra.length, rb.length); i++) if (ra[i] !== rb[i]) return (ra[i] ?? 0) - (rb[i] ?? 0);
		return ra.length - rb.length || a.path.localeCompare(b.path);
	};
	return items.filter((e) => used.has(e.path)).sort(order);
}

/**
 * Up to `n` posts to read next after `entry` (`pages`: the entries of its content base and language):
 * those sharing a category with the entry's post first (most shared first), then the newest. Never the
 * entry itself nor any page of its own multipage post, and at most one page per post.
 */
export function relatedPosts(entry: ListEntry, pages: readonly ListEntry[], n: number): ListEntry[] {
	if (n <= 0) return [];
	const postOf = (e: ListEntry) => e.post ?? e.path;
	const own = postOf(entry);
	// the categories of the whole post: a multipage post often sets them on its chapters
	const categories = new Set([entry, ...pages.filter((p) => postOf(p) === own)].flatMap((p) => linkedPaths(p, CATEGORY)));
	const shared = (e: ListEntry) => linkedPaths(e, CATEGORY).filter((c) => categories.has(c)).length;
	const candidates = pages
		.filter((p) => p.path !== entry.path && postOf(p) !== own)
		.map((p) => ({ p, shared: shared(p) }))
		.sort((a, b) => b.shared - a.shared || newestFirst(a.p, b.p));
	const seen = new Set<string>();
	const related: ListEntry[] = [];
	for (const { p } of candidates) {
		if (seen.has(postOf(p))) continue;
		seen.add(postOf(p));
		related.push(p);
		if (related.length === n) break;
	}
	return related;
}

export type TreeNode = { entry: ListEntry; children: TreeNode[] };

/** The pages of a multipage post as a tree in reading order, or null for a single post. */
export function postTree(post: string, pages: readonly ListEntry[]): TreeNode[] | null {
	if (pages.length < 2) return null;
	const byParent = new Map<string | null, ListEntry[]>();
	for (const p of pages) {
		const parent = p.path === post ? null : (p.parent ?? post);
		byParent.set(parent, [...(byParent.get(parent) ?? []), p]);
	}
	const build = (parent: string | null, seen: Set<string>): TreeNode[] =>
		(byParent.get(parent) ?? [])
			.filter((entry) => !seen.has(entry.path))
			.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
			.map((entry) => ({ entry, children: build(entry.path, new Set([...seen, entry.path])) }));
	return build(null, new Set());
}

/** A listing's title from the CMS settings; the CMS's fallback, the bare base name, capitalised. */
export function listingTitle({ title, base }: { title: string | null; base: string }): string {
	return !title || title === base ? base.charAt(0).toUpperCase() + base.slice(1) : title;
}

/** A property name as a label: `reading-list` → "Reading list". */
export function sentenceCase(key: string): string {
	const words = key.replace(/[-_]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The storage keys among cover, banner and avatar values: URLs and empty values are left out. */
export function storageKeys(keys: readonly (string | null | undefined)[]): string[] {
	return [...new Set(keys)].filter((k): k is string => !!k && !/^[a-z][a-z0-9+.-]*:/i.test(k)).sort();
}
