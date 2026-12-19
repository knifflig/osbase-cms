# Reading the site from a website

Source: the `public.cms_*` views, `public.cms_resolve` and the policies at the end of
`supabase/cms.sql`. Everything runs with the reader's rights (`security_invoker`), so the same queries
give each reader what they may see:

| Reader | Sees |
|---|---|
| Anyone (the **publishable / anon key**, signed out) | Published notes with `access` public (the default), their media, the site, menus, redirects. |
| A **member** (signed in, not an anonymous sign-in; `cms.is_member`) | Also published notes with `access: members`, their media and menu items. |
| An **editor** (signed in as the owner of the synced vault; `cms.can_edit`) | Everything of the site: drafts, scheduled and expired notes (`published` false), every file, `cms_issues`. |

Every view has a `site` column (the site key from `cms.register_site`, by default the slugified vault
ID): filter on it. Addresses start with their language (`/en/about`, home `/en`) unless the settings
say `languagePrefix: others` (then the main language has none: `/about`, home `/`).

## The views

| View | One row per | Columns |
|---|---|---|
| `cms_entries` | page, content note, or entry of a public collection | `site, area` (`page`/`content`/`collection`), `base` (base or collection name; `pages`), `lang, slug, path` (the address), `title, meta_title, description, excerpt, date, updated, expires, draft, access` (`public`/`members`), `published` (false: a draft, scheduled or expired note only an editor sees; show a preview banner), `featured, noindex, canonical, order, position` (among siblings, from 1), `depth` (0 = top), `tags, cover, cover_alt, banner, banner_alt, og_image, icon` (Storage keys or URLs; icon may be an emoji or icon name), `parent, prev, next` (addresses), `post` (content: the address of the post's start page; a single post: its own), `post_title` (content: the start page's title), `same` (addresses), `relations` (link properties: `{property: [{path, slug, title}]}`), `translations` (`{lang: path}`), `body` (markdown without frontmatter), `data` (typed properties of collection entries), `word_count, reading_time` |
| `cms_paths` | address the reader may open | `site, lang, path, kind` (`entry`, or `listing`: the list of a content base or public collection, per language, e.g. `/en/posts`), `area, base, access`. For `generateStaticParams` and sitemaps. |
| `cms_collections` | entry of a collection (public or not; no media notes) | `site, collection, lang, slug, title, path` (null if the collection has no pages), `description, data, order, position, parent_slug, draft` |
| `cms_links` | link or embed in the body of an entry | `site, source` (the entry's path), `kind` (`link`/`embed`), `position, target` (as written), `heading, label` (embed: alt text, or the media note's), `size, path` (target's address; null if the reader may not read it), `media` (Storage key), `url` (always null today: external links are not stored; render them from `body`) |
| `cms_media` | attachment used by content the reader may read | `site, key` (Storage key), `name, mime, kind` (`image`/`video`/`audio`/`document`/`other`), `bytes, alt, caption, credit, width, height` (from a media note), `download`, `render` (Storage paths, below) |
| `cms_menus` | visible menu item, per language of the site | `site, lang, menu` (key), `position` (from 1, in display order), `depth` (0–2), `parent` (position of the item above; null at the top), `label` (the item's label, else the page's or target's title), `path` (a page, a note or a listing such as `/en/posts`) or `url` |
| `cms_site` | language of `site.languages` (`position` is its place in the list, from 1; `main` marks the first, the main language) | `site, lang, name` (the language's own name, for a language switcher; null when empty), `position, main, title, description` (per language; empty falls back to the main language's), `url, links, icon, cover, cover_alt` |
| `cms_redirects` | old address | `site, from_path, to_path, status` (301) |
| `cms_tags` | tag per language | `site, lang, tag, entries` (count, pages and content) |
| `cms_issues` | problem (editors only) | `site, path, scope, code, message` (see `checks.md`) |

Menus are generated (see `settings.md`, "The menus a website gets"): with **Include the pages**, the
published pages of that language as a tree, home page first; a page with `menu: false` is left out
with its sub-pages; extra items sit among the top-level pages by `order`. An item whose note the
reader may not read is left out (so members see their members-only pages, anyone else does not).

## What is at an address: `cms_resolve`

`supabase.rpc('cms_resolve', { p_site, p_path })` answers in one call. The address is normalised
(lower case, a leading slash, no trailing slash), and the answer is JSON with `kind`:

| `kind` | Other fields | The website |
|---|---|---|
| `entry` | `lang`, `entry` (the `cms_entries` row), `links` (its `cms_links` rows) | renders the page |
| `listing` | `lang`, `area` (`content`/`collection`), `base` | renders the list of that base or collection |
| `redirect` | `to_path`, `status` (301) | redirects |
| `login-required` | none | a published members-only note has (or had: an old address or alias) this address, and the reader is not a member: send them to sign in |
| `not-found` | none | 404 (also for a bad input; the function never raises) |

## Body links and images

`body` keeps the Obsidian markdown. Replace each `[[target]]` / `![[target]]` with the matching
`cms_links` row (same `source`, in `position` order: first every `[[…]]` and `![[…]]` in text order,
then every markdown link to a vault file): `path` for a note, `media` for a file. External
links are not in `cms_links`; keep them from `body` as written. A link with `path` null points at a
note the reader may not read: render its text only.

## Images through Storage

Attachments live in SupaBase Jump's bucket `vault-attachments`. The policy
`"CMS: media of published content"` lets a reader read an object while content they may read uses it
(or it is the site's icon or cover); editors read every file. URLs are relative to the project URL,
with the key as `apikey` and the reader's token (or the anon key) as bearer token:

- `<project>/storage/v1/object/authenticated/vault-attachments/<key>`: the file (`download`).
- `<project>/storage/v1/render/image/authenticated/vault-attachments/<key>?width=800`: a resized image
  (`render`; not for SVG/ICO; needs Supabase's image transformation).

## Typical queries (supabase-js, anon key)

```js
const site = 'my-vault';
// newest posts for a list: single posts and start pages of multipage posts (depth 0)
await supabase.from('cms_entries')
  .select('path,title,description,date,cover,cover_alt,relations')
  .eq('site', site).eq('area', 'content').eq('base', 'posts').eq('lang', 'en').eq('depth', 0)
  .order('date', { ascending: false }).limit(10);
// what is at an address (entry, listing, redirect, login-required, not-found)
await supabase.rpc('cms_resolve', { p_site: site, p_path: '/en/posts/feed-your-starter' });
// the sections of a multipage post (the user guide), in order; every page of it: .eq('post', ...)
await supabase.from('cms_entries').select('path,title,position')
  .eq('site', site).eq('parent', '/en/posts/obsidian-supabase-cms').order('position');
// the main menu, and the languages for a switcher
await supabase.from('cms_menus').select('*').eq('site', site).eq('menu', 'main').eq('lang', 'en').order('position');
await supabase.from('cms_site').select('lang, name, main').eq('site', site).order('position');
```

## A Next.js catch-all (sketch)

`app/[locale]/[[...slug]]/page.tsx`, with next-intl's `localePrefix: "always"` and the CMS default
`languagePrefix: all`, so a CMS address is `/<locale>/<slug…>`:

```ts
// every address for a static build (read as anyone)
export async function generateStaticParams() {
  const { data } = await supabase.from('cms_paths').select('path').eq('site', SITE);
  return (data ?? []).map(({ path }) => {
    const [locale, ...slug] = path.split('/').filter(Boolean);
    return { locale, slug };
  });
}

export default async function Page({ params }) {
  const { locale, slug = [] } = await params;
  const { data: r } = await supabase.rpc('cms_resolve', { p_site: SITE, p_path: `/${locale}/${slug.join('/')}` });
  if (r.kind === 'redirect') permanentRedirect(r.to_path);
  if (r.kind === 'login-required') redirect(`/${locale}/login`); // server mode only
  if (r.kind === 'not-found') notFound();
  // r.kind entry: render r.entry with r.links; listing: query cms_entries for r.base in r.lang
}
```

## Signed-in readers: draft preview and members-only notes

Only a website that renders per request (Next.js server mode) can show what depends on the reader. A
static build reads as anyone, so it never contains drafts or members-only notes.

- Sign readers in with Supabase Auth and read with their session (in Next.js: `@supabase/ssr`'s server
  client). Every view and `cms_resolve` then answer for that reader; no other query is needed.
- **Draft preview**: the vault's owner signs in with the account SupaBase Jump syncs with; drafts,
  scheduled and expired notes then resolve too, with `entry.published` false. Mark them, and send
  `noindex`.
- **Members-only notes** (`access: members`): every signed-in user who is not an anonymous sign-in is a
  member. Decide in Supabase Auth who can get an account: turn open sign-ups off, or invite readers.
  Anonymous sign-ins are never members.
- Members, roles or teams later change only `cms.is_member` and `cms.can_edit`; the website stays the
  same.

The website builds the page from the entry, its body links, the menu and the site row. Scheduled and
expired notes appear and disappear on their own, because visibility is checked on every read.
