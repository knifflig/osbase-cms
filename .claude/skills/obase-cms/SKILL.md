---
name: obase-cms
description: The source of truth for how to use SupaBase CMS (this repo's Obsidian plugin `supabase-cms` plus supabase/cms.sql, on a vault synced by SupaBase Jump) - the vault layout (pages/, content/BASE/, collections/COLLECTION/, _attachments), the settings (website and languages, pages, generated menus, content bases, collections, registered properties, defaults), every property, linking notes to collection entries, multipage posts as folders with a start page, nesting pages with up or folder notes, chapters with order/prev/next, addresses and the language prefix, publishing (draft, date, expires) and members-only notes (access), Check all content and the issue codes, debug mode and the plugin's logs (cms_logs), and reading a site from the public cms_* views and cms_resolve (signed-in readers, draft previews). It also says where the user guide lives and how its pages are saved as CMS notes. Use it whenever you write, fix, review or explain a note, example, menu or doc page for this CMS, decide where a note or image goes, answer "how do I ... with SupaBase CMS", touch anything under vault/, or need any fact about what the CMS does, even if the request never says "CMS" or "obase".
---

# SupaBase CMS: how to use it

SupaBase CMS turns an Obsidian vault into the content of a website. The writer works in Obsidian;
SupaBase Jump syncs every file to `public.vault_files` in Supabase; triggers from `supabase/cms.sql`
turn the files into entries; a website reads them from the public `cms_*` views with the anon key.
The plugin `supabase-cms` holds the settings, writes new notes and checks them.

This skill describes the CMS **as the code has it now**. The code is the truth: when this skill and the
code disagree, the code wins, and you fix this skill (and say so). Where to look:

| Question | File |
|---|---|
| Settings, defaults, which folder makes a note what | `src/core/settings/` (`DEFAULT_SETTINGS`, `normalizeSettings`), `src/core/location/locate.ts`, `src/core/rules/` (`valueFits`, `nameProblem`) |
| Built-in properties per kind of note | `src/core/schema/properties.ts` (`PROPERTIES`) |
| Rules for one note, issue codes | `src/core/schema/validate.ts`, `src/features/check/check.ts` |
| Command names | `src/features/*/commands.ts` |
| Settings tab | `src/ui/settings/` (`tab.ts` and a file per page) |
| New notes' starting properties | `src/core/templates.ts` |
| Addresses, visibility, views, issues across notes | `supabase/cms.sql` |
| The website API (views, columns, functions, version), its types | `supabase/tests/050_contract.sql`, `supabase/types.ts` |
| Example settings | `vault/.obsidian/plugins/supabase-cms/data.json`, `supabase/fixtures/settings.json` (defaults) |
| Debug mode, log levels, log files, Copy debug report | `src/core/settings/normalize.ts` (`normalizeLogging`), `src/log/`, `src/ui/settings/logging.ts`; `cms.ingest_log` in `supabase/cms.sql` |

## The model in one screen

There are no note types, no `type` property, no site note and no menu notes. **The folder decides what a
note is**, and the settings decide which folders count:

```
vault/
├── pages/                    pages: address /en/<slug>; the folder per menu is not in the address
│   ├── home.md               home page of the main language (/en): the setting Website → Home page
│   ├── home.de.md            home page of another language (/de), if the site has one
│   ├── main/                 the pages of the menu "main" (About, Guide/Guide.md, ...)
│   ├── footer/               the pages of the menu "footer" (Contact, Imprint, Privacy policy)
│   └── _attachments/         images of pages (not pages themselves)
├── content/                  the content folder: one folder per registered content base
│   ├── posts/                content base "posts" (the default): address /en/posts/<slug>
│   │   ├── Hello.md          a single post
│   │   └── My book/          a multipage post: start page My book.md, pages, sections
│   └── _attachments/         images of content
├── collections/              one folder per registered collection
│   ├── authors/              entries; public: own pages at /en/authors/<slug>
│   ├── categories/           entries; public and nested (subcategories with up)
│   ├── media/                media notes: alt text, caption, credit and size of an attachment
│   └── _attachments/         images of entries
└── .obsidian/plugins/supabase-cms/data.json   the settings, synced by Jump, read by the database
```

- **Pages** are standalone pages (`pages/`). **Content notes** are the notes of a content base (posts,
  or any base the owner adds, e.g. `recipes`). **Entries** are the notes of a collection: things that
  content links to (authors, categories, or the owner's own such as `audience`). **Media notes** are the
  entries of the built-in `media` collection.
- **Only registered folders are processed.** A note outside `pages/`, outside a registered content base
  or collection, or inside an `_attachments` folder is not part of the site (the plugin reports
  `not-processed`). With the feature Multipage content on (Settings → Features; needs Folder notes), in a content base a subfolder is a **multipage post** and needs a start page named
  like the folder (`posts/My book/My book.md`), or its notes get no address (`missing-start-page`).
- **Only registered properties are processed.** The built-in properties of the note's kind, plus the
  properties the settings register; anything else is ignored (`not-registered`).
- **Entries are notes, links are properties.** To give posts an audience, the owner registers a
  collection `audience` (notes `beginner`, `intermediate`, `expert`) and a link property `audience` on
  the posts base; a post then says `audience: "[[beginner]]"`. A value that is not an entry of that
  collection (`audience: guru`) is left out and reported as `unknown-entry`.
- **Website and menus are settings**, not notes: URL, languages (each with the site's title,
  description and home page), icon, cover, links, the listings' titles per language, and menus. Each
  menu is generated from its folder `pages/<key>/` (a tree; `menu: false` hides a page) plus extra
  items (a note, a base, a public collection, a URL). Pages directly in `pages/` are in no menu. There
  is no `slug: index`: the home page is the setting.
- **Defaults can't be deleted or renamed**: the main language (the first of the languages; `en` (English) by default), menus `main` and `footer`, base `posts`,
  collections `authors`, `categories`, `media`, the base properties `authors`/`category`, the collection
  property `links`.
- **The database reads the settings** from the synced `data.json`. SupaBase Jump's option "Sync
  settings, themes and plugins" must be on, or nothing is processed (`no-settings`).

## What a note needs to be public

| Kind | Public when |
|---|---|
| Page | `draft: false`, a free address, `date` absent or past, `expires` absent or future |
| Content note | as a page, **and** it has a `date` (content without a date is never public); in a post folder, the post has a start page |
| Collection entry | not `draft: true` (entries are live unless they say so), `date`/`expires` as above; own page only if the collection is public |
| Media note | while the attachment it describes is used by public content |

New pages and content notes start with `draft: true`. Missing `draft` on a page or content note also
means draft. `access: members` keeps a published note for signed-in readers. Details, addresses and
ordering: `references/cms-syntax.md`.

## References: read the one you need

- `references/settings.md`: every setting with its default, how menus are generated, the settings tab
  (Website, Pages with Menus, Content bases, Collections, Features with their complementary plugins, Logging, Database), registering bases, collections and
  properties, the commands, the database setup. Read when a task touches configuration or a command.
- `references/cms-syntax.md`: how to write any CMS note: properties per kind, frontmatter rules, links
  and their resolution, link properties, images and media notes, multipage posts, nesting, chapters and order,
  addresses, publishing and dates, languages, redirects, plus complete example notes. Read before you
  write or review a note or an example note.
- `references/checks.md`: **Check this note**, **Check all content**, and every issue code with its
  cause and fix. Read when something does not publish or a check reports a problem.
- `references/website.md`: the `cms_*` views, their columns, the API version, visibility, images
  through Storage, and queries a website runs. Read for anything about reading the content from a website.
- `references/user-guide.md`: where the user guide (the docs book) lives, how its pages are saved as
  CMS notes, its structure and a complete example, and the copy into `docs/user-guide`. Read before you
  write, move or check any page of the user documentation.
- `references/docs/`: a link to `docs/user-guide`, the repository copy of the user guide. Use it to see
  what the docs currently tell readers. The vault copy is the one to edit (see `user-guide.md`). Until
  the guide is rewritten for this model, parts of it may still describe older ones (note types, site and
  menu notes, menu levels, `up` in content); this skill and the code win over it.

## Rules that catch most mistakes

1. Put the note in the right folder; there is no other way to say what it is.
2. Frontmatter is flat: text, number, checkbox, date, or a simple list. No nested objects.
3. Wikilinks in frontmatter are quoted: `next: "[[Queries]]"`. Unquoted `[[x]]` is a YAML list.
4. Note names are unique in the vault, or links become `ambiguous-link`.
5. Content notes need a `date`; pages and content need a `description` of 50–160 characters and a title
   of at most 60 (else `metaTitle`).
6. Every image has alternative text: `![[photo.png|What it shows]]`, `coverAlt`/`bannerAlt`, or a media
   note's `alt`.
7. Set `draft: false` when the note is ready.
8. A property that links to entries must be registered in the settings for that area, and its values
   must be notes of that collection.
9. After a change: run **Check all content** in Obsidian, sync, and look at `cms_issues` for what only
   the database finds (taken addresses, loops in `up`, ambiguous links).

## Working in this repository's development vault

`./vault` is the development vault (gitignored, synced to the development Supabase, the `obsidian`
Coder workspace; data there is disposable). Control it with `node scripts/dev-vault.mjs
status|sync|eval '<js>'`. Run a command: `node scripts/dev-vault.mjs eval
"app.commands.executeCommandById('supabase-cms:check-all')"`, then read the modal with `node
scripts/dev-vault.mjs eval "document.querySelector('.modal')?.innerText"`. Before you query the
database, check `supabase_get_project_url`: it must be the `obsidian` workspace.

The vault holds an example site (the multipage post `Postgres basics`, pages `home`, `home.de`, `main/About`,
`main/Guide` with folder notes, the footer pages, the `audience` collection) and the user guide (a multipage post, see
`references/user-guide.md`). Some example notes have deliberate problems to show the
checks; do not "fix" them unless asked.
