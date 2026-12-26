---
name: cms
description: The source of truth for how to use osBase CMS (this repo's Obsidian plugin `osbase-cms` plus the setup SQL in supabase/versions, on a vault synced by SupaBase Jump) - the vault layout (pages/, content/BASE/, collections/COLLECTION/, their attachments folders), the settings (Sync plugin and database setup, website with favicon, logo and languages, pages, the header and footer menus with sub-items and Autodiscover, content bases, collections, registered properties, defaults, Autosetup), every property, linking notes to collection entries, multipage posts as folders with a start page, nesting pages with up or folder notes, chapters with order/prev/next, addresses and the language prefix, publishing (draft, date, expires) and members-only notes (access), Check all content and the issue codes, the dashboard CMS.base and the complementary plugins' Autosetup, debug mode and the plugin's logs (cms_logs), and reading a site from the public cms_* views and cms_resolve (signed-in readers, draft previews). It also says where the docs live (the pages of the plugin's own website in the development vault) and how they are saved as CMS pages. Use it whenever you write, fix, review or explain a note, example, menu or doc page for this CMS, decide where a note or image goes, answer "how do I ... with osBase CMS", touch anything under vault/, or need any fact about what the CMS does, even if the request never says "CMS" or "osbase".
---

# osBase CMS: how to use it

osBase CMS turns an Obsidian vault into the content of a website. The writer works in Obsidian;
SupaBase Jump syncs every file to `public.vault_files` in Supabase; triggers from the setup SQL (the latest `supabase/versions/cms.vN.sql`)
turn the files into entries; a website reads them from the public `cms_*` views with the anon key.
The plugin `osbase-cms` holds the settings, writes new notes and checks them.

The plugin's id is `osbase-cms` and its name is **osBase CMS**, so its folder is
`.obsidian/plugins/osbase-cms/` and its commands start with `osBase CMS:` in the command palette.
1.0.0 was published under the id `supabase-cms` and the name SupaBase CMS (the registry rejects names
that start with "ob").

This skill describes the CMS **as the code has it now**. The code is the truth: when this skill and the
code disagree, the code wins, and you fix this skill (and say so). Where to look:

| Question | File |
|---|---|
| Settings, defaults, which folder makes a note what | `src/core/settings/` (`DEFAULT_SETTINGS`, `normalizeSettings`), `src/core/location/locate.ts`, `src/core/rules/` (`valueFits`, `nameProblem`) |
| Attachments folders, where new attachments go | `src/core/location/folders.ts` (`attachmentFolderFor`), `src/adapters/attachments.ts` |
| Menus, Autodiscover | `src/ui/settings/pages.ts`, `src/core/menus.ts`, `src/features/structure/menus.ts`; `public.cms_menus` in the setup SQL |
| Autosetup (folders, home page, footer pages in pages/footer, About us), complementary plugins' Autosetup | `src/features/structure/manage.ts` (`autosetup`), `src/features/setup/plugins.ts` |
| Dashboard `CMS.base`, Repair dashboard | `src/core/dashboard/base.ts`, `src/features/dashboard/commands.ts` |
| Built-in properties per kind of note | `src/core/schema/properties.ts` (`PROPERTIES`) |
| Rules for one note, issue codes | `src/core/schema/validate.ts`, `src/features/check/check.ts` |
| Command names | `src/features/*/commands.ts` |
| The website preview in Obsidian (Show on website, its commands, `website.place`, the build download, the lent sign-in) | `src/ui/website.ts`, `src/ui/views/website.ts`, `src/features/website/`, `src/adapters/website-host.ts`, `src/adapters/jump.ts`, `src/ui/settings/publishing.ts` |
| Settings tab | `src/ui/settings/` (`tab.ts` and a file per page) |
| New notes' starting properties | `src/core/templates.ts` |
| Addresses, visibility, views, issues across notes, created/updated and history, sharing drafts | the latest `supabase/versions/cms.vN.sql` (one full file per schema version; released ones never change) |
| The website API (views, columns, functions, version), its types | `supabase/tests/050_contract.sql`, `supabase/types.ts` |
| A real site's settings, the defaults | `vault/.obsidian/plugins/osbase-cms/data.json` (the plugin's own site), `supabase/fixtures/settings.json` (defaults) |
| Debug mode, log levels, log files, Show debug report | `src/core/settings/normalize.ts` (`normalizeLogging`), `src/log/`, `src/ui/settings/logging.ts`; `cms.ingest_log` in the setup SQL |

## The model in one screen

There are no note types, no `type` property, no site note and no menu notes. **The folder decides what a
note is**, and the settings decide which folders count:

```
vault/
├── pages/                    pages: address /en/<slug>
│   ├── home.md               home page of the main language (/en): the setting Website → Home page
│   ├── home.de.md            home page of another language (/de), if the site has one
│   ├── About.md              a page: /en/about
│   ├── Guide/Guide.md        a section (folder note): /en/guide; Guide/Install.md: /en/guide/install
│   ├── About us.md           draft header page made by Autosetup: /en/about-us
│   ├── footer/Contact.md, Imprint.md, Privacy policy.md   draft footer pages made by Autosetup (/en/contact …)
│   └── _attachments/         new images of pages go here (notes here are not pages)
├── content/                  the content folder: one folder per registered content base
│   └── posts/                content base "posts" (the default): address /en/posts/<slug>
│       ├── Hello.md          a single post
│       ├── My book/          a multipage post: start page My book.md, pages, sections
│       └── _attachments/     new images of this base's notes
├── collections/              one folder per registered collection, each with its own _attachments/
│   ├── authors/              entries; public: own pages at /en/authors/<slug>
│   ├── categories/           entries; public and nested (subcategories with up)
│   └── media/                media notes: alt text, caption, credit and size of an attachment
└── .obsidian/plugins/osbase-cms/data.json   the settings, synced by Jump, read by the database
```

- **Pages** are standalone pages (`pages/`). **Content notes** are the notes of a content base (posts,
  or any base the owner adds, e.g. `recipes`). **Entries** are the notes of a collection: things that
  content links to (authors, categories, or the owner's own such as `audience`). **Media notes** are the
  entries of the built-in `media` collection.
- **Only registered folders are processed.** A note outside `pages/`, outside a registered content base
  or collection, or inside an attachments folder (of the pages, a base, a collection or a multipage
  post) is not part of the site (the plugin reports `not-processed`). New attachments of a CMS note go
  to its area's attachments folder by themselves (`pages/_attachments`, `content/posts/_attachments`,
  `collections/authors/_attachments`); other notes keep Obsidian's own attachment setting. With the
  feature Multipage content on (Settings → Other features; needs Folder notes), in a content base a
  subfolder is a **multipage post** and needs a start page named like the folder (`posts/My book/My book.md`), or its notes get no address (`missing-start-page`).
- **Only registered properties are processed.** The built-in properties of the note's kind, plus the
  properties the settings register; anything else is ignored (`not-registered`).
- **Entries are notes, links are properties.** To give posts an audience, the owner registers a
  collection `audience` (notes `beginner`, `intermediate`, `expert`) and a link property `audience` on
  the posts base; a post then says `audience: "[[beginner]]"`. A value that is not an entry of that
  collection (`audience: guru`) is left out and reported as `unknown-entry`.
- **Website and menus are settings**, not notes: URL, languages (each with the site's title,
  description and home page), favicon, logo, cover, links, the listings' titles per language, and
  menus. Settings name notes and files by **vault path** (`pages/home.md`,
  `pages/_attachments/logo.svg`); a `[[link]]` is still accepted. A menu shows **exactly the items
  listed** in Settings → Pages → Menus, in list order: each item has a target (a note, a content base,
  a public collection or a URL), a label, a language and a list of **sub-items**; **Autodiscover** fills
  the sub-items from the folder of the target note. No folder and no property puts a page in a menu
  (there are no menu folders and no `menu` property). There is no `slug: index`: the home page is the
  setting.
- **Defaults can't be deleted or renamed**: the main language (the first of the languages; `en` (English) by default), menus `header` and `footer`, base `posts`,
  collections `authors`, `categories`, `media`, the base properties `authors`/`category`, the collection
  property `links`.
- **The CMS works in the vault on its own**: every setting and command works without SupaBase Jump.
  Connecting a database (Settings → Sync plugin) is the step up to syncing devices and a website.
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
means draft. `access: members` keeps a published note for signed-in readers. There is no `created`
or `updated` property: the database records both and each note's history; the owner can share drafts
with other users or by link without publishing them (`references/website.md`). Details, addresses and
ordering: `references/cms-syntax.md`.

## References: read the one you need

- `references/settings.md`: every setting with its default, how menus and Autodiscover work, the
  settings tab (Sync plugin with the Database steps, Website with Favicon and Logo, Pages with Menus,
  Content bases, Collections, Other features with their complementary plugins and Autosetup,
  Publishing with Previews, Show on website, Address on this computer, Live update, Theme (Colours,
  Fonts, Custom CSS) and Use custom app, Logging),
  registering bases, collections and properties, Autosetup, the dashboard, the commands, the database
  setup. Read when a task touches configuration or a command.
- `references/cms-syntax.md`: how to write any CMS note: properties per kind, frontmatter rules, links
  and their resolution, link properties, images and media notes, multipage posts, nesting, chapters and order,
  addresses, publishing and dates, languages, redirects, plus complete example notes. Read before you
  write or review a note or an example note.
- `references/checks.md`: **Check this note**, **Check all content**, and every issue code with its
  cause and fix. Read when something does not publish or a check reports a problem.
- `references/website.md`: the `cms_*` views, their columns, the API version, visibility, images
  through Storage, queries a website runs, the website app (branch `webapp`, pinned in `pkg/webapp/`) and how **Show on website** shows it
  in Obsidian. Read for anything about reading the content from a website.
- `references/user-guide.md`: where the docs live (`vault/pages`: the landing page, `pages/Start/`
  for the tutorials and `pages/Docs/<Part>/` for How-to, Reference, Explanation and Architecture), how
  their pages are saved as CMS pages, structure, addresses and the header menu, a complete example,
  and the checks afterwards. Read before you write, move or check any docs page.
- `references/docs/`: a link to `vault/pages`, the docs themselves. Use it to see what the docs
  currently tell readers; edit them there (see `user-guide.md`). Parts
  of it may still describe older models (note types, site and menu notes, menu folders such as
  `pages/main/`, the `menu` property, `up` in content); this skill and the code win over it.

## Rules that catch most mistakes

1. Put the note in the right folder; there is no other way to say what it is. To show a page in a
   menu, list it in the menu's settings (an item or a sub-item; Autodiscover on its parent item).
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

`./mockups` is the session's development vault (gitignored: Crumb & Co, seeded by `scripts/session.sh` from a pinned commit of the
`mockups` branch and synced under the session's own vault id to the session's stack, by default the `osbase-cms-dev` Coder workspace;
data there is disposable). Control it with `node scripts/dev-vault.mjs
status|sync|eval '<js>'`. Run a command: `node scripts/dev-vault.mjs eval
"app.commands.executeCommandById('osbase-cms:check-all')"`, then read the modal with `node
scripts/dev-vault.mjs eval "document.querySelector('.modal')?.innerText"`. Before you query the
database, check `supabase_get_project_url`: it must be the session's stack (`stack` in `.setup-state/session.json`).
The session's CMS site is named by its vault id, `vaultId` in that file.

The vault is the CMS of osBase CMS's own website, English only, with Multipage content off: the
docs as pages (`pages/home.md`, `pages/Start/` and `pages/Docs/` with the parts `How-to/`,
`Reference/`, `Explanation/`, `Architecture/`, see `references/user-guide.md`), the project's news
**Updates** (content base `posts` in `content/posts/`, address prefix `updates`), the entries `Henry
Zehe` (authors) and `Releases` (categories), no media notes, and the draft footer pages
`pages/Contact.md`, `pages/Imprint.md`, `pages/Privacy policy.md`. Its favicon is
`pages/_attachments/favicon.svg`, its logo `pages/_attachments/wordmark.svg` (wordmark on); the CSS
snippet `vault/.obsidian/snippets/osbase-brand.css` styles the editor. Its settings are `vault/.obsidian/plugins/osbase-cms/data.json`.
It holds no example content and no deliberate problems: examples live only in the docs' code blocks,
and **Check all content** should report nothing.
