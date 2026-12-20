import "server-only";
import { query } from "@/lib/cms/cache";
import { routing } from "@/i18n/routing";
import { toParams } from "./paths";
import type { EntryFilter, EntryRow, MediaRow, SiteRow } from "./types";

// What pages ask the CMS. Every read goes through `query` (cached in server mode, lib/cms/cache.*.ts).
// Nothing here assumes more than the documented API (obsidian-supabase-cms, docs/schema.md).

export const siteRows = () => query("site");

/** The cms_site row of a language (titles fall back to the main language's in the CMS itself). */
export async function siteFor(lang: string): Promise<SiteRow> {
  const rows = await siteRows();
  const row = rows.find((r) => r.lang === lang) ?? rows.find((r) => r.main) ?? rows[0];
  if (!row) throw new Error("The CMS has no site row (cms_site): check CMS_SITE");
  return row;
}

export const paths = () => query("paths");
export const menu = (lang: string, key: string) => query("menu", lang, key);
export const resolve = (path: string) => query("resolve", path);
export const entries = (filter: EntryFilter) => query("entries", filter);
export const collection = (name: string, lang: string) => query("collection", name, lang);
export const redirects = () => query("redirects");
export const relationsTo = (target: string) => query("relationsTo", target);

/**
 * The cms_media rows of these files (cover, banner, avatar keys of the entries on a listing), images
 * with width and height. cms_resolve gives only the media of the page's own entry. URLs and empty
 * values are skipped; the keys are sorted, so the same set shares one cache entry.
 */
export async function mediaFor(keys: (string | null | undefined)[]): Promise<MediaRow[]> {
  const storageKeys = [...new Set(keys)].filter((k): k is string => !!k && !/^[a-z][a-z0-9+.-]*:/i.test(k));
  return storageKeys.length ? query("media", storageKeys.sort()) : [];
}

/** The link property that puts a post in a category (cms_relations.property, cms_entries.relations). */
export const CATEGORY = "category";

/** Newest first by date (entries without a date last), then by address. */
export function newestFirst(a: EntryRow, b: EntryRow): number {
  const time = (e: EntryRow) => (e.date ? Date.parse(e.date) : Number.NEGATIVE_INFINITY);
  return time(b) - time(a) || a.path.localeCompare(b.path);
}

/** The addresses an entry's link property points at (cms_entries.relations). */
export const linkedPaths = (entry: EntryRow, property: string): string[] =>
  (entry.relations?.[property] ?? []).flatMap((r) => (r.path ? [r.path] : []));

/**
 * The content entries in `lang` whose link properties point at `path` (an author's or a category's
 * posts, from cms_relations), newest first. Each page of a multipage post that links counts on its own;
 * its `post` and `post_title` name the post it belongs to.
 */
export async function postsLinkingTo(path: string, lang: string): Promise<EntryRow[]> {
  const sources = new Set((await relationsTo(path)).filter((r) => r.lang === lang).map((r) => r.source));
  if (!sources.size) return [];
  return (await entries({ area: "content", lang })).filter((e) => sources.has(e.path)).sort(newestFirst);
}

/**
 * The category entries (a collection's cms_entries) that at least one post of the content base `base`
 * in `lang` links to through its `category` property, in the collection's order (parents before their
 * children, siblings by position): the tabs of a blog overview.
 */
export async function categoriesWithPosts(base: string, lang: string): Promise<EntryRow[]> {
  const posts = await entries({ area: "content", base, lang });
  const used = new Set(posts.flatMap((p) => linkedPaths(p, CATEGORY)));
  if (!used.size) return [];
  const items = await entries({ area: "collection", lang });
  const byPath = new Map(items.map((e) => [e.path, e]));
  // the positions from the collection's root down to the entry, compared level by level
  const rank = (e: EntryRow): number[] => {
    const up = e.parent ? byPath.get(e.parent) : undefined;
    return [...(up && up !== e ? rank(up) : []), e.position ?? 0];
  };
  const order = (a: EntryRow, b: EntryRow) => {
    const [ra, rb] = [rank(a), rank(b)];
    for (let i = 0; i < Math.min(ra.length, rb.length); i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return ra.length - rb.length || a.path.localeCompare(b.path);
  };
  return items.filter((e) => used.has(e.path)).sort(order);
}

/**
 * Up to `n` posts to read next after `entry`: pages of the same content base and language, those sharing
 * a category with the entry's post first (most shared first), then the newest. Never the entry itself
 * nor any page of its own multipage post, and at most one page per post.
 */
export async function relatedPosts(entry: EntryRow, n: number): Promise<EntryRow[]> {
  if (n <= 0) return [];
  const postOf = (e: EntryRow) => e.post ?? e.path;
  const own = postOf(entry);
  const pages = await entries({ area: "content", base: entry.base, lang: entry.lang });
  // the categories of the whole post: a multipage post often sets them on its chapters
  const categories = new Set(
    [entry, ...pages.filter((p) => postOf(p) === own)].flatMap((p) => linkedPaths(p, CATEGORY)),
  );
  const shared = (e: EntryRow) => linkedPaths(e, CATEGORY).filter((c) => categories.has(c)).length;
  const candidates = pages
    .filter((p) => p.path !== entry.path && postOf(p) !== own)
    .map((p) => ({ p, shared: shared(p) }))
    .sort((a, b) => b.shared - a.shared || newestFirst(a.p, b.p));
  const seen = new Set<string>();
  const related: EntryRow[] = [];
  for (const { p } of candidates) {
    if (seen.has(postOf(p))) continue;
    seen.add(postOf(p));
    related.push(p);
    if (related.length === n) break;
  }
  return related;
}

/** The home page of a language: its own, else the main language's (cms_site.home_path). */
export async function homePath(lang: string): Promise<string> {
  return (await siteFor(lang)).home_path ?? `/${lang}`;
}

/**
 * The language addresses without a home page of their own, which the CMS sends to the main language's
 * home for now (302), as redirects for out/_redirects.
 */
export async function homeRedirects(): Promise<{ from_path: string; to_path: string; status: number }[]> {
  return (await siteRows())
    .filter((r) => r.home_path && r.home_path !== r.prefix)
    .map((r) => ({ from_path: r.prefix, to_path: r.home_path!, status: 302 }));
}

/**
 * Every address a static build writes: the CMS's entries and listings, old addresses that redirect,
 * and the address of each language's home (a redirect, or a generated home where the CMS has none).
 */
export async function staticParams(): Promise<{ locale: string; slug: string[] }[]> {
  const addresses = new Set<string>(routing.locales.map((l) => `/${l}`));
  for (const p of await paths()) addresses.add(p.path);
  for (const r of await redirects()) addresses.add(r.from_path);
  const params = [];
  for (const path of addresses) {
    const p = toParams(path, routing.locales);
    if (p) params.push(p);
  }
  return params;
}
