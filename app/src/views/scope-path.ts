// Base-scoped collection addresses (pure; src/views/scoped.ts reads the rows). A content base's overview
// (`/en/recipes`) followed by a collection entry's address below its language prefix (`/categories/bread`,
// nested ones with the whole rest: `/categories/bread/sourdough`) is that entry with only the base's posts:
// `/en/recipes/categories/bread`. The app knows the bases' and the collections' addresses from cms_paths
// (cms_shell has no list of them; checked against cms.v5.sql), and which collections a base links to from
// its posts' link properties (cms_entries.relations).
import type { PathRow } from './rows';

type Row = Pick<PathRow, 'path' | 'kind' | 'area' | 'base' | 'lang'>;

export type ScopeMatch = {
	lang: string;
	/** the content base */
	base: string;
	/** its overview's address */
	overview: string;
	/** the collection of the entry */
	collection: string;
	/** the collection entry's own address */
	target: string;
};

/**
 * The base and collection entry an address names, or null: the longest content overview that is above
 * `path`, and a collection entry of the same language at the language prefix plus the rest of `path`.
 * Null for an address that is a page of its own (a real entry always wins) and for any unknown part.
 */
export function matchScoped(path: string, rows: readonly Row[], prefixOf: (lang: string) => string | undefined): ScopeMatch | null {
	if (rows.some((r) => r.path === path)) return null;
	let overview: Row | undefined;
	for (const r of rows) {
		if (r.kind === 'listing' && r.area === 'content' && path.startsWith(`${r.path}/`) && r.path.length > (overview?.path.length ?? -1)) overview = r;
	}
	if (!overview) return null;
	const prefix = prefixOf(overview.lang);
	if (prefix === undefined) return null;
	const target = `${prefix}${path.slice(overview.path.length)}`;
	const entry = rows.find((r) => r.path === target && r.kind === 'entry' && r.area === 'collection' && r.lang === overview.lang);
	if (!entry) return null;
	return { lang: overview.lang, base: overview.base, overview: overview.path, collection: entry.base, target };
}

type Linking = { relations: Partial<Record<string, readonly { path: string | null }[]>> | null };

/** The link properties through which `posts` point at any of the addresses `targets` (a collection's entries). */
export function linkProperties(posts: readonly Linking[], targets: ReadonlySet<string>): string[] {
	const found = new Set<string>();
	for (const post of posts) {
		for (const [property, items] of Object.entries(post.relations ?? {})) {
			if (items?.some((i) => i.path !== null && targets.has(i.path))) found.add(property);
		}
	}
	return [...found].sort();
}

/** The posts that point at `target` through any link property. */
export const postsLinking = <T extends Linking>(posts: readonly T[], target: string): T[] =>
	posts.filter((p) => Object.values(p.relations ?? {}).some((items) => !!items?.some((i) => i.path === target)));

/**
 * The address of a collection entry under a content base: the overview followed by the entry's address
 * below the language prefix (`/en/recipes` + `/en/categories/bread` → `/en/recipes/categories/bread`). An
 * address outside the prefix stays as it is.
 */
export function scopedAddress(overview: string, entryPath: string, prefix: string): string {
	if (prefix && !entryPath.startsWith(`${prefix}/`)) return entryPath;
	return `${overview}${entryPath.slice(prefix.length)}`;
}
