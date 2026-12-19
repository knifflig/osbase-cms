---
title: What is public and when
description: Why pages and posts start as drafts while collection entries start live, how dates work without a scheduler, and who sees what.
draft: false
audience: "[[intermediate]]"
order: 2
prev: "[[How notes become a website]]"
next: "[[Addresses, links and redirects]]"
date: 2026-12-19
---
Every note you sync ends up in your database, drafts included. This page explains how the database decides which of them a visitor may see, why pages and collection entries start from opposite defaults, and why a post scheduled for next Friday appears on Friday without anything having to run.

## Pages and content notes

A page, or a note of a content base such as `posts`, is public when all four of these hold:

- `draft` is `false`.
- It has an address of its own. When two notes want the same one, only one gets it ([[Addresses, links and redirects]]).
- Its `date` has passed. A content note must have a date. A page may leave it out.
- It has no `expires`, or that date has not passed yet.

Usually a note's properties tell you whether it will be public. The exceptions depend on other notes: an address that another note already has, an `up` that leads in a circle, and a post folder without its start page.

Each chapter of a multipage post is a note of its own, with its own `draft` and `date`. You can publish the post chapter by chapter. The start page doesn't hold the chapters back: while it is still a draft, a published chapter is public too, but your website gets it without a link to its start page (the columns `parent` and `post` in `cms_entries` are empty), because the start page isn't public yet.

A page or content note without a `draft` property counts as a draft, and **New note in…** creates them with `draft: true`. Forgetting the property keeps a note private. The opposite default would publish half-written notes by accident, and a published mistake is harder to take back than a late post.

## Collection entries start live

Entries of a collection, such as the author "Mia Baker" or the category "Bread", work the other way round. They are public unless they say `draft: true`. `date` and `expires` still apply to them.

Entries exist so that your content can point at them. When Mia writes `category: "[[Bread]]"` in a post, the website should be able to show the category. If every new entry were a draft until she remembered to change it, her published posts would point at entries nobody can see, and the website would get the post without its category.

## Entries without a page of their own

Whether a collection's entries get their own pages is a setting of the collection, **Entries get their own pages**. By default `authors` and `categories` have it on, so "Mia Baker" lives at `/authors/mia-baker`. A collection you add starts with it off.

An entry without a page has no address, but it is still public. Say Mia adds a collection `audience` with the entries `beginner`, `intermediate` and `expert`, and leaves **Entries get their own pages** off. A website can still list the entries in `cms_collections`, and every public post that links one shows it in `cms_entries.relations`, with its title and slug and no address. To keep an entry from the public, set `draft: true`.

Media notes have no visibility of their own. A media note is public while the attachment it describes is used by public content. [[Images and privacy]] explains when that is.

## Dates without a scheduler

The database checks the dates each time someone reads, against the current time. Take the last post of Mia's sourdough series, saved as `content/posts/Bake the loaf.md`:

```markdown
---
title: Bake the loaf
description: The last step of the sourdough series. Shape the dough, give it a cold rise overnight and bake it in a hot pot.
date: 2027-01-08T07:00
draft: false
---
Today we bake.
```

Mia wrote it in December and synced it right away. Until 8 January at 07:00, every request for posts leaves it out. From then on, every request includes it. Nobody has to open Obsidian, sync again or start a job. `expires` works the same way in the other direction. A date without a time zone is read in the database's time zone, which on Supabase is UTC unless you changed it. [[Schedule a post]] has the steps.

A website that builds its pages ahead of time (a static site) only sees the new post when it builds again. If yours works that way, rebuild it regularly or after a scheduled date.

## One rule, in one place

Supabase protects tables with row level security: rules, stored with each table, that decide for every row who may read it. The visibility rules above are such rules. The views your website reads (`cms_entries`, `cms_collections`, `cms_menus` and the others) add nothing to them. They show each reader only the rows that reader may see.

So the decision is never left to the website. A website that forgets to filter out drafts can't show them, because the database never hands them out. The `draft` column exists in `cms_entries`, but read with the public key it is always `false`.

## What the owner sees

There are two kinds of reader. Anyone with the project's public key, your website or a visitor, sees what is public. You, signed in to Supabase as the owner of the vault, also see your drafts, your scheduled and expired notes, and the problem list in `cms_issues`, which nobody else can read. That is useful for a preview, or for a status page of your own.

## Visibility spreads to links and menus

Because the rules live in the database, everything that points at a note follows them. A link in a public post to a note that is still a draft has no address in `cms_links`, so your website can show it as plain text. An author set to `draft: true` drops out of the `relations` of every post that names it. The menus are made from the public pages only, so a draft page is not in `cms_menus`, and neither are its sub-pages. An extra menu item for a note that isn't public is left out too. When you publish the page, the link and the menu item appear with it.

The website's title and description in each language, its icon and cover, and the extra menu items for content bases, collections and URLs come from the plugin's settings and are always public. [[Unpublish or delete a note]] covers taking a note back.
