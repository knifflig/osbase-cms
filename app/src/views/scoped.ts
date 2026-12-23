// Resolves a base-scoped collection address (src/views/scope-path.ts) that cms_resolve did not know:
// src/cms/pages.ts asks here only after a not-found, so a real entry at the address always wins. Its own
// chunk beside the views: the first page never carries it.
import { cms } from '@/cms/client';
import type { Scope } from '@/cms/scope';
import type { Resolved } from '@/cms/schemas';
import { derived, entries, paths } from './data';
import { CATEGORY, newestFirst } from './queries';
import { matchScoped, postsLinking, scopedTranslations } from './scope-path';

/**
 * The collection entry at a base-scoped address, resolved at its own address and marked with its scope
 * (with its language versions under the same base); null when the address names no content base and
 * collection entry, or when none of the base's posts links to that entry as its category (an author, an
 * unused category).
 */
export async function resolveScoped(path: string, resolve: (path: string) => Promise<Resolved>): Promise<Resolved | null> {
	const rows = await paths();
	const sites = cms().shell().sites;
	const prefixOf = (lang: string) => sites.find((s) => s.lang === lang)?.prefix;
	const match = matchScoped(path, rows, prefixOf);
	if (!match) return null;
	const posts = await entries({ area: 'content', base: match.base, lang: match.lang });
	if (!postsLinking(posts, match.target, CATEGORY).length) return null;
	const page = await resolve(match.target);
	if (page.kind !== 'entry' || page.entry.area !== 'collection') return null;
	const translations = scopedTranslations(page.entry.translations, match.base, { lang: match.lang, path }, rows, prefixOf);
	const scope: Scope = { base: match.base, overview: match.overview, path, target: match.target, translations };
	return { ...page, scope } as Resolved;
}

/** The posts of a content base in the category `target`, newest first (the list of a base-scoped page). */
export const scopedPosts = (scope: Pick<Scope, 'base' | 'target'>, lang: string) =>
	derived(`scoped?${lang}\n${scope.base}\n${scope.target}`, async () => postsLinking(await entries({ area: 'content', base: scope.base, lang }), scope.target, CATEGORY).sort(newestFirst));
