# Writing CMS notes

How to write any note the CMS publishes: where it goes, its properties, links, images, structure and
publishing. Source: `src/core/schema/properties.ts`, `src/core/schema/validate.ts`, `src/core/location/locate.ts`,
`src/core/location/folders.ts` (attachments folders), the setup SQL (`supabase/versions/cms.vN.sql`: `cms.process_file`,
`cms.add_refs`, `cms.rebuild`, `cms.entry_is_public`).

## Contents

1. Which kind of note, by folder
2. Properties per kind
3. Frontmatter rules
4. Body
5. Links and how they resolve
6. Link properties (entries of collections)
7. Images, attachments and media notes
8. Nesting, chapters and order
9. Addresses
10. Publishing: drafts, dates, expiry
11. Languages and translations
12. Renames, aliases and redirects
13. Example notes

## 1. Which kind of note, by folder

| Kind | Where (default settings) | Address |
|---|---|---|
| page | `pages/**`, e.g. `pages/About.md`, a section `pages/Guide/Guide.md` | `/<lang>/<slug>`; the language's home page (a setting) = `/<lang>` (e.g. `/en`) |
| content note | `content/<base folder>/**`, e.g. `content/posts/**` | `/<lang>/<route>/<slug>`, e.g. `/en/posts/hello`; pages of a multipage post below its start page |
| entry | `collections/<collection folder>/**` | `/<lang>/<route>/<slug>` if the collection is public, else none |
| media note | `collections/media/**` | none |

- Only `.md` files count. Notes in an attachments folder (`pages/_attachments`, a base's
  `content/posts/_attachments`, a collection's `collections/authors/_attachments`, a multipage post's
  own) are never notes of the CMS.
- The most specific folder wins (a base folder inside another area belongs to the base).
- **In a content base, a folder is a multipage post** when the feature Multipage content is on (off: every note of the base is a single post): `content/posts/<P>/` with a note named exactly
  `<P>.md` inside it is one post, that note its start page (section 8). A note in a base subfolder
  without such a start page gets no address (`missing-start-page`). Single posts sit directly in the
  base folder.
- In the pages folder, a folder with a note of its own name (a folder note, e.g.
  `pages/Guide/Guide.md`) makes that note the parent of the folder's other pages; `pages/pages.md` is
  never a parent, and subfolders without a folder note change nothing. In a collection, subfolders
  change nothing.
- No folder and no property puts a page in a menu: the menus list their items in the settings
  (Settings → Pages → Menus; see `settings.md`). There is no `menu` property.
- Conflict copies (`Note (conflict <device> <date> <time>).md`) are ignored.

## 2. Properties per kind

`P` = page, `C` = content note, `E` = entry, `M` = media note. Types are Obsidian's.

| Property | Type | P | C | E | M | Meaning |
|---|---|---|---|---|---|---|
| `title` | text | ✓ | ✓ | ✓ | ✓ | Title; defaults to the file name (`missing-title`). Max 60 characters on P/C, else set `metaTitle`. |
| `slug` | text | ✓ | ✓ | ✓ | | Last address segment; default: slugified file name. Only `a-z`, `0-9`, single hyphens. |
| `description` | text | ✓ | ✓ | ✓ | | Summary for lists, search and social cards; required with 50–160 characters on P/C. |
| `excerpt` | text | ✓ | ✓ | | | Teaser; default: first paragraph (max 300 characters). |
| `lang` | text | ✓ | ✓ | ✓ | | Language code; default: the main language. |
| `translationOf` | link | ✓ | ✓ | ✓ | | The note this one translates. |
| `aliases` | list | ✓ | ✓ | ✓ | | Former names or paths; each becomes a redirect. |
| `draft` | checkbox | ✓ | ✓ | ✓ | | P/C: draft unless `draft: false`. E: live unless `draft: true`. |
| `date` | date/time | ✓ | ✓ | ✓ | | Publish date; future = scheduled. **Content notes need it.** |
| `expires` | date/time | ✓ | ✓ | ✓ | | Hidden again from this moment. |

`created` and `updated` are no properties (a note that has them gets `not-registered`): the database
sets them, `created` when the note was written (the earlier of the file's created and modified time when
it first synced), `updated` when what the website shows of it last changed, and keeps the note's history
(`cms_revisions`). Only `date` and `expires` decide when a note is public.
| `access` | text | ✓ | ✓ | ✓ | | `public` (default) or `members`: signed-in readers only. Another value is `bad-value` and read as `members`. |
| `featured` | checkbox | ✓ | ✓ | | | Highlight in lists. |
| `cover`, `coverAlt` | link, text | ✓ | ✓ | ✓ | | Card and social image and its alt text (Pretty Properties cover). |
| `banner`, `bannerAlt` | link, text | ✓ | ✓ | ✓ | | Wide image at the top of the page and its alt text (Pretty Properties banner). |
| `icon` | text | ✓ | ✓ | ✓ | | Emoji, Lucide icon name, or an image (link, URL or image file name). |
| `metaTitle` | text | ✓ | ✓ | ✓ | | Title for search engines (max 60). |
| `canonical` | text | ✓ | ✓ | ✓ | | Canonical URL if first published elsewhere. |
| `noindex` | checkbox | ✓ | ✓ | ✓ | | Ask search engines not to index. |
| `ogImage` | link | ✓ | ✓ | ✓ | | Social image if not the cover. |
| `tags` | tags | ✓ | ✓ | ✓ | | Obsidian tags; `cms_tags` counts pages and content. |
| `order` | number | ✓ | ✓ | ✓ | | Position among siblings, lowest first. |
| `up` | link | ✓ | | ✓ | | Parent: nests pages and entries of nested collections. Content nests by folder (`not-registered` there). |
| `next`, `prev` | link | ✓ | ✓ | ✓ | | Next / previous note, e.g. chapters. Multipage content only; off, ignored with `multipage-off`. |
| `same` | list of links | ✓ | ✓ | ✓ | | Related notes. Multipage content only; off, ignored with `multipage-off`. |
| `file` | link | | | | ✓ | The attachment the media note describes. |
| `alt`, `caption`, `credit` | text | | | | ✓ | Alt text (used wherever the file appears without its own), caption, author/source. |
| `width`, `height` | number | | | | ✓ | Pixels, filled by the plugin. |

Plus the properties the settings register: link properties on pages and content bases (section 6),
typed properties on collections (kept in the entry's `data`). Obsidian's and the optional plugins' own
(`cssclasses`, `cover_shape`, `cover_position`, `banner_position`, `publish`, `permalink`) are allowed and
ignored. Everything else is `not-registered` and not published.

## 3. Frontmatter rules

- **Flat values only**: text, number, checkbox, date, or a simple list. SupaBase Jump keeps nothing else
  intact (no nested maps, no multi-line text).
- **Quote wikilinks**: `up: "[[Guide]]"`, list items `- "[[Ada Lovelace]]"`. Unquoted `[[x]]` is a YAML
  list in a list.
- Dates: `2026-12-19` or `2026-12-19T09:00` (`bad-date` otherwise). Obsidian's date-and-time property
  writes the second form. A time without a zone is read in the database's time zone (UTC on Supabase),
  while new notes get your computer's local time: east of UTC they go public that many hours later.
- Quote a text value that contains `: ` or starts with a special character, e.g.
  `description: "Part one: tables and rows."`.
- Write `draft: false`, not `draft: no`.

## 4. Body

Plain Obsidian markdown that a website can render without plugins:

- No H1: the site shows `title`. Headings start at `##`.
- Lists, tables, fenced code blocks with a language (` ```bash `, ` ```sql `, ` ```markdown `).
- Links and embeds as in section 5 and 7. Links inside code are not links.
- Avoid HTML, callouts (`> [!note]`), Dataview and other plugin syntax, note embeds (`![[Other note]]`),
  footnotes: the website receives the raw markdown in `body` and would have to render them itself.
- `word_count` and `reading_time` (200 words a minute) are computed without code.

## 5. Links and how they resolve

- In the text: `[[Note]]`, `[[Note|other words]]`, `[[Note#Heading]]`, `[text](Folder/Note.md)`.
  External: `[GitHub](https://github.com/...)`.
- Resolution follows Obsidian: the exact path (from the vault root, or relative to the note's folder), else among files of that name the one in the note's own folder, else the shortest path.
  Several matches and none exact or in the same folder → `ambiguous-link`: give notes unique names, or
  write the path.
- A link to a note that does not exist → `broken-link`; an embedded file that does not exist →
  `missing-media`. A link to a note that is not public is kept in `cms_links` with `path` null; the
  website shows its text without a link.
- The plugin checks links only with Obsidian's own resolver (`metadataCache`); the database resolves
  them again in `cms.rebuild` with the same rules.

## 6. Link properties (entries of collections)

A link property is registered per area (pages, or one content base) and points at one collection,
with **Type** *Single entry* (`type: single`) or *List* (`type: list`). Default: posts have `authors`
(List, collection `authors`) and `category` (Single entry, collection `categories`).

```yaml
authors:
  - "[[Ada Lovelace]]"
category: "[[Databases]]"
audience: "[[beginner]]"      # only if the base registers a link property audience
```

Each value must link to a note in that collection's folder; anything else (plain text such as
`audience: guru`, a note elsewhere, a missing note) is left out and reported as `unknown-entry`. With
Single entry only the first value is used. The website gets the values in `cms_entries.relations`:
`{"audience": [{"path": null, "slug": "beginner", "title": "Beginner"}]}` (`path` is set only if the
collection is public). Entries of a collection are listed in `cms_collections`.

## 7. Images, attachments and media notes

- Paste or drop an image into a CMS note and the plugin puts it in that note's attachments folder,
  creating it when needed: pages → `pages/_attachments`, a content base's notes →
  `content/<base>/_attachments` (e.g. `content/posts/_attachments`), a collection's entries →
  `collections/<collection>/_attachments`; with Multipage content's **Store attachments in folder**
  on, a multipage post's notes → `content/posts/<Post>/_attachments`. Each base and collection sets
  its own **Attachments folder** (default `_attachments`). Notes outside the CMS keep Obsidian's own
  attachment setting. An image may sit anywhere in the vault (links resolve by Obsidian's rules);
  subfolders of an attachments folder are fine. Attachment names must be unique, like note names.
- Embed with alt text: `![[crumb.jpg|A loaf with an open crumb]]`. A size goes before or after it:
  `![[crumb.jpg|300|A loaf ...]]`. Every image needs alt text (`missing-alt`).
- `cover`/`banner`/`ogImage`/`icon` link to an attachment (`cover: "[[crumb.jpg]]"`) with `coverAlt` /
  `bannerAlt`. A note instead of an attachment → `missing-media`.
- For an image used in many places, write a **media note** once (command **Describe this attachment**):
  `file: "[[crumb.jpg]]"`, `alt`, `caption`, `credit`; then embeds and covers of that file need no alt
  text of their own.
- An attachment becomes readable from Storage only while public content links to or embeds it (or it is
  the site's favicon, logo or cover). Draft-only images stay private.

## 8. Nesting, chapters and order

- **Pages** nest with `up` (a page of the pages folder), or, without `up`, below the folder note of the
  nearest folder above them: `pages/Guide/Install/On Linux.md` sits below
  `pages/Guide/Install/Install.md`, which sits below `pages/Guide/Guide.md`. A written `up`
  always wins; an `up` that leads nowhere leaves the page at the top level. `pages/pages.md` is never
  a parent. Nesting decides addresses and `cms_entries.parent`, not menus.
- **Entries of a nested collection** nest with `up` (to an entry of the same collection).
- **Content nests by folder, never with `up`**, and only with the feature **Multipage content** on (Settings → Features, off by default, needs the Folder notes plugin enabled). Off, every note in a content base, subfolders included, is a single post (`/<route>/<slug>`), and no note reports `missing-start-page`. On, a multipage post (a book, a series):

  ```
  content/posts/Postgres basics/
  ├── Postgres basics.md     start page: /en/posts/postgres-basics
  ├── Tables.md              page:       /en/posts/postgres-basics/tables
  ├── _attachments/          its images, with Store attachments in folder on (not notes)
  └── Advanced/
      ├── Advanced.md        section:    /en/posts/postgres-basics/advanced
      └── Indexes.md         page:       /en/posts/postgres-basics/advanced/indexes
  ```

  The start page is the note named exactly like the post folder; a subfolder with its own folder note
  is a section. Every other note hangs below the folder note of the nearest folder above it. A
  subfolder without a folder note adds no level. Without a start page, every note of the folder reports
  `missing-start-page` and gets no address. Website lists show one row per post: `cms_entries.post` is
  the start page's address of every note of the post. Clicking the folder opens the start page through
  Folder notes, set to folder note name `{{folder_name}}` and storage location inside the folder.
  `CMS.base` keeps the filter it was created with: after turning the feature on or off, delete it and
  run **Create dashboard** again.
- `up` only nests within the same area and base. A loop in `up` → `up-cycle`, and those notes get no
  address.
- Order among siblings: `order` (missing = 0), then the `next`/`prev` chain, then the title. Set `order`
  and the chain so they agree.
- `next`, `prev` and `same` need Multipage content; off, each one used is ignored and reported as
  `multipage-off`. `next` implies the target's `prev` and the other way round, but write both so
  the notes read the same in Obsidian. Chains stay within one parent; the first chapter has no
  `prev`, the last no `next`.
- **New multipage post in…** creates the folder and its start page; **New page below this one** (on a
  page, a start page or a section note) and **New chapter after this one** create the pages (new notes
  are drafts). **New multipage post in…** and **New chapter after this one** exist only with
  Multipage content on.
- `same` lists related notes; the website gets their addresses in `cms_entries.same`.

## 9. Addresses

- Every address starts with its language (`site.languagePrefix: all`, the default): `/en/…`, `/de/…`.
  With `others` the main language has none. The examples below leave the prefix out.
- Page: `/<slug>`; nested: parent's address + `/<slug>` (`pages/About.md` → `/en/about`,
  `pages/Guide/Install.md` → `/en/guide/install`). The language's home page is the page its **Home
  page** setting names (default `pages/home.md`; another language `pages/home.<code>.md`, a page with
  that `lang`): `/en` (with `others`, `/` in the main language).
  There is no `slug: index`. A language without its own home page uses the main language's (its
  address redirects there, 302).
- Content note: `/<route>/<slug>`. In a multipage post: start page `/<route>/<start slug>`, then
  section and page slugs below it. Example: the start page `posts/My book/My book.md` in base posts →
  `/en/posts/my-book`; its section `posts/My book/Basics/Basics.md` → `/en/posts/my-book/basics`.
- Entry of a public collection: `/<route>/<slug>` (nested: below its parent). Other entries: none.
- Folder names never appear in addresses (only the slugs of folder notes do). The slug comes from `slug` or the file name, slugified: lower case,
  `ä ö ü ß` → `ae oe ue ss`, every other run of non-`[a-z0-9]` → one hyphen.
- One address, one note: if two notes get the same address, the published one wins (then the older
  file); the other has none and gets `path-taken`.

## 10. Publishing: drafts, dates, expiry

| Situation | Result |
|---|---|
| Page or content note without `draft`, or `draft: true` | private (draft) |
| `draft: false`, content note without `date` | private, `missing-date` |
| `draft: false`, `date` in the future | scheduled: public from that moment |
| `expires` in the past | hidden again |
| Collection entry without `draft` | live |
| Published, `access: members` | only signed-in readers (members) read it, its images and its menu item |
| Note outside a registered folder | not processed at all |

Visibility is decided at read time (row-level security), so a scheduled post appears at its `date`
without another sync. Signed-in readers who are not anonymous sign-ins are members; the owner of the
vault, signed in, also sees drafts, scheduled and expired notes (`published` false in `cms_entries`)
and the issues. A static website build reads as anyone, so it never contains members-only notes.

## 11. Languages and translations

A note without `lang` is in the site's main language. A note with `lang: de` gets the `/de` prefix and
belongs to the `de` row in `cms_site` (title and description from **Website → Languages**). Link a
translation with `translationOf: "[[Original]]"`; `cms_entries.translations` maps each language to the
other versions' addresses. Every menu is made for every language from its items in the settings; an
item can be limited to one language (its sub-items with it), and an item that links a note leads to
the note's translation in the menu's language where there is one. A language's home page is a
translation of `[[home]]`, e.g. `pages/home.de.md` with `lang: de` and `translationOf: "[[home]]"`.

## 12. Renames, aliases and redirects

Every address a published note has had is remembered. Changing **Language prefix** moves addresses, and the old ones redirect too. Changing the main
language moves the notes without `lang` into the new main language: with the default prefix their
addresses move (`/en/about` → `/de/about`); with `others` they keep theirs (`/about`), and notes
with a `lang` of the old or new main language move instead. After a rename, a slug change or a move under
another parent (`up`, or another folder), the old address redirects (301) to the new one in `cms_redirects`. Renaming in Obsidian
also updates links (Obsidian's setting). `aliases` add redirects: `aliases: [/old/path]` redirects that
exact path; `aliases: [Old name]` redirects the address with the last segment replaced by `old-name`.
An old address that another public note later takes belongs to that note from then on: it no longer
redirects to the first note, even if the other note moves away.

## 13. Example notes

A post (`content/posts/Feed your starter.md` → `/en/posts/feed-your-starter`):

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
tags:
  - sourdough
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
cover: "[[starter.jpg]]"
coverAlt: A jar of bubbly sourdough starter
---
Feed your starter the evening before you bake.

![[starter-jar.jpg|The starter has doubled and is full of bubbles]]

See also [[Bake your first loaf]].
```

The entries it links to: `collections/authors/Mia Baker.md`, `collections/categories/Bread.md`;
images in `content/posts/_attachments/`.

An entry (`collections/authors/Mia Baker.md` → `/en/authors/mia-baker`):

```markdown
---
title: Mia Baker
description: Bakes bread at home and writes Crumb & Co.
links:
  - https://example.com/mia
---
Mia has baked sourdough for ten years.
```

The home page (`pages/home.md`, the setting Website → Home page `pages/home.md` → `/en`):

```markdown
---
title: Crumb & Co
description: A small baking blog about sourdough, simple loaves and the tools you need at home.
draft: false
---
Welcome to Crumb & Co. Start with [[Feed your starter]].
```

A media note (`collections/media/starter.md`):

```markdown
---
file: "[[starter.jpg]]"
alt: A jar of bubbly sourdough starter
caption: Ready to bake
credit: Mia Baker
width: 1600
height: 1200
---
```
