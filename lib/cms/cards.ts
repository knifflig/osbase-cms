import { CATEGORY, entries, mediaFor } from "./queries";
import type { EntryRow, MediaRow } from "./types";

/** What a card shows of a post, a page or a collection entry. */
export type Card = {
  path: string;
  title: string;
  description: string | null;
  date: string | null;
  /** the first category the entry links to, for the card's meta line */
  category: { title: string; path: string | null } | null;
  /** the multipage post a page belongs to (shown above a chapter's title) */
  postTitle: string | null;
  image: MediaRow | undefined;
  imageAlt: string;
};

/** Cards for entries, with their cover images looked up in one request (cms_media). */
export async function cardsFor(items: EntryRow[]): Promise<Card[]> {
  const media = new Map((await mediaFor(items.map((e) => e.cover ?? e.banner))).map((m) => [m.key, m]));
  return items.map((e) => {
    const key = e.cover ?? e.banner;
    const category = e.relations?.[CATEGORY]?.[0];
    return {
      path: e.path,
      title: e.title,
      description: e.description || e.excerpt || null,
      date: e.date,
      category: category ? { title: category.title, path: category.path } : null,
      postTitle: e.post && e.post !== e.path ? e.post_title : null,
      image: key ? media.get(key) : undefined,
      imageAlt: (e.cover ? e.cover_alt : e.banner_alt) ?? "",
    };
  });
}

/** A person a post names in its `authors` property, with the author entry's picture when it has one. */
export type Person = {
  title: string;
  path: string | null;
  image: MediaRow | undefined;
  description: string | null;
};

/** The entries a link property points at (e.g. a post's authors), with their covers as pictures. */
export async function linkedEntries(entry: EntryRow, property: string): Promise<Person[]> {
  const items = entry.relations?.[property] ?? [];
  if (!items.length) return [];
  const all = await entries({ area: "collection", lang: entry.lang });
  const byPath = new Map(all.map((e) => [e.path, e]));
  const targets = items.map((i) => ({ item: i, entry: i.path ? byPath.get(i.path) : undefined }));
  const media = new Map((await mediaFor(targets.map((t) => t.entry?.cover))).map((m) => [m.key, m]));
  return targets.map(({ item, entry: e }) => ({
    title: item.title,
    path: item.path,
    description: e?.description ?? null,
    image: e?.cover ? media.get(e.cover) : undefined,
  }));
}
