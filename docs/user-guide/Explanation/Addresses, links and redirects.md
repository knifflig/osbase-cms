---
title: Addresses, links and redirects
description: How SupaBase CMS turns notes into web addresses, resolves links the way Obsidian does, and redirects old addresses after a rename.
draft: false
order: 3
---
Every published note with a page gets an address, such as `/en/posts/feed-your-starter`, and every link between notes has to end up at one. This page explains where addresses come from, how a link finds its target, and why an address you once published keeps working after you rename the note.

## Where an address comes from

An address has up to four parts: a language prefix, the address prefix of the note's content base or collection, the slugs of the notes above it, and its own slug.

The slug is the last part. It comes from the file name unless the note sets `slug`: lower case, `ä ö ü ß` written as `ae oe ue ss`, and every other run of characters outside `a-z` and `0-9` turned into one hyphen. `Feed your starter.md` becomes `feed-your-starter`, and a German `Über uns.md` becomes `ueber-uns`.

The address prefix comes from the settings, not from the folder. Pages have none: `pages/About.md` lives at `/en/about`. Menus play no part in an address. They are lists in the settings, so adding a page to the header menu or moving it to the footer changes no file and no URL. Each content base has its own **Address prefix**, by default its name, so posts live under `/en/posts` and a base `recipes` that Mia adds lives under `/en/recipes`. A collection's entries get addresses only when **Entries get their own pages** is on, under the collection's prefix, such as `/en/authors/mia-baker`. Entries of other collections and media notes have no address at all.

If you change a base's prefix in the settings, every address in that base changes with it, and the old ones redirect (see below).

## The home pages

Each language's home page is a setting in the **Website** settings: **Home page** names a page for each language by its vault path, by default `pages/home.md` for the main language and, once you add German, `pages/home.de.md` for German. That page gets the language's own address, `/en` or `/de`. Because the setting names the page, the database knows when a language has none, and it reports an empty **Home page** of the main language as `missing-home`.

German may not have a home page of its own yet: the setting is empty, or `home.de.md` is still a draft. Then `/de` redirects to the English home page with status 302, a temporary redirect. A permanent 301 would stay in browsers' caches, and `/de` would keep leading to `/en` after the German home page is published. With 302 the redirect ends as soon as the German page is public.

## Nesting

A nested note's address is its parent's address plus its own slug. Which note is the parent depends on the area.

Content nests by folder, once you turn on the feature **Multipage content**. Then a folder in a content base is a multipage post, and the note named like the folder is its start page. Mia's `Bread handbook` is one: its start page `Bread handbook.md` lives at `/en/posts/bread-handbook`, the section note `Starter/Starter.md` at `/en/posts/bread-handbook/starter`, and the page `Starter/Keep it alive.md` at `/en/posts/bread-handbook/starter/keep-it-alive`. The folder names themselves never appear; only the slugs of the start page and the section notes do. A folder and its folder note belong together: rename one without the other, and the note stops being the folder's start page or section. Without a start page, every page of the post reports `missing-start-page` and loses its address. [[Write a multipage book]] shows how to build one. With the feature off, every note in a content base is a single post at `/en/posts/<slug>`, whatever folder it is in.

Pages follow their folders. A page sits below the folder note of the nearest folder above it, the note named like that folder, unless its own `up` says otherwise. So `pages/Guide/Guide.md` lives at `/en/guide` and `pages/Guide/Install.md` at `/en/guide/install`. A subfolder without a folder note changes nothing in the address, so you can sort pages into such folders without breaking a URL. Entries nest with `up`, and only when their collection has **Entries can nest** on, as `categories` has by default. So "Bread" with `up: "[[Recipes]]"` lives at `/en/categories/recipes/bread`.

Nesting stays within one area and one base. A page whose `up` names a post doesn't nest and keeps its top-level address, because a chain that jumped between bases would give the page an address under another base's prefix. If an `up` chain goes round in a circle, the notes in it get no address and an `up-cycle` problem.

## The language prefix

Every note has a language: its `lang`, or else the main language, the first of the website's **Languages** in the **Website** settings (`en` on a fresh install). By default every address starts with that language: the English About page lives at `/en/about`, the German one at `/de/ueber-uns`. Notes nested below a page inherit the prefix through their parent's address.

With a prefix on every language, all addresses have the same shape. A website reads the language from the first part of the address and routes every request the same way; next-intl's `localePrefix: "always"` in Next.js works like that.

The other choice, **Language prefix** set to **All but the main language**, gives the main language short addresses, `/about` and the home page `/`, while German keeps `/de/ueber-uns`. It suits a site that used such addresses before. The website then has to check whether the first part of an address is a language or a page.

The **Language prefix** and the main language both shape every address, so changing either moves addresses. Switch the prefix and `/en/about` becomes `/about`. Make German the main language, and every note without `lang` becomes German: with the default prefix, `/en/about` becomes `/de/about`. In each case the old addresses redirect to the new ones, as described below. [[Translate your site]] shows the set-up.

## When two notes want the same address

Say Mia has an `About` page, and later writes a note `About me` with `slug: about`. Both want `/en/about`, and only one can have it. The database gives it to a published note before a draft, then to the file created earlier, then to the note the database has known longer. The other note gets no address, which keeps it unpublished, and a `path-taken` problem until you change its slug.

The older note wins because its address is probably already in use: shared, bookmarked, found by search engines. A new note should not be able to take a working address from a published one just by being synced.

## How links find their target

Links follow Obsidian's own rules, so a link that works in Obsidian works on the website. For `[[Mia Baker]]` the database first looks for a file at exactly that path, counted from the vault root or from the note's own folder. If there is none, it takes the file with that name in the same folder as the note, and otherwise the one with the shortest path.

If several files share the name and none is closer than the others, the link still goes to the shortest path, but you get an `ambiguous-link` problem. Which file that is depends on what else is in your vault, and adding or moving a file can change it. Give notes unique names to avoid this: `Bake the loaf`, not `Part 3`.

Links in the settings follow the same rules, counted from the vault root: the targets of menu items and sub-items, the home pages, and the website's favicon, logo and cover. The settings store these as vault paths, such as `pages/home.md`. A full path matches exactly one file, so adding a note elsewhere can't make it ambiguous. When you rename or move the file in Obsidian, the plugin updates the path.

Link properties follow the rules too. `category: "[[Bread]]"` is resolved like any link, and then the database checks that the target is an entry of the property's collection. If it isn't, the value is left out and reported as `unknown-entry` ([[Why only registered properties count]]).

All of this happens in SQL. The plugin's checks don't carry a second copy of the rules. They ask Obsidian's own resolver, so the plugin and the database agree.

For the website, `cms_links` lists every link and embed in the text of a note that has a page, with what it resolved to: an address or a stored file. External links are not in it; your website shows them from `body` as they are written. A link to a note the reader may not read has no address there ([[What is public and when]]). The columns are in [[Database views]].

## Old addresses keep working

Each time the database computes addresses, it remembers every address a published note has. When the address changes, the old one becomes a redirect (HTTP status 301) to the new one in `cms_redirects`. That covers a changed slug, a new parent (another `up`, or a move into another post or section folder), a changed address prefix, a changed language (a new `lang`, or another main language), a changed **Language prefix** and a renamed file. You never write a redirect rule.

SupaBase Jump has no lasting ID for a file. To the database, a renamed note looks like a new file followed by the deletion of the old one, so it matches the two by their content. If the deleted note and a new note have exactly the same content, properties included, the new one inherits the old addresses.

That match fails when you rename a note and edit it before the next sync. The database then can't tell where the old address should point, so the old address gets no redirect. Say Mia renames `Feed your starter.md` to `Feed your sourdough starter.md` and rewrites the first paragraph before she syncs. For an address that others link to or have bookmarked, add the old name to `aliases`, and the redirect no longer depends on a match. The note, in `content/posts/Feed your sourdough starter.md`:

```markdown
---
title: Feed your sourdough starter
description: How often to feed a sourdough starter, how much flour and water to use, and how to tell that it is ready.
date: 2026-12-19T09:00
draft: false
aliases:
  - Feed your starter
---
A starter needs flour, water and a warm corner.
```

An alias without a leading slash replaces the last part of the address, so `Feed your starter` redirects `/en/posts/feed-your-starter` to `/en/posts/feed-your-sourdough-starter`. An alias that starts with `/` is used as the whole old address. [[Rename a note without breaking links]] has the steps.

The history has three limits. Only addresses of published notes are remembered: a draft never had a public address, so there is nothing to redirect. Aliases only work on notes that have an address, so they do nothing on an entry without a page. And a live note always beats a redirect: if another note takes over an old address, the redirect for it disappears.
