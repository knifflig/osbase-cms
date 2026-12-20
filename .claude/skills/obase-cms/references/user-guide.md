# The user guide: where it lives and how its pages are saved

The user documentation of SupaBase CMS is content of the CMS itself: a multipage book of **posts** in
the development vault, published like any other content. Every page is a CMS note and follows
`cms-syntax.md`; this file adds what is special about the book. How to *write* the pages (Diátaxis,
audience, review) is the `write-docs` skill's job.

## Contents

1. Where the book lives (two copies)
2. Structure and addresses
3. Frontmatter of a page
4. Body, links and images
5. Example notes shown inside a page
6. Menu entry
7. Complete example: three linked pages
8. After writing: check, sync, copy

## 1. Where the book lives (two copies)

| Copy | Path | Who changes it |
|---|---|---|
| Source (edit this one) | `vault/content/posts/obsidian-supabase-cms/` (notes), `vault/content/_attachments/obsidian-supabase-cms/` (images) | the doc writer |
| Repository copy | `docs/user-guide/` (notes), `docs/user-guide/_attachments/` (images) | only `node scripts/sync-docs.mjs` |

`node scripts/sync-docs.mjs` replaces the repository copy with the vault copy (files gone from the vault
go too); `node scripts/sync-docs.mjs --check` only reports differences and exits 1 if there are any. Never
edit `docs/user-guide` by hand. This skill's `references/docs` is a link to `docs/user-guide`.

The vault is the development vault (`./vault`, gitignored, synced to the development Supabase). The
book folder is **example content**: plugin users never have it and the plugin needs nothing from it.
Never tell readers they need it.

## 2. Structure and addresses

The book is one **multipage post** of content base `posts`, so the development vault has the feature
**Multipage content** on (Settings → Features; with it off, every page becomes a single post and each
`next`, `prev` or `same` reports `multipage-off`): the folder is the post, folder notes make
the start page and the sections, and the folders make the addresses (no `up`):

| Note | Path below the book folder | Address |
|---|---|---|
| Start page (title Documentation) | `obsidian-supabase-cms.md` | `/en/posts/obsidian-supabase-cms` |
| Section page | `Tutorials/Tutorials.md`, `How-to guides/How-to guides.md`, `Reference/Reference.md`, `Explanation/Explanation.md`, `order` 1–4 in that order | `/en/posts/obsidian-supabase-cms/tutorials` |
| Page in a section | `<Section>/<Page title>.md`, e.g. `Tutorials/Publish your first post.md` | `/en/posts/obsidian-supabase-cms/tutorials/publish-your-first-post` |

- The pages of one section form a chain: `order` 1, 2, 3 … and `prev`/`next` in the same order. The
  first page has no `prev`, the last no `next`. Chains do not cross sections; section pages and the
  start page link onward in their bodies.
- A section's note is named exactly like its folder; without it the section's pages hang directly below
  the start page. Never rename `obsidian-supabase-cms.md`: without the start page no page of the book
  has an address (`missing-start-page`).
- **Note names are unique across the whole vault**, including the example site around the book (it has
  notes such as `Guide`, `Publish`, `home`, `About`, `Contact`, `Tables`). Use specific names: `Install the plugin`,
  not `Install`. Same for image file names.
- In Obsidian, **New page below this one** (on a section page) creates a page in the section's folder;
  **New chapter after this one** (on a page) creates the next page beside it with `prev` and `next` set
  on it and its neighbours. Both start as drafts.

## 3. Frontmatter of a page

| Property | Rule |
|---|---|
| `title` | At most 60 characters. The site shows it; the body does not repeat it. |
| `description` | Plain summary, 50–160 characters (count them). Quote it if it contains `: `. |
| `date` | Required (content notes are never public without it). A past date, e.g. the day it was written: `2026-12-19`. |
| `draft` | `false` when the page is ready. |
| `audience` | `"[[beginner]]"`, `"[[intermediate]]"` or `"[[expert]]"`: a link property of the posts base to the dev vault's `audience` collection (`collections/audience/`). Anything else is `unknown-entry`. |
| `order` | Number, the position among siblings. |
| `prev`, `next` | Quoted wikilinks within the section, where they exist. |
| `tags` | Optional simple list. |

Do not set `slug` unless the file name gives a bad address. No `up` (content nests by folder, with Multipage content on; it is
`not-registered`), no `type`, no nested values. Other
properties only if they are built in for content notes or registered for posts (see `cms-syntax.md`).

The `audience` property needs the dev vault's settings (collection `audience`, link property `audience`
on posts). They are in `vault/.obsidian/plugins/supabase-cms/data.json`; if they are missing, every page
reports `not-registered`.

## 4. Body, links and images

- No H1; open with one or two sentences saying what the reader gets. Headings from `##`.
- Lists, tables, fenced code blocks with a language. No HTML, callouts, Dataview, note embeds,
  footnotes.
- Links to other pages as wikilinks: `[[Publish your first post]]` or `[[Publish your first post|publish a
  post]]`, only to notes that exist (stubs count). External links as markdown links. Never link the
  repository's developer docs (`docs/*.md`).
- Images go into `vault/content/_attachments/obsidian-supabase-cms/` and are embedded with alt text:
  `![[check-all-content-window.png|The Check window listing two problems]]`. An image used on several
  pages can get a media note in `collections/media/` instead.

## 5. Example notes shown inside a page

When a page shows a note, put it in a ```` ```markdown ```` block, and say where the file goes
(`content/posts/Feed your starter.md`). Each example must itself be a valid CMS note **for the folder it
names**: no `type`, flat frontmatter, quoted wikilinks, a `date` on content notes, a description of
50–160 characters on pages and content, `draft: false` if it is meant to be public, alt text on images,
link properties only with entries of their collection. Use one consistent example site across the book
(Crumb & Co, a baking blog by Mia Baker; categories such as `Bread`) so later examples build on earlier
ones. Site and menus are shown as settings (the settings tab), never as notes.

## 6. Menu entry

The book appears in the example site's main menu through the **settings** (Pages → Menus → main → Extra
items): target `[[obsidian-supabase-cms]]`, label `Documentation`, order 70. Only the start page is in
the menu; the menu's page tree comes from its folder `pages/main/`, not from content. Change it in the settings
tab, or edit `data.json` (the plugin reloads it when the file changes on disk).

## 7. Complete example: three linked pages

The outer fences use `~~~~` only so this file can show inner ```` ``` ```` blocks; in the vault each
file is just its content.

`obsidian-supabase-cms.md` → `/en/posts/obsidian-supabase-cms`

~~~~markdown
---
title: Documentation
description: Publish your Obsidian notes as a website with SupaBase CMS. Start with the tutorials, then find tasks, details and background.
date: 2026-12-19
draft: false
audience: "[[beginner]]"
---
SupaBase CMS turns the notes in your Obsidian vault into the content of a website.

- New here? Follow the [[Tutorials]] in order.
- Want to get one thing done? Pick a task in the [[How-to guides]].
- Need an exact name or value? Look it up in the [[Reference]].
- Want to know how it works? Read the [[Explanation]].
~~~~

`Tutorials/Tutorials.md` → `/en/posts/obsidian-supabase-cms/tutorials`

~~~~markdown
---
title: Tutorials
description: Three short lessons that take you from an empty setup to a small site with a post, pages and a menu.
date: 2026-12-19
draft: false
audience: "[[beginner]]"
order: 1
---
Follow these lessons in order. Start with [[Set up SupaBase CMS]].
~~~~

`Tutorials/Publish your first post.md` → `/en/posts/obsidian-supabase-cms/tutorials/publish-your-first-post`

~~~~markdown
---
title: Publish your first post
description: Write one post in Obsidian, untick draft, sync it, and find it in your Supabase project as published content.
date: 2026-12-19
draft: false
audience: "[[beginner]]"
order: 2
prev: "[[Set up SupaBase CMS]]"
next: "[[Add pages and a menu]]"
---
In this tutorial you write the first post of Crumb & Co and publish it.

## Write the post

1. Open the command palette and run **SupaBase CMS: New note in…**. Choose **Content: posts**, type
   the title `Feed your starter` and press Enter.
2. Fill in **description** with one or two sentences.

![[post-new-note-command.png|The command palette with SupaBase CMS: New note in… selected]]

Your note now reads like this:

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
---
Feed your starter the evening before you bake.
```

## Publish it

3. Untick **draft**.

Next: [[Add pages and a menu]].
~~~~

## 8. After writing: check, sync, copy

1. **Check all content** in the dev vault: no problem in the book folder (`node scripts/dev-vault.mjs
   eval "app.commands.executeCommandById('supabase-cms:check-all')"`, then read
   `document.querySelector('.modal')?.innerText`). The example site may keep its deliberate problems.
2. `node scripts/dev-vault.mjs sync`; in the development database (`supabase_get_project_url` must be the
   `obsidian` workspace): `cms_issues` has no rows with `path like 'content/posts/obsidian-supabase-cms/%'`;
   `cms_entries` lists every page with the expected `path`, `parent`, `position`, `prev`, `next` and
   `post` = `/en/posts/obsidian-supabase-cms`; `cms_menus` lists the book's menu item.
3. `node scripts/sync-docs.mjs`, then `node scripts/sync-docs.mjs --check` prints that
   `docs/user-guide` matches the vault.
