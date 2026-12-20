---
title: Write a multipage book
description: Build a handbook as one post with a start page, sections and pages in reading order, with nested addresses and previous and next links.
draft: false
order: 10
---
A multipage post is one post made of several pages: a start page, optional sections, and pages in a fixed reading order. It lives in a folder of its own. This guide builds the Crumb & Co `Bread handbook`. Multipage posts are a feature that is off by default; until you turn it on, subfolders of a content base change nothing and the commands below are missing.

The folders give the book its structure and its addresses:

```text
content/posts/Bread handbook/
├── Bread handbook.md          start page   /en/posts/bread-handbook
├── Starter/
│   ├── Starter.md             section      /en/posts/bread-handbook/starter
│   ├── Make a starter.md      page         /en/posts/bread-handbook/starter/make-a-starter
│   └── Keep it alive.md       page         /en/posts/bread-handbook/starter/keep-it-alive
└── Baking/
    ├── Baking.md              section      /en/posts/bread-handbook/baking
    └── Shape the dough.md     page         /en/posts/bread-handbook/baking/shape-the-dough
```

- The **start page** is the note named exactly like the book's folder.
- A **section** is a subfolder with a note of its own name inside it, called a folder note. That note is the section's page, and the other notes in the folder hang below it.
- A subfolder without a folder note adds no level: its notes hang below the nearest folder note above.

Folder names never appear in addresses. The addresses come from the slugs of the start page, the section pages and the pages.

## Turn on Multipage content

Multipage content needs the community plugin Folder notes. With it, clicking a folder in the file list opens its start page or section page.

1. Open Settings → SupaBase CMS → **Features** → **Multipage content**. Under **Complementary plugins**, click **Install** next to Folder notes, or **Enable** if it is already installed.
2. On the plugin's page that opens, install Folder notes if needed and enable it.
3. Back on **Multipage content**, switch on **Use multipage content**. If Folder notes is not enabled, an alert says so and the switch stays off.

![[multipage-content-settings.png|The Multipage content page of the SupaBase CMS settings: Use multipage content switched on, the Folder notes settings line saying Folder notes is not running, Store attachments in folder switched on with the Attachments folder _attachments, and Folder notes under Complementary plugins, marked Required, with the buttons Autosetup and Enable]]

4. If the line **Folder notes settings** asks for changes, click **Autosetup** on the Folder notes row. It sets Folder notes up so that each folder note is named like its folder and sits inside it.
5. If each book should keep its images in its own folder, switch on **Store attachments in folder**. Images you add to a page of the book then go into the book's `_attachments` folder, here `content/posts/Bread handbook/_attachments`, instead of `content/posts/_attachments`. **Attachments folder** sets the name of that folder inside each book.

## Create the book

6. Run **SupaBase CMS: New multipage post in…**, choose **Content: posts** and type `Bread handbook`. The plugin creates the folder `content/posts/Bread handbook` with the start page `Bread handbook.md` inside it, and the book's attachments folder if you switched that on. Then it opens the start page.
7. Fill in the start page like any post: a **description** and a short introduction.

`content/posts/Bread handbook/Bread handbook.md`, with the empty properties left out:

```markdown
---
title: Bread handbook
description: Everything you need to bake bread at home, from a fresh sourdough starter to shaping and baking your first loaf.
date: 2026-12-19T09:00
draft: false
---
This handbook takes you from flour and water to a baked loaf, one step at a time.
```

## Add sections

There is no command for a new section. Make the folder and its note yourself:

8. In Obsidian's file list, right-click the folder `Bread handbook`, choose **New folder** and name it `Starter`.
9. Open the start page, run **SupaBase CMS: New page below this one** and type `Starter`. The new note gets the starting properties of a post. Drag it from the book's folder into the folder `Starter`. It is now `Starter/Starter.md`, the section's page.

Do the same for `Baking`.

## Add the pages

10. Open the section page `Starter` and run **New page below this one** for its first page, `Make a starter`. The page goes into the section's folder.
11. With `Make a starter` open, run **New chapter after this one** and type `Keep it alive`. The new page goes into the same folder.

![[new-chapter-command.png|The command palette with New chapter after this one selected]]

As in [[Write a series of posts]], the command links the new page to the open one with **prev** and **next**. If a page came after the open one, it now follows the new page. To insert a page between two others, run the command on the earlier one.

Run it on a page, not on the start page or a section page: a chain stays among the pages of one section. Use **New page below this one** there instead.

Every note of the book is a post. The commands give each new note a **date** (the moment you created it) and tick **draft**. Untick **draft** on each page when it is ready, including the start page and the section pages, so the book's start and sections are online too.

Don't use **up** in a book: posts nest only by folder, and **Check this note** reports **up** in a post as `not-registered`.

## Set the order

Pages with the same parent are sorted by **order** first (lowest first; none counts as 0), then by the **prev** and **next** chain, then by title. The chain alone is enough. If you also set **order**, set it on every page of the section and keep it in the same order as the chain. Sections are sorted the same way, so give them an **order** too.

A chain stays within one section: the first page has no **prev**, the last no **next**.

`content/posts/Bread handbook/Starter/Keep it alive.md`:

```markdown
---
title: Keep it alive
description: Feed your starter on a schedule that suits you, store it in the fridge between bakes and wake it up again in a day.
date: 2026-12-19T09:00
draft: false
order: 2
prev: "[[Make a starter]]"
---
A starter that lives in the fridge needs feeding once a week.
```

## Put the book in the menu

A menu shows only the items you list. Add an item to the header menu as in [[Build your menus]], with the start page as its **Target**, here `content/posts/Bread handbook/Bread handbook.md`. Then click **Autodiscover** on the item: it adds the section pages `Starter` and `Baking` as sub-items.

## Check the book

Run **Check all content**. With Multipage content on, a note in a subfolder of `content/posts` whose folder has no start page is reported as `missing-start-page` and gets no address. Add the start page, named exactly like the folder, or move the note out.

After a sync, `cms_entries` lists each page with its `parent`, its `position` among its siblings, and its `prev` and `next` as addresses. The column `post` holds the start page's address on every page of the book, so a website can list the book once and build its table of contents ([[Read your content from a website]]).

## Move or rename pages

Moving a page into another section changes its address, and the old address redirects to the new one ([[Rename a note without breaking links]]). If you rename a folder, rename its folder note to the same name. Otherwise the start page or the section page is lost, and its notes are reported as `missing-start-page` or move up a level.
