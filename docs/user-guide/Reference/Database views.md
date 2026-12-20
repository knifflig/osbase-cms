---
title: Database views
description: "The cms_ views and functions a website reads from Supabase: the API version, every column, who reads what, file downloads and the owner's functions."
draft: false
order: 4
---
The setup SQL creates twelve views and the functions `cms_resolve` and `cms_api_version` in the `public` schema. A website reads them through Supabase's Data API. This page lists each view with its columns, what `cms_resolve` returns, who reads what, how files are downloaded, and the two functions for the database owner.

## API version

The views, their columns, the two public functions and the answers of `cms_resolve` form the website API. `cms_api_version()` returns its version as `MAJOR.MINOR` text, now `2.0`. Version 2.0 renamed the column `icon` of `cms_site` to `favicon` and added the logo's columns there. It also builds `cms_menus` from the menu items in the settings alone, with `depth` 0 or 1. An addition, such as a new column, raises MINOR. A rename, a removal or a changed meaning raises MAJOR. Anyone may call it: `supabase.rpc('cms_api_version')`.

TypeScript types for the whole API are in [`supabase/types.ts`](https://github.com/knifflig/obsidian-supabase-cms/blob/main/supabase/types.ts) in the plugin's repository: `Database` for `createClient<Database>()`, and `Row<'cms_entries'>` for one row of a view.

## Who reads what

Every view and `cms_resolve` answer with the rights of the reader. There are three kinds of reader:

| Reader | Who | Reads |
|---|---|---|
| Anyone | A request with the anon key and no signed-in user. A static build of a website reads this way. | Published notes with `access: public` (the default), the files they use, the site, the menus, the listings and the redirects. |
| Member | A user signed in with Supabase Auth, except an anonymous sign-in. | Also published notes with `access: members`, the files they use and their menu items. |
| Editor | The owner of the site, signed in: the Supabase user whose account SupaBase Jump syncs the vault with. | Everything of the site: also drafts, scheduled and expired notes (`published` is `false`), notes without an address, every attachment, `cms_issues` and `cms_logs`. |

| View | One row per | Readable by |
|---|---|---|
| `cms_entries` | page, content note, or entry of a collection whose entries get their own pages | everyone; the rows depend on the reader |
| `cms_paths` | address the reader may open: a note's page or a listing | everyone; the rows depend on the reader |
| `cms_collections` | entry of a collection, with or without its own page; no media notes | everyone; the rows depend on the reader |
| `cms_links` | link or embed in the text of a row of `cms_entries` | everyone; the rows depend on the reader |
| `cms_media` | attachment used by content the reader may read, or the site's favicon, logo or cover | everyone; the rows depend on the reader |
| `cms_menus` | menu item or sub-item, per language | everyone; the rows depend on the reader |
| `cms_site` | language of the website | everyone |
| `cms_redirects` | former address | everyone; only redirects to notes the reader may read |
| `cms_relations` | value of a link property | everyone; the rows depend on the reader |
| `cms_tags` | tag and language | everyone; the counts depend on the reader |
| `cms_issues` | problem | editors only |
| `cms_logs` | log record of the plugin | editors only |

- All views are `security_invoker`: row level security on the tables in the private schema `cms` decides which rows a reader sees. When a note is published: [[What is public and when]]. Scheduled and expired notes appear and disappear when the views are read, without another sync.
- To read as a member or editor, the website sends the signed-in user's session with each request; see [[Read your content from a website]]. With the anon key alone, `cms_issues` and `cms_logs` return a permission error.
- The views change in the same transaction that writes each synced file.

Conventions in every view:

- `site` is the site key: the key given to `cms.register_site`, slugified, or else the slugified vault ID. Filter on it.
- Paths are addresses such as `/en/posts/feed-your-starter`. They start with the language, except in the main language when **Language prefix** is **All but the main language** ([[Folders and settings]]). Rows refer to each other by path.
- Media columns hold storage keys, the object names in the bucket `vault-attachments`. A URL written in a property is returned as it is.
- A link to a note the reader cannot see comes out empty, or is left out of a list.

## cms_entries

Pages, content notes, and entries of collections whose entries get their own pages.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `area` | text | `page`, `content` or `collection`. |
| `base` | text | The content base or collection name; `pages` for pages. |
| `lang` | text | `lang`, else the main language. |
| `slug` | text | Last part of the address. |
| `path` | text | Address. In rows only an editor sees, it can be empty (`up-cycle`, `missing-start-page`) or held by another note (`path-taken`). |
| `title` | text | `title`, else the file name. |
| `meta_title` | text | `metaTitle`. |
| `description` | text | `description`. |
| `excerpt` | text | `excerpt`, else the first paragraph as plain text, at most 300 characters. |
| `date` | timestamptz | `date`. |
| `updated` | timestamptz | `updated`. |
| `expires` | timestamptz | `expires`. |
| `draft` | boolean | Pages and content notes: `true` unless `draft: false`. Entries: `false` unless `draft: true`. |
| `featured` | boolean | `featured`. |
| `noindex` | boolean | `noindex`. |
| `canonical` | text | `canonical`. |
| `access` | text | `public` or `members`, from `access`. |
| `published` | boolean | `true` when the note is published. `false` in rows only an editor sees: a draft, a scheduled or an expired note. A website can show such a row with a preview banner. |
| `order` | numeric | `order`. |
| `position` | integer | Position among rows of the same area, base, parent and language, from 1: by `order` (missing is 0), then the `prev`/`next` chain, then title. Drafts count, so public rows can have gaps. |
| `depth` | integer | Nesting depth: 0 at the top. Single posts and the start pages of multipage posts have 0, the pages of a post 1 or more. |
| `tags` | text[] | Tags. |
| `cover` | text | Storage key or URL of `cover`. |
| `cover_alt` | text | `coverAlt`, else the label of the `cover` link, else the `alt` of the file's media note. |
| `banner` | text | Storage key or URL of `banner`. |
| `banner_alt` | text | As `cover_alt`, for `banner`. |
| `og_image` | text | Storage key or URL of `ogImage`, else of `cover`. |
| `icon` | text | Storage key or URL of an image icon, else the emoji or icon name. |
| `parent` | text | Path of the parent: the `up` note, else the folder note above (pages, and the pages of a multipage post). |
| `prev` | text | Path of the previous note, from `prev` or from another note's `next`. Empty while Multipage content is off. |
| `next` | text | Path of the next note, from `next` or from another note's `prev`. Empty while Multipage content is off. |
| `post` | text | Content notes: the path of the post the note belongs to, that is the start page of its multipage post, or the note itself for a single post or a start page. Empty for pages and entries, and when the reader can't see the start page. |
| `post_title` | text | Content notes: the title of that post, as `post`. |
| `same` | text[] | Paths of the `same` notes. Empty while Multipage content is off. |
| `relations` | jsonb | The link properties: `{"<property>": [{"path": ..., "slug": ..., "title": ...}]}`. Only entries of the property's collection. `path` is empty if the collection has no pages. |
| `translations` | jsonb | The other languages of the note: `{"de": "/de/posts/sauerteig-fuettern"}`. |
| `body` | text | The note's markdown without frontmatter, as written in Obsidian. |
| `data` | jsonb | The typed properties of a collection entry, e.g. `{"links": ["https://crumb.example/about"]}`. Empty for pages and content notes. |
| `word_count` | integer | Words outside code. |
| `reading_time` | integer | Minutes at 200 words a minute, rounded up. |

## cms_paths

Every address the reader may open: one row per note with its own page, and per language one row for the listing of each content base and of each collection whose entries get their own pages. Use it for a static build (for example Next.js's `generateStaticParams`) and for sitemaps.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `lang` | text | Language. |
| `path` | text | Address, such as `/en/posts/feed-your-starter`, or `/en/posts` for a listing. |
| `kind` | text | `entry` for a note, `listing` for the list of a content base or collection. |
| `area` | text | `page`, `content` or `collection`. |
| `base` | text | The content base or collection name; `pages` for pages. |
| `access` | text | `public` or `members`. Listings are always `public`. |
| `title` | text | A note: its `title`. A listing: the **Title** of its content base or collection in this language (**Website → Languages → Names**), else the main language's, else the name of the base or collection. |
| `description` | text | A note: its `description`. A listing: the **Description** in this language, else the main language's, else empty. |

Read with the anon key, `cms_paths` lists only what anyone may read, so a static build never contains drafts or members-only notes.

## cms_collections

Every entry of every collection except media, whether its collection gives it a page or not. A website reads entries without pages, such as those of an audience collection, from here.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `collection` | text | Collection name. |
| `lang` | text | `lang`, else the main language. |
| `slug` | text | Slug. |
| `title` | text | `title`, else the file name. |
| `path` | text | Address; empty if the collection has no pages. |
| `description` | text | `description`. |
| `data` | jsonb | The collection's typed properties. |
| `order` | numeric | `order`. |
| `position` | integer | Position among entries with the same parent and language, from 1, as in `cms_entries`. |
| `parent_slug` | text | Slug of the parent entry, if the collection's entries can nest. |
| `draft` | boolean | `false` unless `draft: true`. |

## cms_links

One row per wikilink, embed or markdown link to a vault file in the `body` of a row of `cms_entries`. A website replaces the links in `body` with these targets. Links inside code are not listed.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `source` | text | Path of the entry that holds the link. |
| `kind` | text | `link` or `embed`. |
| `position` | integer | Number of the link in the note, from 1: wikilinks and embeds first, then markdown links, each in text order. |
| `target` | text | The target as written, without heading and label. |
| `heading` | text | The `#heading` or `^block` part. |
| `label` | text | Link text. For an embed, its alternative text, else the `alt` of the file's media note. |
| `size` | text | Size of an embed: `300` or `300x200`. |
| `path` | text | Path of the note the link leads to; empty if the reader cannot see it. |
| `media` | text | Storage key of the attachment the link leads to. |
| `url` | text | Always empty; links to web addresses stay in `body`. |

The backlinks of an entry are the rows whose `path` is that entry's path.

## cms_media

One row per attachment that content the reader may read uses, or that the settings make the site's favicon, logo or cover. Members also see the files of members-only notes; editors see every attachment of the site.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `key` | text | Storage key. |
| `name` | text | File name with extension. |
| `mime` | text | MIME type, from the extension. |
| `kind` | text | `image`, `video`, `audio`, `document` or `other`. |
| `bytes` | bigint | File size. |
| `alt` | text | `alt` of the file's media note. |
| `caption` | text | `caption` of the media note. |
| `credit` | text | `credit` of the media note. |
| `width` | integer | `width` of the media note. |
| `height` | integer | `height` of the media note. |
| `download` | text | `storage/v1/object/authenticated/vault-attachments/<key>` |
| `render` | text | `storage/v1/render/image/authenticated/vault-attachments/<key>` for images except svg and ico; else empty. |
| `version` | text | The Storage object's ETag, else the time of its last update. Changes whenever the file changes: add it to cached URLs and cache keys. |

If several media notes describe one file, the first by path counts.

| Kind | Extensions |
|---|---|
| `image` | png, jpg, jpeg, gif, webp, avif, svg, bmp, ico, tif, tiff, heic, heif |
| `video` | mp4, webm, mov, mkv, ogv |
| `audio` | mp3, wav, m4a, ogg, opus, flac, aac |
| `document` | pdf, epub |
| `other` | zip, and every other extension |

## cms_menus

The menus of **Pages → Menus**, made for each language of **Website → Languages**: one row per item or sub-item a reader can see. A menu holds exactly the items and sub-items listed in the settings, in their order. The rules are in [[Folders and settings]].

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `lang` | text | The language this copy of the menu is for. |
| `menu` | text | The menu's **Key**, such as `header` or `footer`. |
| `position` | integer | Number of the row in display order, from 1, per menu and language. Each item comes before its sub-items. |
| `depth` | integer | 0 for an item, 1 for a sub-item. |
| `parent` | integer | For a sub-item: the `position` of its item. Empty for an item. |
| `label` | text | The **Label**; else, for a content base or collection, the title of its listing in the menu's language (from **Names**, else the main language's, else the name); else the label in its target link, else the title of the note it leads to, else the URL. |
| `path` | text | The address of the note or listing it leads to, such as `/en/about` or `/en/posts` (in German `/de/posts`). An item for a note leads to the note's translation in the menu's language where there is one. |
| `url` | text | The URL of an item that leads to another website. |
| `target_lang` | text | The language of the page or listing the item leads to. It differs from `lang` when the item's note has no translation in the menu's language. Empty for a URL. |

An item or sub-item is left out when its target is empty, does not exist, is a collection whose entries have no pages, or is a note the reader can't see. An item that is left out takes its sub-items with it. The menu header of Crumb & Co, in English:

```sql
select position, depth, parent, label, path
from cms_menus
where site = 'crumb-co' and menu = 'header' and lang = 'en'
order by position;
```

## cms_site

One row for each language of **Website → Languages**. Order the rows by `position` to get the order of the settings; `main` marks the first, the main language.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `lang` | text | Language code. |
| `name` | text | The language's **Name**, written in that language, e.g. `Deutsch`, for a language switcher. Null if **Name** is empty. |
| `position` | integer | The language's place in **Languages**, from 1. |
| `main` | boolean | `true` for the main language, the first in the list. |
| `prefix` | text | How the language's addresses start, such as `/de`. Empty for the main language when **Language prefix** is **All but the main language**. |
| `title` | text | The language's **Title**, else the main language's. |
| `description` | text | The language's **Description**, else the main language's. |
| `url` | text | **Address**. The same in every row. |
| `links` | jsonb | **Links** as a JSON array. The same in every row. |
| `favicon` | text | **Favicon**: the storage key or URL of an image, else the emoji or icon name. |
| `logo` | text | Storage key or URL of the logo's **Path**. |
| `logo_alt` | text | The logo's **Alternative text**, else the label of its link, else the `alt` of the file's media note. |
| `logo_name` | text | The logo's **Name**. |
| `logo_wordmark` | boolean | The logo's **Wordmark**: `true` when the website should hide the site title next to the logo. |
| `cover` | text | Storage key or URL of **Cover**. |
| `cover_alt` | text | **Cover alternative text**, else the label of the cover link, else the `alt` of the file's media note. |
| `home_path` | text | Address of the language's home page, the page its **Home page** links to. Without one the reader may read, the main language's home page. Empty if the reader may read neither. |

## cms_redirects

One row per former address.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `from_path` | text | The former address. |
| `to_path` | text | The current path of the note. |
| `status` | integer | Always `301`. |
| `lang` | text | The language of the note the redirect leads to. |

Former addresses come from two sources:

- Every address a published note had before: after a rename, a new `slug`, a new parent (another `up`, or a move to another folder), a new address prefix, a new `lang`, another main language or another **Language prefix**. They are kept across updates of the setup SQL.
- Each `aliases` value. A value that starts with `/` is used as it is. Any other value is slugified and replaces the last part of the current path: `Starter feeding` on `/en/posts/feed-your-starter` gives `/en/posts/starter-feeding`.

An address that a note holds now is never a redirect. A reader sees only redirects to notes they can see.

## cms_relations

One row per value of a link property, such as `authors` or `category`, where both the note and the collection entry have an address the reader may open. Values that are not entries of the property's collection are never listed.

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `lang` | text | Language of the note. |
| `source` | text | Path of the note that has the property. |
| `property` | text | Name of the link property. |
| `position` | integer | Place of the value in the property, from 1. |
| `target` | text | Path of the collection entry. |

Read it in both directions: the posts of an author are the rows whose `target` is the author's path. Entries of collections without pages have no path, so they are only in `cms_entries.relations`.

## cms_tags

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `lang` | text | Language. |
| `tag` | text | The tag. |
| `entries` | integer | Number of pages and content notes with this tag that the reader can see. |

## cms_issues

Editors only. The codes are listed in [[Problem codes]].

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `path` | text | Vault path of the note, or of the settings file. Empty when the settings file is missing or processing the whole site failed. |
| `scope` | text | `note` or `site`. |
| `code` | text | Problem code. |
| `message` | text | Description of the problem. |

## cms_logs

Editors only. One row per log record of the plugin, newest first. The database reads the records from the plugin's log files after SupaBase Jump syncs them, each record once. A row stays when its log file is deleted, until it is older than **Keep database log rows** ([[Folders and settings]]). Lines of a log file that are not log records are left out and reported as `bad-log` ([[Problem codes]]).

| Column | Type | Content |
|---|---|---|
| `site` | text | Site key. |
| `ts` | timestamptz | When the plugin logged it. |
| `level` | text | `trace`, `debug`, `info`, `warning`, `error` or `fatal`. |
| `category` | text | `supabase-cms.<area>`, such as `supabase-cms.check`. The areas are listed under Logging in [[Folders and settings]]. |
| `message` | text | The message, with its values filled in. |
| `props` | jsonb | The record's properties. Secrets are written as `[redacted]`. |
| `device` | text | Code of the device that wrote the record. |
| `session` | text | Code of one start of the plugin on that device. |
| `seq` | bigint | Number of the record within its session, from 1. |
| `file_path` | text | Vault path of the log file the record came from. |

## Files

Attachments stay in SupaBase Jump's private bucket `vault-attachments`. The setup SQL adds one read policy to it, `CMS: media of published content`: a reader can read an object while a note that reader may read links to it or embeds it, or while it is the site's favicon, logo or cover. So the files of members-only notes are for members, and editors read every file of the site. A media note's `file` link does not count. Nothing else in the bucket is readable.

| Use | Request |
|---|---|
| Download | `GET <project URL>/<download>` |
| Resized image | `GET <project URL>/<render>?width=800` |

Send the anon key in the header `apikey`, and `Authorization: Bearer <token>` with the signed-in user's access token, or the anon key for anyone. SupaBase Jump uploads every file as `text/plain`, so take the file type from `mime`. Resizing needs Supabase's image transformation in the project.

## cms_resolve

`cms_resolve(p_site text, p_path text)` returns what is at one address, as the reader may see it, in one call. Call it with `supabase.rpc('cms_resolve', { p_site, p_path })`. Anyone may call it.

The address is normalised first: lower case, a leading `/`, no trailing `/`. The function then looks for a note, a listing, a former address or alias, a language's own address without a home page, and a members-only note, in that order, and returns a JSON object whose `kind` says what it found:

| `kind` | Other fields | Meaning |
|---|---|---|
| `entry` | `lang`, `entry` (the row of `cms_entries`), `links` (its rows of `cms_links`), `media` (the rows of `cms_media` for the files it uses: cover, banner, social image, image icon, and the files it embeds or links) | A note the reader may read. |
| `listing` | `lang`, `area` (`content` or `collection`), `base`, `title`, `description` (as in `cms_paths`) | The list of a content base or collection. |
| `redirect` | `to_path`, `status` | `301`: a former address or an alias. `302`: the address of a language without a home page of its own the reader may read, such as `/de`; `to_path` is the main language's home page. |
| `login-required` | none | A published members-only note, and the reader is not a member. A former address or alias of a members-only note answers `login-required` for a reader who is not a member, like its current address. |
| `not-found` | none | Nothing the reader may see. Also the answer to an empty or invalid input: the function never raises an error. |

`login-required` says only that a members-only note has this address; it reveals nothing else about the note. A draft is `not-found` for anyone but an editor. To call it as a member or editor, send the reader's session; see [[Read your content from a website]].

## Functions

For the database owner, in the SQL editor. They cannot be called with the anon key.

| Function | Returns | What it does |
|---|---|---|
| `cms.register_site(p_vault_id text, p_key text default null)` | integer | Makes a synced vault a site, or changes its key, then processes it again. Returns the number of entries, media notes not counted. A new site gets the slugified vault ID as its key; a `null` key keeps the current one. Fails if the vault has no synced files yet. |
| `cms.reprocess(p_vault_id text)` | integer | Reads the settings again and processes the whole site from the synced files. Returns the number of entries, media notes not counted. |

## Example

The newest posts of Crumb & Co (registered with `select cms.register_site('<vault id>', 'crumb-co');`), with supabase-js and the anon key:

```js
const { data: posts } = await supabase
  .from('cms_entries')
  .select('path, title, description, date, cover, cover_alt, relations')
  .eq('site', 'crumb-co')
  .eq('area', 'content')
  .eq('base', 'posts')
  .eq('lang', 'en')
  .eq('depth', 0)
  .order('date', { ascending: false });
```

The same in SQL:

```sql
select path, title, date
from cms_entries
where site = 'crumb-co' and area = 'content' and base = 'posts' and lang = 'en' and depth = 0
order by date desc;
```

Every page of one multipage post (the start page first; for reading order, build the tree from `parent` and `position`):

```sql
select path, title, depth, position
from cms_entries
where site = 'crumb-co' and post = '/en/posts/sourdough-basics'
order by depth, position;
```

A complete website built on these views is shown in [[Read your content from a website]].
