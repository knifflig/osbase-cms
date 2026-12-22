// Resolves a base-scoped collection address (src/views/scope-path.ts) that cms_resolve did not know:
// src/cms/pages.ts asks here only after a not-found, so a real entry at the address always wins. Its own
// chunk beside the views: the first page never carries it.
import { cms } from '@/cms/client';
import type { Scope } from '@/cms/scope';
import type { Resolved } from '@/cms/schemas';
import { derived, entries, paths } from './data';
import { newestFirst } from './queries';
import { linkProperties, matchScoped, postsLinking } from './scope-path';

/**
 * The collection entry at a base-scoped address, resolved at its own address and marked with its scope;
 * null when the address names no content base and collection entry, or when the base's posts link to no
 * entry of that collection.
 */
export async function resolveScoped(path: string, resolve: (path: string) => Promise<Resolved>): Promise<Resolved | null> {
	const rows = await paths();
	const sites = cms().shell().sites;
	const match = matchScoped(path, rows, (lang) => sites.find((s) => s.lang === lang)?.prefix);
	if (!match) return null;
	const [posts, page] = await Promise.all([entries({ area: 'content', base: match.base, lang: match.lang }), resolve(match.target)]);
	if (page.kind !== 'entry' || page.entry.area !== 'collection') return null;
	const collection = new Set(rows.filter((r) => r.kind === 'entry' && r.area === 'collection' && r.base === match.collection && r.lang === match.lang).map((r) => r.path));
	if (!linkProperties(posts, collection).length) return null;
	const scope: Scope = { base: match.base, overview: match.overview, path, target: match.target };
	return { ...page, scope } as Resolved;
}

/** The posts of a content base that link to `target`, newest first (the list of a base-scoped page). */
export const scopedPosts = (scope: Pick<Scope, 'base' | 'target'>, lang: string) =>
	derived(`scoped?${lang}\n${scope.base}\n${scope.target}`, async () => postsLinking(await entries({ area: 'content', base: scope.base, lang }), scope.target).sort(newestFirst));
