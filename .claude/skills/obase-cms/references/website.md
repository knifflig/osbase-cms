# Reading the site from a website

Source: the `public.cms_*` views and policies at the end of `supabase/cms.sql`. All views run with the
reader's rights (`security_invoker`): with the **anon key** a website sees only what is public; the
signed-in owner also sees their drafts. Every view has a `site` column (the site key from
`cms.register_site`, by default the slugified vault ID): filter on it.

## The views

| View | One row per | Columns |
|---|---|---|
| `cms_entries` | page, content note, or entry of a public collection | `site, area` (`page`/`content`/`collection`), `base` (base or collection name; `pages`), `lang, slug, path` (the address), `title, meta_title, description, excerpt, date, updated, expires, draft, featured, noindex, canonical, order, position` (among siblings, from 1), `depth` (0 = top), `tags, cover, cover_alt, banner, banner_alt, og_image, icon` (Storage keys or URLs; icon may be an emoji or icon name), `parent, prev, next` (addresses), `post` (content: the address of the post's start page; a single post: its own), `post_title` (content: the start page's title), `same` (addresses), `relations` (link properties: `{property: [{path, slug, title}]}`), `translations` (`{lang: path}`), `body` (markdown without frontmatter), `data` (typed properties of collection entries), `word_count, reading_time` |
| `cms_collections` | entry of a collection (public or not; no media notes) | `site, collection, lang, slug, title, path` (null if the collection has no pages), `description, data, order, position, parent_slug, draft` |
| `cms_links` | link or embed in the body of an entry | `site, source` (the entry's path), `kind` (`link`/`embed`), `position, target` (as written), `heading, label` (embed: alt text, or the media note's), `size, path` (target's address; null if not public), `media` (Storage key), `url` (always null today: external links are not stored; render them from `body`) |
| `cms_media` | attachment used by public content | `site, key` (Storage key), `name, mime, kind` (`image`/`video`/`audio`/`document`/`other`), `bytes, alt, caption, credit, width, height` (from a media note), `download`, `render` (Storage paths, below) |
| `cms_menus` | visible menu item, per language of the site | `site, lang, menu` (key), `position` (from 1, in display order), `depth` (0–2), `parent` (position of the item above; null at the top), `label` (the item's label, else the page's or target's title), `path` (a page, a note or a listing such as `/posts`) or `url` |
| `cms_site` | language of `site.languages` (`position` is its place in the list, from 1; `main` marks the first, the main language) | `site, lang, name` (the language's own name, for a language switcher; null when empty), `position, main, title, description` (per language; empty falls back to the main language's), `url, links, icon, cover, cover_alt` |
| `cms_redirects` | old address | `site, from_path, to_path, status` (301) |
| `cms_tags` | tag per language | `site, lang, tag, entries` (count, pages and content) |
| `cms_issues` | problem (owner only) | `site, path, scope, code, message` (see `checks.md`) |

Menus are generated (see `settings.md`, "The menus a website gets"): with **Include the pages**, the
published pages of that language as a tree, home page first; a page with `menu: false` is left out
with its sub-pages; extra items sit among the top-level pages by `order`. An extra item whose note the
reader cannot see is left out.

## Body links and images

`body` keeps the Obsidian markdown. Replace each `[[target]]` / `![[target]]` with the matching
`cms_links` row (same `source`, in `position` order): `path` for a note, `media` for a file. External
links are not in `cms_links`; keep them from `body` as written. A link with `path` null points at a note that is not public: render its text only.

## Images through Storage

Attachments live in SupaBase Jump's bucket `vault-attachments`. The policy
`"CMS: media of published content"` lets anyone read an object while public content uses it (or it is
the site's icon or cover). URLs are relative to the project URL, with the anon key as bearer token:

- `<project>/storage/v1/object/authenticated/vault-attachments/<key>`: the file (`download`).
- `<project>/storage/v1/render/image/authenticated/vault-attachments/<key>?width=800`: a resized image
  (`render`; not for SVG/ICO; needs Supabase's image transformation).

## Typical queries (supabase-js, anon key)

```js
const site = 'my-vault';
// newest posts for a list: single posts and start pages of multipage posts (depth 0)
await supabase.from('cms_entries')
  .select('path,title,description,date,cover,cover_alt,relations')
  .eq('site', site).eq('area', 'content').eq('base', 'posts').eq('depth', 0)
  .order('date', { ascending: false }).limit(10);
// one page by address
await supabase.from('cms_entries').select('*').eq('site', site).eq('path', '/posts/feed-your-starter').maybeSingle();
// the sections of a multipage post (the user guide), in order; every page of it: .eq('post', ...)
await supabase.from('cms_entries').select('path,title,position')
  .eq('site', site).eq('parent', '/posts/obsidian-supabase-cms').order('position');
// the main menu
await supabase.from('cms_menus').select('*').eq('site', site).eq('menu', 'main').eq('lang', 'en').order('position');
// a redirect for an unknown address
await supabase.from('cms_redirects').select('to_path,status').eq('site', site).eq('from_path', '/old').maybeSingle();
```

The website builds the page from the entry, its body links, the menu and the site row. Scheduled and
expired notes appear and disappear on their own, because visibility is checked on every read.
