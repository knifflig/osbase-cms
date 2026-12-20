# Schema

What is content comes from the **plugin settings** (`src/core/settings/`); the built-in properties are in `src/core/schema/properties.ts`. The same defaults and rules exist in `supabase/cms.sql` (`cms.normalize_config`, `cms.locate`, `cms.value_fits`); `supabase/fixtures/settings.json` is the default settings as JSON, used by the tests on both sides.

## Areas

Three folders at the vault root. Each has an attachments folder (default `_attachments`) whose files are never notes.

| Area | Folder (default) | Holds | Note kind | Address |
|---|---|---|---|---|
| Pages | `pages/` | Standalone pages: home, about, a guide. A folder per menu, `pages/<menu key>/`, holds that menu's pages; pages directly in `pages/` (like the home pages) are in no menu. | `page` | `/<slug>` after the language prefix (below), nested below another page by `up` or, without `up`, by a folder note (below): `/en/guide/install`. A language's home page (`site.languages[].home`) has the language's own address: `/en`. |
| Content | `content/<base>/` | One folder per registered **content base**. Default: `posts`. | `content` | `/<route>/<slug>`; a **multipage post** (below) nests by folder: `/en/posts/book/part-1/chapter-1`. |
| Collections | `collections/<collection>/` | One folder per registered **collection**. Defaults: `authors`, `categories`, `media`. | `entry`, or `media` in a media collection | Public collections: `/<route>/<slug>`, nested by `up` in a nested collection. Others and media notes: none. |

Default collections: `authors` (public, route `authors`), `categories` (public, nested, route `categories`), `media` (the built-in media notes: alternative text, caption, credit and size of one attachment). Every collection has the typed property `links: multitext`. On first run (and with **Create missing folders**) the plugin creates the folders, one per menu (`pages/main/`, `pages/footer/`), and each language's home page while its setting is still the default link and that link leads nowhere: `pages/home.md` for the main language, `pages/home.<code>.md` (`lang: <code>`, `translationOf: "[[home]]"`) for the others, as drafts; adding a language creates its home page the same way. A newly made `pages/footer/` gets the drafts `Contact`, `Imprint` and `Privacy policy`.

A **folder note** is a note named exactly like the folder it is in (`pages/Guide/Guide.md`; `isFolderNote` / `cms.is_folder_note`), the layout of the optional Folder notes plugin. With the feature **Multipage content** on (`features.multipage`, off by default), a folder in a content base with a folder note directly inside it (`content/posts/Book/Book.md`) is **one multipage post**: that note is its start page (`/en/posts/book`), a subfolder with its own folder note is a section (`/en/posts/book/part-1`), and every other note of the folder is a page below the folder note of the nearest folder above it (`/en/posts/book/part-1/chapter-1`). `up` is not used for content (the plugin hints `not-registered`). Notes in a post folder without a start page get no address (`missing-start-page`). With the feature off, every note in a content base is a single post at `/<route>/<slug>`, wherever its folder. In the pages folder, a page without `up` sits below the folder note of the nearest folder above it; a written `up` wins, and one that leads nowhere leaves the page at the top level; `pages/pages.md` and a menu's own folder note (`pages/main/main.md`, a page of the menu) are never parents.

Every address starts with its language: `/en/posts/hello`, `/de/posts/hallo-welt`; the home page is `/en`. With `site.languagePrefix: others` the main language's addresses have no prefix (`/posts/hello`, home `/`). A language without a home page of its own (none set, or not readable) uses the main language's: `cms_site.home_path` gives it and `cms_resolve` answers the language's address with a 302 redirect to it. Changing the main language or the prefix setting moves addresses; the old ones redirect. Folder names never appear in addresses; slugs of parents (by `up`, folder notes, post folders) do. Two notes that want the same address: a published note wins over a draft, then the older file; the other gets no address and a `path-taken` issue.

### Which notes are processed (`locate`)

A file is a note of the CMS when it is a `.md` file, not a SupaBase Jump conflict copy, and lies below the pages folder, a registered base folder (`<content folder>/<base folder>`) or a registered collection folder (`<collections folder>/<collection folder>`). If several match, the longest folder wins. A note in that area's attachments folder is not processed. For content, `locate` also returns `post`: the first folder below the base folder, or null for a note directly in it. Everything else is ignored: other folders, unregistered folders inside `content/` or `collections/`, `.obsidian`, `.trash` and other dot folders. The plugin reports such a note as `not-processed`.

`CMS.base` at the vault root is the dashboard (**Create dashboard**): a view per content base (one row per post: single posts and start pages), pages, drafts, scheduled notes and one per collection.

## Settings

The plugin's `data.json` (`version: 3`), edited in the settings tab. SupaBase Jump syncs it to `public.vault_files` as `.obsidian/plugins/supabase-cms/data.json` when its option **Sync settings, themes and plugins** is on; `cms.read_config` reads it from there and `cms.normalize_config` fills in every missing field, as `normalizeSettings` does (version 2's `site.title`/`site.description` become the main language's entry; menus of one key are merged). Without the file (or with invalid JSON) no note is processed and `cms_issues` shows `no-settings`. A change of the settings reprocesses the whole site.

| Field | Meaning |
|---|---|
| `site.url` | The website's address. |
| `site.languages[]` | `{code, name, title, description, home}`: every language, in order. The first is the main language (default `en`, `English`): notes without `lang` are in it. `name` is the language's own name for a language switcher. Empty title or description falls back to the main language's. `home` is a link to the language's home page, a page in that language (default `[[home]]` for the main language, `[[home.<code>]]` for the others; a missing field gets the default of its place); empty: the main language's home page (the main language must have one: `missing-home`). An older `site.mainLanguage` moves its entry to the front and is dropped. |
| `site.links[]` | Profile and social URLs. |
| `site.icon`, `site.cover`, `site.coverAlt` | Icon (emoji, Lucide name or image) and social image; links resolved from the vault root. |
| `pages.folder`, `pages.attachments` | Pages folder and its attachments folder (relative to it). |
| `pages.properties[]` | Link properties of pages (see below). |
| `menus[]` | `{key, items[]}`: `key` is also the name of the menu's folder `pages/<key>/`, whose page tree the menu shows (see Navigation); renaming the key in the settings moves the folder. |
| `site.languagePrefix` | `all` (default): every address starts with its language (`/en/…`). `others`: all but the main language's. Anything else is `all`. |
| `menus[].items[]` | Extra items `{label, target, order, lang}`: `target` a note (wikilink, name or path), a content base's name (its listing), a public collection's name (its listing) or a URL; empty target = left out; `label` empty = the note's title, a listing's title in the menu's language (`names`, else the main language's, else its name), or the URL; `order` places it among the top-level pages; `lang` empty = every language. |
| `content.folder`, `content.attachments` | Content folder and its attachments folder. |
| `content.bases[]` | `{name, names, folder, route, properties[]}`: a content base, the title and description of its listing per language (`names: {<lang>: {title, description}}`; a language with neither is dropped), its folder below `content/`, the first address segment, its link properties. |
| `collections.folder`, `collections.attachments` | Collections folder and its attachments folder. |
| `collections.items[]` | `{name, names, folder, kind, public, route, nested, properties[]}`: `names` as for content bases; `kind` is `media` for the collection named `media`, else `entries`; `public` gives entries their own pages at `/<route>/<slug>` (never for media); `nested` lets entries sit below each other with `up`; `properties` are typed properties. |
| `logging.debug` | Debug mode, default off. Off: warnings and errors go to the log file and the Log tab, nothing to the developer console. |
| `logging.levels` | `{file, view, console}`: the lowest level (`trace`, `debug`, `info`, `warning`, `error`, `fatal`, or `off`) each target gets while debug mode is on (default `debug` each); `view` is the Log tab in the right sidebar. An older `notice` key is dropped. |
| `features` | The optional features that are on, by id (`src/core/features.ts`): `{"multipage": false}` by default. Unknown ids are dropped. |
| `logging.areas` | `{<area>: <level>}`: an area's own lowest level for every target that is on, while debug mode is on. Areas: `settings`, `notes`, `structure`, `check`, `dashboard`, `setup`, `vault`, `jump`, `log`. |
| `logging.fileDays`, `logging.tableDays` | How many days log files are kept on the device (default 7, at least 1) and the database keeps their rows in `cms.logs` (default 90; 0 keeps them). The database reads only `tableDays`. |

**Defaults** (`DEFAULT_SETTINGS`, `isDefault`; `cms.default_config`) can't be deleted or renamed: the main language entry, the menus `main` and `footer`, the content base `posts`, the collections `authors`, `categories`, `media`, the link properties `authors` (→ `authors`, several) and `category` (→ `categories`, one) of every content base, and the typed property `links` (multitext) of every collection; the default properties keep their collection, multiplicity and type. Normalising puts a missing default in front of its list and keeps the stored order otherwise.

Names of bases, collections and properties: letters, digits, `-` and `_`, unique; a registered property may not reuse a built-in name (`nameProblem`).

**Link properties** (`{name, collection, multiple}`, on pages and content bases) link to entries of one collection, e.g. the defaults of every base: `authors` → `authors` (several), `category` → `categories` (one). A value that does not resolve to an entry of that collection is left out and reported as `unknown-entry`. In `cms_entries` they appear in `relations`.

**Typed properties** (`{name, type}`, on collections) have an Obsidian property type: `text`, `multitext`, `number`, `checkbox`, `date`, `datetime`. A value that does not fit the type (`valueFits` / `cms.value_fits`) is left out and reported as `bad-value`. Fitting values are stored in the entry's `data`.

No other property is processed. The plugin hints `not-registered` for one in a note; properties written by Obsidian or the optional plugins (`cssclasses`, `cover_shape`, `cover_position`, `banner_position`, `publish`, `permalink`) are not reported.

## Built-in properties

Every property is flat: text, number, checkbox, date or a simple list. SupaBase Jump keeps nothing else intact. Kinds: `page` (pages), `content` (notes of a content base), `entry` (collection entries), `media` (media notes).

| Property | Type | Kinds | Meaning |
|---|---|---|---|
| `title` | text | all | Title (Front Matter Title reads it too). Defaults to the file name. |
| `slug` | text | page, content, entry | Last URL segment. Defaults to the slugified file name. (The home page is set in the settings: Website → Home page.) |
| `description` | text | page, content, entry | Summary for lists, search results and social cards (50–160 characters). |
| `excerpt` | text | page, content | Teaser for lists. Defaults to the first paragraph. |
| `lang` | text | page, content, entry | Language (e.g. en, de). Defaults to the main language in the settings. |
| `translationOf` | text → note | page, content, entry | The note this one translates. |
| `aliases` | aliases | page, content, entry | Former names or paths (Obsidian aliases); each becomes a redirect. |
| `draft` | checkbox | page, content, entry | Drafts are never public. A page or content note without it is a draft; a collection entry is live. |
| `date` | datetime | page, content, entry | Publish date. In the future, the note is scheduled; content notes need it. |
| `updated` | datetime | page, content | Date of the last substantial change. |
| `expires` | datetime | page, content, entry | The note is hidden again after this date. |
| `access` | text | page, content, entry | Who reads the published note: `public` (default, everyone) or `members` (signed-in readers only, see "Who reads what"). Any other value is reported (`bad-value`) and read as `members`. |
| `featured` | checkbox | page, content | Highlight in lists. |
| `cover` | text → media | page, content, entry | Card and social image (Pretty Properties cover). |
| `coverAlt` | text | page, content, entry | Alternative text of the cover. |
| `banner` | text → media | page, content, entry | Hero image at the top of the page (Pretty Properties banner). |
| `bannerAlt` | text | page, content, entry | Alternative text of the banner. |
| `icon` | text | page, content, entry | An emoji, a Lucide icon name or an image (Pretty Properties icon). |
| `metaTitle` | text | page, content, entry | Title for search engines if it should differ from title (at most 60 characters). |
| `canonical` | text | page, content, entry | Canonical URL if the content first appeared elsewhere. |
| `noindex` | checkbox | page, content, entry | Ask search engines not to index the page. |
| `ogImage` | text → media | page, content, entry | Social image if it should differ from cover. |
| `tags` | tags | page, content, entry | Tags; `cms_tags` counts pages and content notes. |
| `order` | number | page, content, entry | Position among siblings (lowest first). |
| `up` | text → note | page, entry | Parent: nests pages and entries of nested collections. Content notes nest by folder: a folder with a note of its own name is one multipage post. |
| `menu` | checkbox | page | `false` keeps the page and its sub-pages out of the generated menus. Default: true. |
| `next` | text → note | page, content, entry | Next note, e.g. the next chapter. Multipage content only. |
| `prev` | text → note | page, content, entry | Previous note. Multipage content only. |
| `same` | multitext → note | page, content, entry | Related notes. Multipage content only. |
| `file` | text → media | media | The attachment this note describes. |
| `alt` | text | media | Alternative text, used wherever the file appears without its own. |
| `caption` | text | media | Caption. |
| `credit` | text | media | Author or source of the file. |
| `width` | number | media | Width in pixels (filled by the plugin). |
| `height` | number | media | Height in pixels (filled by the plugin). |

**Links** (`→ note`, `→ media`, link properties, menu targets) are written as in Obsidian: `"[[Note]]"`, `"[[Note|label]]"`, `"![[image.png]]"`, `"[label](path/to/note.md)"`, a vault path, or a URL. They are resolved as Obsidian does: exact or relative path, then among files with that name the one in the note's folder, then the shortest path. Links in the settings resolve from the vault root.

**Published** means: not a draft, a `date` that has passed (content notes must have one; others may leave it out), no `expires` that has passed, and for notes with their own page an address. Scheduled and expired notes appear and disappear by themselves; nothing has to run. **Public** means published with `access` `public` (the default).

### Who reads what

| Reader | Reads |
|---|---|
| Anyone (the publishable key, signed out) | Public notes, their media, the site, menus, redirects. |
| A member (`cms.is_member(site)`: today every signed-in user who is not an anonymous sign-in) | Also published notes with `access: members`, their media and their menu items. |
| An editor (`cms.can_edit(site)`: today the owner of the synced vault) | Everything of the site: drafts, scheduled and expired notes, every file, `cms_issues`. |

Every policy, view and function asks these two functions, so members, roles or teams (for example a `cms.members (site, user_id, role)` table) change only their bodies. Members-only notes exist only for a website that signs readers in (server mode); a static build reads as anyone. Control who can sign up in Supabase Auth (disable open sign-ups, or invite readers); Supabase's anonymous sign-ins are never members. Entries of a collection that is not public have no address but are public in `cms_collections` under the same rules. Media notes are never listed as entries; their data shows in `cms_media`.

**Slug**: lower case; `ä ö ü ß` become `ae oe ue ss`; every other run of characters outside `a-z0-9` becomes one hyphen. `Über uns.md` → `ueber-uns`.

### Media

Attachments stay where SupaBase Jump puts them: in the private bucket `vault-attachments`. The setup SQL adds one read policy, `"CMS: media of published content"`: a file can be downloaded while a note the reader may read uses it (`cover`, `banner`, `ogImage`, `icon`, an embed or a link in the body), or the settings make it the site's icon or cover; editors read every file. So the images of a members-only note are for members, and drafts and their images stay private.

Alternative text comes from the note (`coverAlt`, `bannerAlt`, `![[image.png|text]]`), or else from the file's media note (`alt`).

### Navigation

`up` nests only pages below pages and entries of a nested collection below entries of that collection; content nests by folder (multipage posts, above). Children's order: `order` (missing = 0), then the `next`/`prev` chain, then the title. `next` and `prev` imply each other. `next`, `prev` and `same` count only with the feature Multipage content (`features.multipage`); while it is off they are ignored and each gives the issue `multipage-off`.

Every menu has a folder, `pages/<menu key>/` (defaults `main` and `footer`); the folder never appears in addresses. `cms_menus` makes every menu for every language of `site.languages`: the published pages of that language in the menu's folder as a tree, up to three levels (`depth` 0–2), siblings by `order`, then title; a page with `menu: false` is left out with its subtree. Pages directly in `pages/`, like the home pages, are in no menu. The extra items for every language or that one join the top-level pages, placed by their `order` (after pages of the same order). A listing item links to `/<lang>/<route>` (with `languagePrefix: others`, `/<route>` in the main language); a note item leads to the note's translation in the menu's language where the reader may read one, else to the note (`target_lang` says the language), and is left out while the reader may read neither.

### Complementary Obsidian plugins

The features of the settings (`src/core/features.ts`) name them; the Features page shows each one's state. Only Folder notes is required, by the optional feature Multipage content.

| Plugin | Version checked | Reads |
|---|---|---|
| [Pretty Properties](https://github.com/anareaty/pretty-properties) | 2.3.8 | `cover`, `banner`, `icon` (its own `cover_shape`, `cover_position`, `banner_position` are not processed and not reported) |
| [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) | 4.5.0 | `title` |
| [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) | 0.5.15 | **Create dashboard** writes `CMS.base` with its card view when it is enabled, else tables. |
| [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) | 1.8.29 | Opens a folder's note (a multipage post's start page or a section) when the folder is clicked. Required by Multipage content. Needs folder note name `{{folder_name}}` and storage location inside the folder; the feature's page warns otherwise (`folderNotesMismatch`). |

## Example

`content/posts/Postgres basics/Tables.md`, with the default settings (the folder has the start page `Postgres basics.md`):

```markdown
---
title: Tables
description: Part one of the book, about tables, rows and columns.
date: 2026-12-19T09:00
draft: false
tags: [postgres]
authors:
  - "[[Ada Lovelace]]"
category: "[[Databases]]"
order: 1
cover: "[[sql.png]]"
coverAlt: A table drawn as a green card
---
Tables hold rows. Next: [[Queries]].

![[diagram.png|The diagram]]
```

`authors` and `category` are the link properties of `posts`; `[[Ada Lovelace]]` must be a note in `collections/authors/`, `[[Databases]]` one in `collections/categories/`. The folder makes it a page of the post `Postgres basics`: `/en/posts/postgres-basics/tables`, with `post` = `/en/posts/postgres-basics`.

## Database surface

Everything is read with the anon (publishable) key, with the reader's rights (see "Who reads what"): members also see members-only notes, the owner also sees drafts. Views, all with a `site` column (the site key):

| View | One row per | Columns |
|---|---|---|
| `cms_entries` | entry with its own page (pages, content, entries of public collections) | `area` (`page`, `content`, `collection`), `base` (content base or collection; `pages`), `lang`, `slug`, `path`, `title`, `meta_title`, `description`, `excerpt`, `date`, `updated`, `expires`, `draft`, `access` (`public`, `members`), `published` (false for a draft, scheduled or expired note only an editor sees: a preview), `featured`, `noindex`, `canonical`, `order`, `position` (among siblings), `depth`, `tags`, `cover`, `cover_alt`, `banner`, `banner_alt`, `og_image` (storage keys; alt texts fall back to the link label, then the media note), `icon`, `parent`, `prev`, `next`, `post` (content: the address of the post's start page; a single post or a start page: its own), `post_title` (content: the start page's title), `same[]` (paths), `relations` (`{"authors": [{"path", "slug", "title"}]}`), `translations` (`{"de": "/de/…"}`), `body` (Obsidian markdown), `data` (typed properties of a collection entry), `word_count`, `reading_time` (minutes) |
| `cms_collections` | entry of a collection (not media notes), with or without its own page | `collection`, `lang`, `slug`, `title`, `path` (null if the collection is not public), `description`, `data`, `order`, `position`, `parent_slug`, `draft` |
| `cms_links` | link or embed in the body of an entry with a page | `source`, `kind` (`link`, `embed`), `position`, `target`, `heading`, `label`, `size`, and what it resolves to: `path` (a public entry), `media` (a storage key) or `url`. Backlinks: filter by `path`. |
| `cms_media` | public file | `key`, `name`, `mime`, `kind` (`image`, `video`, `audio`, `document`, `other`), `bytes`, `alt`, `caption`, `credit`, `width`, `height`, `download`, `render` (storage paths), `version` (the storage object's ETag, else its `updated_at`: changes with the file, for cache busting) |
| `cms_site` | entry of `site.languages` | `lang`, `name`, `position` (from 1), `main` (the first), `prefix` (how its addresses start: `/de` or empty), `title`, `description` (per language, falling back to the main one's), `url`, `links`, `icon`, `cover`, `cover_alt`, `home_path` (its home page, else the main language's, as far as the reader may read them) |
| `cms_menus` | visible menu item, per menu and language | `lang`, `menu` (key), `position` (from 1, display order), `depth` (0–2), `parent` (position of the item above), `label`, `path` (a page, a note, or a listing) or `url`, `target_lang` (the language of the page the item leads to; null for a URL) |
| `cms_redirects` | old address | `from_path`, `to_path`, `status` (301), `lang` (the target's language): former addresses (renames, slug or parent changes) and `aliases`; never a language's own address |
| `cms_relations` | value of a link property | `lang`, `source` (path), `property`, `position` (within the property, from 1), `target` (path of the collection entry). Both ends have an address; for both directions, e.g. an author's page lists the posts with `target` = the author. |
| `cms_tags` | tag per language | `lang`, `tag`, `entries` |
| `cms_paths` | address the reader may open | `lang`, `path`, `kind` (`entry`, or `listing`: a content base's or public collection's list per language), `area`, `base`, `access`, `title`, `description` (an entry's own; a listing's from `names` in the language, else the main language's, else the base or collection name for the title and null for the description). For a static build's list of pages and for sitemaps. |
| `cms_issues` | problem (editors only) | `path`, `scope` (`note` or `site`), `code`, `message` |
| `cms_logs` | log record of the plugin (editors only), newest first | `ts`, `level`, `category` (`supabase-cms.<area>`), `message`, `props` (secrets redacted), `device`, `session`, `seq` (from 1 per session), `file_path` (the log file) |

Two functions. `cms_api_version()` returns the API's version (below). `cms_resolve(p_site, p_path)` answers what is at an address, in one call (`supabase.rpc('cms_resolve', { p_site, p_path })`). The address is normalised (lower case, leading slash, no trailing slash). The answer is JSON with `kind`:
- `entry`: `lang`, `entry` (the `cms_entries` row), `links` (its `cms_links` rows) and `media` (the `cms_media` rows of the files it uses: embeds, links, cover, banner, social image, icon);
- `listing`: `lang`, `area`, `base`, `title`, `description` (as in `cms_paths`);
- `redirect`: `to_path`, `status` (301 for old addresses and aliases; 302 for a language's own address when it has no readable home page of its own: to the main language's);
- `login-required`: a members-only note, and the reader is not a member;
- `not-found`: also for a bad input; it never raises.

**The API is a versioned contract**: the `public.cms_*` views with their columns, the two functions and the answers of `cms_resolve`. `cms_api_version()` is `MAJOR.MINOR` (now `1.1`: 1.1 added `cms_logs`): an addition raises MINOR, a rename, a removal or a new meaning raises MAJOR; a website checks MAJOR when it builds. `supabase/tests/050_contract.sql` pins every view's columns and the functions to that version; `supabase/types.ts` holds the TypeScript types (Supabase's postgres-meta generator, trimmed to the API), and `tests/api-types.test.ts` keeps them in step with the contract test.

```js
const { data: posts } = await supabase
  .from('cms_entries')
  .select('path, title, description, date, cover, cover_alt, relations')
  .eq('site', 'my-site').eq('area', 'content').eq('base', 'posts').eq('lang', 'en')
  .order('date', { ascending: false });
```

Files: `download` is the storage path `storage/v1/object/authenticated/vault-attachments/<key>`, fetched from `<url>/<download>` with the anon key as `apikey` and bearer token. Storage serves every file as `text/plain` (SupaBase Jump uploads them so); take the type from `mime`. Images can be resized through `<url>/<render>?width=800` (`render` is empty for files that are not resizable images) where the project has image transformations (Supabase's platform, or a self-hosted stack with imgproxy enabled).

### Issues

| Code | Scope | Meaning |
|---|---|---|
| `not-processed` | plugin only | The note is not in the pages folder, a registered content base or a registered collection. |
| `not-registered` | plugin only | A property that is neither built in for this kind nor registered in the settings; it is not published. |
| `missing-title` | note | No `title`; the file name is used. |
| `bad-slug` | note | `slug` was normalised, or no slug can be made (then no entry). |
| `bad-date` | note | `date`, `updated` or `expires` is not a date; it is left empty. |
| `bad-value` | note | A typed collection property does not fit its type; it is left out. |
| `missing-date` | note | A content note without `date`: not public. |
| `title-length` | note | `metaTitle` or `title` of a page or content note is longer than 60 characters. |
| `missing-description`, `description-length` | note | A page or content note without a description, or one outside 50–160 characters. |
| `no-settings` | site | The plugin's `data.json` is not synced or is not valid JSON. Nothing is processed. |
| `broken-link`, `ambiguous-link` | site | A link (also a menu target or a language's home page, "Home page (de): …") leads nowhere, or to several files with that name. |
| `missing-home` | site | The main language has no home page set (the settings tab also says "Choose the home page."). |
| `bad-home` | site | A language's home page link is not a page in that language; the main language's home page is used. |
| `missing-media` | site | An embed, media property or the site's icon/cover leads nowhere, or to a note. (A plain link to a missing file is `broken-link`.) |
| `unknown-entry` | site | A link property's value is not an entry of its collection; it is left out. |
| `missing-alt` | site | `cover` or `banner` without alternative text, or an image embed without one (neither in the note nor in a media note). |
| `path-taken` | site | Another note has the address. No address until one changes. |
| `up-cycle` | site | `up` goes round in a circle. No address. |
| `missing-start-page` | site (plugin too) | A note in a folder of a content base that has no start page (`<folder>/<folder>.md`), with Multipage content on. No address. |
| `multipage-off` | note (plugin too) | `next`, `prev` or `same` is set while Multipage content is off; it is ignored. |
| `bad-log` | note | Lines of a plugin log file that are not log records; they are left out. `path` is the log file. |
| `error` | note or site | Unexpected error while processing. |

Issues about the settings (`no-settings`, menu, home and site links) have the settings file as `path`.

**Log files.** The plugin writes its log records as JSON lines to `<config folder>/plugins/supabase-cms/logs/<YYYY-MM-DD>-<device>.jsonl` (a file per device and day, `-2`, `-3`… past 1 MB), buffered and appended every 10 seconds, so SupaBase Jump syncs them with the plugin folder. `cms.process_file` reads each line into `cms.logs` once (device, session and seq identify it), skips records older than `tableDays`, and deletes older rows. The plugin deletes its own log files after `fileDays`; their rows stay. The plugin's **Check this note** and **Check all content** report the note problems, broken links, missing media, `unknown-entry`, `missing-start-page` and missing alternative text before a sync, using Obsidian's own link resolution; taken addresses and loops only the database can see.

### Functions (database owner, SQL editor)

- `cms.register_site(vault_id, key default null)`: makes a synced vault a site (its key defaults to the slugified vault id), or changes its key; processes it and returns the number of entries.
- `cms.reprocess(vault_id)`: rebuilds a site from the synced files and settings.
