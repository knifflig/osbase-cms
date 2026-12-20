# The docs: where they live and how their pages are saved

The documentation of oBase CMS is content of the CMS itself: the **pages** of the plugin's own
website. The development vault `./vault` is that website's CMS, and its settings are in
`vault/.obsidian/plugins/supabase-cms/data.json`. Every docs page is a CMS page and follows
`cms-syntax.md`; this file adds what is special about the docs. How to *write* the pages (Diátaxis,
arc42, readers, review) is the `write-docs` skill's job.

## Contents

1. Where the docs live
2. Structure and addresses
3. Frontmatter of a page
4. Body, links and images
5. Example notes shown inside a page
6. The menu
7. Complete example: landing page, section, page
8. After writing: check and sync

## 1. Where the docs live

The docs exist once: as notes in `vault/pages/`, with their images in `vault/pages/_attachments/`.
The vault is not in git: it is a local copy that SupaBase Jump syncs from the development Supabase,
where the docs live. Edit them there and nowhere else; once the website is live, read them at
https://knifflig.github.io/obsidian-supabase-cms/. This skill's `references/docs` is a link to
`vault/pages`, so it resolves only where the vault is synced.

The vault (`./vault`, synced to the development Supabase) is the site's CMS, English only, with the
feature **Multipage content** off. Besides the docs it holds the project's news, **Updates** (the
content base `posts`: folder `content/posts/`, address prefix `updates`, listing title "Updates", e.g.
`Introducing oBase CMS.md` at `/en/updates/introducing-obase-cms`), the collections `authors`
(`Henry Zehe`) and `categories` (`Releases`), an empty `media` collection, and the draft footer pages.
The site uses the oBase CMS brand: title `oBase CMS`, favicon `pages/_attachments/favicon.svg`, logo
`pages/_attachments/wordmark.svg` with **wordmark** on; the Obsidian CSS snippet
`vault/.obsidian/snippets/obase-brand.css` styles the editor. There is no hero or banner image: no page
shows or mentions one. It holds no example content: examples exist only inside the
pages (section 5). Plugin users never have these notes or settings; never tell readers they need them.

## 2. Structure and addresses

The docs are pages, so folders with a folder note nest them. There are two top-level sections:
**Start** (the tutorials) and **Docs**, which has four parts: **How-to** (how-to guides),
**Reference**, **Explanation** (all Diátaxis) and **Architecture** (arc42). The **header menu** lists
them because the settings list them (section 6), not because of their folder.

| Note | Path below `vault/pages/` | Address |
|---|---|---|
| Landing page (the language's home page, setting Website → Home page `pages/home.md`) | `home.md` | `/en` |
| Section note | `Start/Start.md` (`order` 1), `Docs/Docs.md` (`order` 2) | `/en/start`, `/en/docs` |
| Tutorial | `Start/<Page title>.md`, e.g. `Start/Publish your first post.md` | `/en/start/publish-your-first-post` |
| Part note under Docs | `Docs/How-to/How-to.md`, `Docs/Reference/Reference.md`, `Docs/Explanation/Explanation.md`, `Docs/Architecture/Architecture.md`, `order` 1–4 in that order | `/en/docs/how-to`, `/en/docs/reference`, `/en/docs/explanation`, `/en/docs/architecture` |
| Page in a part | `Docs/<Part>/<Page title>.md`, e.g. `Docs/How-to/Add your own collection.md` | `/en/docs/how-to/add-your-own-collection` |
| Footer page (drafts) | `Contact.md`, `Imprint.md`, `Privacy policy.md` | `/en/contact`, … once published |

- A section's or part's note is named exactly like its folder (a folder note), so it is the parent of
  the folder's other pages (and `Docs.md` the parent of the four part notes). Without it the pages lose
  that level of their address.
- A new tutorial goes in `vault/pages/Start/`; a new docs page goes in the folder of its part, e.g.
  `vault/pages/Docs/How-to/`.
- Pages of a section or part are ordered by `order` 1, 2, 3 … (then title): their `position` in
  `cms_entries`, and (for Start) the order Autodiscover gives its sub-items in the header menu. There
  is no `prev`/`next` chain (that needs Multipage content); section and part notes and the landing
  page link onward in their bodies.
- Architecture has one page per arc42 chapter, `order` 1–12 in arc42's order (Introduction and goals …
  Glossary).
- **Note names are unique across the whole vault**, docs, Updates posts, entries and footer pages together. Use
  specific names: `Install the plugin`, not `Install`. Same for image file names.
- In Obsidian, **New page below this one** on a section or part note creates a draft page in its
  folder, without `up`.

## 3. Frontmatter of a page

| Property | Rule |
|---|---|
| `title` | At most 60 characters. The site shows it; the body does not repeat it. |
| `description` | Plain summary, 50–160 characters (count them). Quote it if it contains `: `. |
| `draft` | `false` when the page is ready. |
| `order` | Number: on `Start.md`/`Docs.md` their place in the top level (1, 2), on a part note its place under Docs (1–4), on a page its place in its section or part. The landing page has none. |
| `cover`, `coverAlt` | Optional; the docs use none (no hero or banner image). |
| `tags` | Optional simple list. |

No `date` (pages need none), no `audience`, no `prev`/`next`/`same` (they need Multipage content:
`multipage-off`), no `up` (the folders nest the pages), no `type`, no nested values. Set `slug` only if
the file name gives a bad address. Delete the starting properties a new page gets that the docs do not
use (`up`, empty `cover`/`coverAlt`).

## 4. Body, links and images

- No H1; open with one or two sentences saying what the reader gets. Headings from `##`.
- Lists, tables, fenced code blocks with a language. No HTML, callouts, Dataview, note embeds,
  footnotes.
- Links to other pages as wikilinks: `[[Publish your first post]]` or `[[Publish your first post|publish a
  post]]`, only to notes that exist (stubs count). This includes the Architecture pages:
  `[[Building block view]]`. External links as markdown links.
- Images go into `vault/pages/_attachments/` and are embedded with alt text:
  `![[check-all-content-window.png|The Check window listing two problems]]`. An image used on several
  pages can get a media note in `collections/media/` instead.

## 5. Example notes shown inside a page

When a page shows a note, put it in a ```` ```markdown ```` block, and say where the file goes
(`content/posts/Feed your starter.md`). Examples exist only in code blocks and screenshots, never as
notes in the vault. Each example must itself be a valid CMS note **for the folder it names**: no
`type`, flat frontmatter, quoted wikilinks, a `date` on content notes, a description of 50–160
characters on pages and content, `draft: false` if it is meant to be public, alt text on images, link
properties only with entries of their collection. Use one consistent example site across the docs
(Crumb & Co, a baking blog by Mia Baker; categories such as `Bread`) so later examples build on earlier
ones. Site and menus are shown as settings (the settings tab), never as notes. An example may use a
feature this vault has off (e.g. Multipage content), as something the reader turns on.

## 6. The menu

The menus are settings (Settings → Pages → Menus), and they show exactly their items. A menu has
items and one level of sub-items. The **header** menu's items, in order:

1. **Start** (target `pages/Start/Start.md`), with the tutorials as **sub-items** (vault paths, empty
   labels, filled by **Autodiscover**);
2. **Docs** (target `pages/Docs/Docs.md`), with the four part notes as sub-items
   (`pages/Docs/How-to/How-to.md`, `pages/Docs/Reference/Reference.md`,
   `pages/Docs/Explanation/Explanation.md`, `pages/Docs/Architecture/Architecture.md`). The pages
   below the parts are not in the menu: each part's own note lists them;
3. **Updates** (target `posts`, the content base's listing `/en/updates`);
4. **GitHub** (URL `https://github.com/knifflig/obsidian-supabase-cms`).

The **footer** menu lists `pages/Contact.md`, `pages/Imprint.md`, `pages/Privacy policy.md`; they
appear on the website once published.

A new docs page in a part under Docs needs no menu change; link it from its part's note instead. A new
tutorial, or one renamed or moved outside Obsidian, appears in the menu only once Start's item lists
it: open Settings → Pages → Menus → header → Start and click **Autodiscover** (it adds new pages, and
asks before it removes ones that are gone), or add a sub-item with the page's vault path in
`vault/.obsidian/plugins/supabase-cms/data.json` (the plugin reloads it when the file changes on disk),
in the place its `order` gives it. Autodiscover appends new pages after the existing sub-items; to
re-sort by `order`, empty the sub-items and run Autodiscover again. A page renamed or moved in
Obsidian keeps its sub-item: the plugin updates the path in the settings.

## 7. Complete example: landing page, section, page

The outer fences use `~~~~` only so this file can show inner ```` ``` ```` blocks; in the vault each
file is just its content.

`vault/pages/home.md` → `/en`

~~~~markdown
---
title: oBase CMS
description: Publish your Obsidian notes as a website with oBase CMS. Start with the tutorials, then find tasks, details and background.
draft: false
---
oBase CMS turns the notes in your Obsidian vault into the content of a website.

- New here? Follow the [[Start]] in order.
- Want to get one thing done? Pick a task in the [[How-to]].
- Need an exact name or value? Look it up in the [[Reference]].
- Want to know how it works? Read the [[Explanation]].
- Changing the plugin or the SQL? Start with the [[Architecture]].
~~~~

`vault/pages/Start/Start.md` → `/en/start`

~~~~markdown
---
title: Start
description: Three short lessons that take you from an empty setup to a small site with a post, pages and a menu.
draft: false
order: 1
---
Follow these lessons in order. Start with [[Set up oBase CMS]].
~~~~

`vault/pages/Start/Publish your first post.md` → `/en/start/publish-your-first-post`

~~~~markdown
---
title: Publish your first post
description: Write one post in Obsidian, untick draft, sync it, and find it in your Supabase project as published content.
draft: false
order: 2
---
In this tutorial you write the first post of Crumb & Co and publish it.

## Write the post

1. Open the command palette and run **SupaBase CMS: New note in…**. Choose **Content: posts**, type
   the title `Feed your starter` and press Enter.
2. Fill in **description** with one or two sentences.

![[post-new-note-command.png|The command palette with SupaBase CMS: New note in… selected]]

Your note in `content/posts/Feed your starter.md` now reads like this:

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

## 8. After writing: check and sync

1. **Check all content** in the dev vault: no problem anywhere in the vault (`node scripts/dev-vault.mjs
   eval "app.commands.executeCommandById('supabase-cms:check-all')"`, then read
   `document.querySelector('.modal')?.innerText`).
2. `node scripts/dev-vault.mjs sync`; in the development database (`supabase_get_project_url` must be the
   `obsidian` workspace):
   - `cms_issues` has no rows at all;
   - `cms_entries` lists every docs page with the expected `path`, `parent` and `position`: `home.md` at
     `/en` with no parent; Start at `/en/start` and Docs at `/en/docs`, both with no parent and
     `position` 1 and 2; each tutorial at `/en/start/<slug>` with `parent` Start; each part at
     `/en/docs/<part>` with `parent` Docs and `position` 1–4; each page in a part at
     `/en/docs/<part>/<slug>` with `parent` its part;
   - `cms_menus` for `header` and `en` lists at depth 0 Start, Docs, Updates, GitHub in that order,
     with the tutorials at depth 1 below Start in their `order` and How-to, Reference, Explanation,
     Architecture at depth 1 below Docs (`parent` = the item's `position`); a tutorial missing there
     needs Autodiscover on Start's item (section 6).
