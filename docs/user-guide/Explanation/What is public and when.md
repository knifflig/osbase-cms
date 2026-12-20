---
title: What is public and when
description: Why pages and posts start as drafts while entries start live, how dates work without a scheduler, and who reads public, members-only and draft notes.
draft: false
order: 2
---
Every note you sync ends up in your database, drafts included. This page explains how the database decides which of them a visitor may see, why pages and collection entries start from opposite defaults, why a post scheduled for next Friday appears on Friday without anything having to run, and how members-only notes and draft previews fit in.

## Pages and content notes

A page, or a note of a content base such as `posts`, is published when all four of these hold:

- `draft` is `false`.
- It has an address of its own. When two notes want the same one, only one gets it ([[Addresses, links and redirects]]).
- Its `date` has passed. A content note must have a date. A page may leave it out.
- It has no `expires`, or that date has not passed yet.

With the default `access`, a published note is public; members-only notes are explained below. Usually a note's properties tell you whether it will be published. The exceptions depend on other notes: an address that another note already has, an `up` that leads in a circle, and, with Multipage content on, a post folder without its start page.

Each chapter of a multipage post is a note of its own, with its own `draft` and `date`. You can publish the post chapter by chapter. The start page doesn't hold the chapters back: while it is still a draft, a published chapter is public too, but your website gets it without a link to its start page (the columns `parent` and `post` in `cms_entries` are empty), because the start page isn't public yet.

A page or content note without a `draft` property counts as a draft, and **New note in…** creates them with `draft: true`. Forgetting the property keeps a note private. The opposite default would publish half-written notes by accident, and a published mistake is harder to take back than a late post.

## Collection entries start live

Entries of a collection, such as the author "Mia Baker" or the category "Bread", work the other way round. They are public unless they say `draft: true`. `date` and `expires` still apply to them.

Entries exist so that your content can point at them. When Mia writes `category: "[[Bread]]"` in a post, the website should be able to show the category. If every new entry were a draft until she remembered to change it, her published posts would point at entries nobody can see, and the website would get the post without its category.

## Entries without a page of their own

Whether a collection's entries get their own pages is a setting of the collection, **Entries get their own pages**. By default `authors` and `categories` have it on, so "Mia Baker" lives at `/en/authors/mia-baker`. A collection you add starts with it off.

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

Mia wrote it in December and synced it right away. Until 8 January at 07:00 the post is scheduled: it is not a draft, but every request for posts leaves it out. From then on it is published, and every request includes it. Nobody has to open Obsidian, sync again or start a job. `expires` works the same way in the other direction. A date without a time zone is read in the database's time zone, which on Supabase is UTC unless you changed it. [[Schedule a post]] has the steps.

A website that builds its pages ahead of time (a static site) only sees the new post when it builds again. If yours works that way, rebuild it regularly or after a scheduled date.

## Draft, Scheduled, Expired, Published

The dashboard in Obsidian shows this rule in the **status** column of its views of pages and content, so you see where each note stands without asking the database. A note is **Draft** while `draft` is not `false`, **Scheduled** when it is not a draft but its `date` is still to come, **Expired** once its `expires` has passed, and **Published** otherwise. "Bake the loaf" shows Scheduled in December and Published from 8 January, the moment the website starts to show it.

The status reads only the note's own properties, so it can't see the rest of the rule. A post without a `date`, or a note whose address another note has taken, still shows Published. Both are problems: **Check this note** finds a missing date before you sync, and `cms_issues` lists them after it ([[Check your notes for problems]]).

## One rule, in one place

Supabase protects tables with row level security: rules, stored with each table, that decide for every row who may read it. The visibility rules above are such rules. The views your website reads (`cms_entries`, `cms_collections`, `cms_menus` and the others) add nothing to them. They show each reader only the rows that reader may see.

So the decision is never left to the website. A website that forgets to filter out drafts can't show them, because the database never hands them out. The `draft` column exists in `cms_entries`, but read with the public key it is always `false`.

## Published, public and members only

A published note is not always public. The rules above decide whether a note is published. Its `access` property then decides who may read it:

- `access: public`, the default: anyone, including a website that reads with the project's public key.
- `access: members`: only members. A member is anyone who has signed in to your website with an account of their own in your Supabase project. A guest who signed in anonymously is not a member.

Say Mia teaches a bread class and writes the class recipe as a post with `access: members`. Her students sign in and read it. Anyone else who opens its address is asked to sign in and learns nothing else about the post. Its images are for members too ([[Images and privacy]]).

Any value other than `public` and `members` counts as `members` and is reported as `bad-value`. A typo such as `access: member` then hides the note instead of publishing it to everyone. That is the same reasoning as the default for drafts: a note shown to too few readers is easier to fix than one shown to too many.

Who becomes a member is not a setting of the CMS. It is whoever can get an account in your Supabase project, which you control in Supabase Auth. Members-only notes also depend on who is asking, so only a website that renders each request can show them. A static build reads as anyone and never contains them. [[Keep a note for signed-in readers]] has the steps.

## What the owner sees

You, signed in to Supabase as the owner of the vault, are the site's editor. You also see your drafts, your scheduled and expired notes, every attachment, and the problem list in `cms_issues`, which nobody else can read. In `cms_entries` these extra rows have `published` set to `false`. That is how a draft preview works: your website runs the same queries with your session and marks the rows that are not published yet.

So there are three kinds of reader: anyone, members and editors. Today each site has one editor, its owner, and every account except an anonymous sign-in is a member. There are no roles or teams yet.

## Visibility spreads to links and menus

Because the rules live in the database, everything that points at a note follows them. A link in a public post to a note that is still a draft has no address in `cms_links`, so your website can show it as plain text. An author set to `draft: true` drops out of the `relations` of every post that names it. A menu item for a note the reader may not read is left out of `cms_menus`, and its sub-items with it, so a draft page that the header menu already lists stays out of the menu until you publish it. A members-only page is in the menus members get and missing from everyone else's. An item whose translation is still a draft leads to the original instead. When you publish the page, the link and the menu item appear with it. To take a note back, see [[Unpublish or delete a note]].

Home pages follow the same rules. While the German home page is a draft, `cms_site` gives German the English home page as its `home_path`, and `/de` redirects there. Once it is published, `/de` shows it.

The website's title and description in each language, its favicon, logo and cover, the titles and descriptions of the lists of posts and collections, and the menu items for content bases, collections and URLs come from the plugin's settings and are always public.
