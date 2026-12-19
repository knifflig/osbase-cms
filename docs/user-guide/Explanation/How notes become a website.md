---
title: How notes become a website
description: Follow a note from Obsidian into the database, and see how folders make multipage posts, how menus come from the pages, and why the plugin stays offline.
draft: false
audience: "[[intermediate]]"
order: 1
next: "[[What is public and when]]"
date: 2026-12-19
---
When you set `draft: false` on a post and SupaBase Jump syncs it, your website can show it. This page follows that note on its way, together with the settings that tell the database what the note is.

## The way a note travels

Take the post "Feed your starter" on the Crumb & Co blog, saved as `content/posts/Feed your starter.md`.

You write the note and its properties in Obsidian. SupaBase Jump, the sync plugin, uploads the file to your Supabase project. The text goes into a table called `vault_files`, with the properties already read out of the frontmatter. Images and other attachments go into a private storage bucket, a folder for files in Supabase.

The setup SQL you ran once has added triggers to `vault_files`. A trigger is a small program that the database runs by itself whenever a row changes. Each time SupaBase Jump writes a file, the triggers read it and turn it into a record the website can use: a post with a title, a date, its links and its author.

The database offers the entries through views, read-only tables such as `cms_entries` and `cms_menus`. Anyone with the project's public key (the anon key) can read them, but they only return what is public; members-only notes and drafts need a signed-in reader ([[What is public and when]]). Your website reads the views and turns the markdown into HTML. Supabase CMS stops at the views, and the website is yours to build.

The Supabase CMS plugin sits beside this path. It holds the settings, creates notes with the right properties, checks them and builds a dashboard.

## The settings travel too

The database has to know which folders hold pages, which hold posts and which hold authors, what the website is called in each language and which extra items the menus have. It reads all of that from the plugin's settings.

The plugin saves its settings in the vault, in `.obsidian/plugins/supabase-cms/data.json`. SupaBase Jump syncs that file like any other, but only when its option **Sync settings, themes and plugins** is on. The database then finds the file in `vault_files` and reads it. Here is part of it, with the default content base:

```json
{
  "content": {
    "folder": "content",
    "attachments": "_attachments",
    "bases": [
      {
        "name": "posts",
        "folder": "posts",
        "route": "posts",
        "properties": [
          { "name": "authors", "collection": "authors", "multiple": true },
          { "name": "category", "collection": "categories", "multiple": false }
        ]
      }
    ]
  }
}
```

That part says that notes in `content/posts` are content of the base `posts`, that their English addresses start with `/en/posts`, and that their `authors` and `category` link to entries of two collections.

A change to the settings can change every note: a new address prefix moves every post. So when the settings file changes, the database processes the whole site again. Without the file, or with a file that isn't valid JSON, it processes no note at all and reports the problem `no-settings`. That is why switching on the settings sync is part of [[Set up Supabase CMS]].

## The folder decides what a note is

There is no property that says "this is a post". The database places each note by its folder, using the same settings the plugin uses. A note in the pages folder is a page. A note in the folder of a content base is content of that base. A note in the folder of a collection is an entry of that collection, and in the `media` collection a media note.

If one folder the settings name sits inside another, the inner one wins. Some files are never notes of the CMS: files in an attachments folder such as `content/_attachments`, and conflict copies. SupaBase Jump makes a conflict copy when a note changed on two devices at once. Any other note, in a folder the settings don't name, stays in `vault_files` but never becomes part of the website. [[Why only registered properties count]] explains why the CMS works this way.

## Folders inside folders

Below the three main folders, a subfolder means something different in each area.

In a content base, a folder is one **multipage post**: a book, a course or a series. Mia's `content/posts/Sourdough basics/` holds the start page `Sourdough basics.md` and the chapters next to it. A deeper folder with a note of its own name, such as `Shaping/Shaping.md`, is a section. The optional Folder notes plugin uses the same layout: with it, clicking the folder opens `Sourdough basics.md`.

The database treats the whole folder as one post. Every page of it gets an address below the start page, such as `/en/posts/sourdough-basics/mix-the-dough`, and carries the start page's address in the column `post`. A website that lists the newest posts shows "Sourdough basics" once, not each of its chapters. The **Create dashboard** views do the same. The folder only works with its start page: without `Sourdough basics.md`, none of the chapters gets an address, and each one reports `missing-start-page`.

The folder already says where a chapter belongs, so content notes don't use `up`: a second structure could contradict the folders. A post with `up` gets a `not-registered` hint, and you move the note into the right folder instead.

Pages are different. A small site often has a flat pages folder, and `up` lets you nest a Team page below About without moving files. Pages accept both: `up` when you write it, else the folder note of the nearest folder above, so `pages/Guide/Install.md` sits below `pages/Guide/Guide.md`. In a collection, folders change nothing; nested entries such as subcategories use `up`.

## Menus are made from the pages

The pages folder is already a tree: a home page, top-level pages and their sub-pages. So the database builds the menus from it, and you don't have to keep a second list up to date by hand. Publish a page and it appears in every menu that includes the pages; set `menu: false` and it disappears, with its sub-pages.

Some things a menu needs are not pages: the list of all posts, the start page of a book, a link to Mia's shop. These are the **Extra items** in the settings. Each one has an **Order**, so it can sit between the pages. The database makes every menu once per language, from the pages in that language. [[Folders and settings]] lists the exact rules.

## Why the plugin never goes online

All the work happens in the database, while SupaBase Jump writes your note.

A note you edit on your phone, where the Supabase CMS plugin may not be installed, is processed exactly like one edited on your laptop. The plugin needs no password, key or second sync of its own. SupaBase Jump already moves the files, settings included, and a second upload would only create a second copy that could differ from the first.

The drawback is that some problems only show up after a sync. The plugin can check a single note before it leaves your vault, for example a missing description or a broken link. It can't know that another note already has the same address, because that is a question about the whole site. The database answers it and lists the result in `cms_issues`. [[Check your notes for problems]] shows both places to look.

## One file at a time, then the whole site

The database works in two passes. First it reads each changed file on its own: its properties, its text and its links. Then, once per write SupaBase Jump makes, it looks at the whole site. It takes the website's languages and menus from the settings, finds the target of every link, and works out everything that depends on other notes.

Addresses are the clearest case. The category "Bread" lives at `/en/categories/recipes/bread` because its parent is "Recipes". Rename "Recipes" and the address of "Bread" changes too, even though nobody touched that note. The same goes for the order of chapters, the menus and which notes are translations of each other. [[Addresses, links and redirects]] explains the rules.

## Problems never block a sync

The triggers run inside SupaBase Jump's own write. If they stopped with an error, the database would reject the write, and your note would not sync at all. So processing never stops with an error. A post with a date like `next Tuesday` still syncs. The date is left empty and a row in `cms_issues` says why. The note is stored, and you can fix it later. The codes and their meaning are in [[Problem codes]].

## One setup SQL, run again for updates

Everything the database derives from your notes and settings can be made again from them. So there is only one setup SQL. When a new version of the plugin comes out, you run the setup SQL again. It deletes everything it made and builds it again from the synced files. It keeps only two things, because the files can't give them back: which of your synced vaults are websites, and the addresses your published notes had in the past. [[Update or remove the database setup]] has the steps.

## Where to go next

- [[Read your content from a website]] shows a website reading the views.
- [[Database views]] lists every view and column.
- [[Folders and settings]] lists every setting and its default.
