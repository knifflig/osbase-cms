import { z } from "zod";

// The rows of the CMS read API that this site uses, API version 2.x (obsidian-supabase-cms: the
// `cms_api_version()` contract, supabase/types.ts). Parsed at the boundary: when the API changes, the
// build fails here with the field's name. Unknown columns pass through.

/** The API MAJOR version this site is written for; lib/cms/languages.ts checks it at build time. */
export const CMS_API_MAJOR = 2;

const text = z.string().nullable();
const num = z.number().nullable();

export const siteRow = z.looseObject({
  lang: z.string(),
  name: text,
  position: z.number(),
  main: z.boolean(),
  // how the language's addresses start: "/de", or "" for the main language with `languagePrefix: others`
  prefix: z.string(),
  title: text,
  description: text,
  url: text,
  links: z.array(z.string()).nullable(),
  // the favicon: a cms_media key (an image file), a URL, an emoji or a Lucide icon name
  favicon: text,
  // the logo: a cms_media key; its alternative text and name; `logo_wordmark`: the logo shows the name,
  // so the site title next to it is hidden
  logo: text,
  logo_alt: text,
  logo_name: text,
  logo_wordmark: z.boolean().nullable(),
  cover: text,
  cover_alt: text,
  // the language's home page, else the main language's; null when the reader may read neither
  home_path: text,
});
export type SiteRow = z.infer<typeof siteRow>;

export const pathRow = z.looseObject({
  lang: z.string(),
  path: z.string(),
  kind: z.enum(["entry", "listing"]),
  area: z.string(),
  base: z.string(),
  access: z.string(),
  // an entry's own; a listing's from the CMS settings (else the base or collection name)
  title: text,
  description: text,
});
export type PathRow = z.infer<typeof pathRow>;

const relation = z.looseObject({ path: text, slug: z.string(), title: z.string() });

export const entryRow = z.looseObject({
  area: z.enum(["page", "content", "collection"]),
  base: z.string(),
  lang: z.string(),
  slug: z.string(),
  path: z.string(),
  title: z.string(),
  meta_title: text,
  description: text,
  excerpt: text,
  date: text,
  // set by the CMS since API 2.1 (the note's first sync); older CMS versions do not have it
  created: text.optional(),
  updated: text,
  published: z.boolean(),
  featured: z.boolean().nullable(),
  noindex: z.boolean().nullable(),
  canonical: text,
  order: num,
  position: num,
  depth: num,
  tags: z.array(z.string()).nullable(),
  cover: text,
  cover_alt: text,
  banner: text,
  banner_alt: text,
  og_image: text,
  icon: text,
  parent: text,
  prev: text,
  next: text,
  post: text,
  post_title: text,
  same: z.array(z.string()).nullable(),
  relations: z.record(z.string(), z.array(relation)).nullable(),
  translations: z.record(z.string(), z.string()).nullable(),
  body: text,
  data: z.record(z.string(), z.unknown()).nullable(),
  word_count: num,
  reading_time: num,
});
export type EntryRow = z.infer<typeof entryRow>;

export const linkRow = z.looseObject({
  source: z.string(),
  kind: z.enum(["link", "embed"]),
  position: z.number(),
  target: text,
  heading: text,
  label: text,
  size: text,
  path: text,
  media: text,
  url: text,
});
export type LinkRow = z.infer<typeof linkRow>;

export const mediaRow = z.looseObject({
  key: z.string(),
  name: text,
  mime: text,
  kind: z.string(),
  alt: text,
  caption: text,
  credit: text,
  width: num,
  height: num,
  download: text,
  render: text,
  // changes with the file's content (an ETag): the media URL carries it, so browsers may cache for good
  version: text,
});
export type MediaRow = z.infer<typeof mediaRow>;

export const menuRow = z.looseObject({
  lang: z.string(),
  menu: z.string(),
  position: z.number(),
  depth: z.number(),
  parent: num,
  label: z.string(),
  path: text,
  url: text,
  // the language of the page the item leads to (null for a URL)
  target_lang: text,
});
export type MenuRow = z.infer<typeof menuRow>;

export const collectionRow = z.looseObject({
  collection: z.string(),
  lang: z.string(),
  slug: z.string(),
  title: z.string(),
  path: text,
  description: text,
  data: z.record(z.string(), z.unknown()).nullable(),
  order: num,
  position: num,
  parent_slug: text,
  draft: z.boolean().nullable(),
});
export type CollectionRow = z.infer<typeof collectionRow>;

export const redirectRow = z.looseObject({
  from_path: z.string(),
  to_path: z.string(),
  status: z.number(),
  // the target's language
  lang: text,
});
export type RedirectRow = z.infer<typeof redirectRow>;

/** A link property's value as a row (author -> posts and back). */
export const relationRow = z.looseObject({
  lang: z.string(),
  source: z.string(),
  property: z.string(),
  position: z.number(),
  target: z.string(),
});
export type RelationRow = z.infer<typeof relationRow>;

export const resolved = z.discriminatedUnion("kind", [
  z.looseObject({
    kind: z.literal("entry"),
    lang: z.string(),
    entry: entryRow,
    links: z.array(linkRow),
    // every file the entry uses: embeds, links, cover, banner, og_image, icon
    media: z.array(mediaRow),
  }),
  z.looseObject({
    kind: z.literal("listing"),
    lang: z.string(),
    area: z.string(),
    base: z.string(),
    title: text,
    description: text,
  }),
  // 301: an old address or alias; 302: a language's address without its own home page
  z.looseObject({ kind: z.literal("redirect"), to_path: z.string(), status: z.number() }),
  z.looseObject({ kind: z.literal("login-required") }),
  z.looseObject({ kind: z.literal("not-found") }),
]);
export type Resolved = z.infer<typeof resolved>;

/** Filters for cms_entries; every given field must match. */
export type EntryFilter = Partial<Pick<EntryRow, "area" | "base" | "lang" | "post" | "parent" | "depth">>;

/** Where the rows come from: the Supabase API or a JSON snapshot (lib/cms/source.ts). */
export interface CmsSource {
  site(): Promise<SiteRow[]>;
  paths(): Promise<PathRow[]>;
  menu(lang: string, key: string): Promise<MenuRow[]>;
  resolve(path: string): Promise<Resolved>;
  entries(filter: EntryFilter): Promise<EntryRow[]>;
  collection(name: string, lang: string): Promise<CollectionRow[]>;
  redirects(): Promise<RedirectRow[]>;
  /** the cms_relations rows that point at an address (e.g. the posts of an author) */
  relationsTo(target: string): Promise<RelationRow[]>;
  /** the cms_media rows of these Storage keys (images with their size), ordered by key */
  media(keys: string[]): Promise<MediaRow[]>;
}

/** Parses rows, naming the view in the error so an API change is easy to find. */
export function parseRows<T>(view: string, schema: z.ZodType<T>, rows: unknown): T[] {
  const result = z.array(schema).safeParse(rows);
  if (!result.success) {
    throw new Error(`The CMS view ${view} does not match lib/cms/types.ts: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}
