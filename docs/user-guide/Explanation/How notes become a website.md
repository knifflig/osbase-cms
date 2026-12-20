---
title: How notes become a website
description: Follow a note from Obsidian into the database, see how folders and settings shape the site and its menus, and why the plugin stays offline.
draft: false
order: 1
---
When you set `draft: false` on a post and SupaBase Jump syncs it, your website can show it. This page follows that note on its way, together with the settings that tell the database what the note is.

## The way a note travels

Take the post "Feed your starter" on the Crumb & Co blog, saved as `content/posts/Feed your starter.md`.

You write the note and its properties in Obsidian. SupaBase Jump, the sync plugin, uploads the file to your Supabase project. The text goes into a table called `vault_files`, with the properties already read out of the frontmatter. Images and other attachments go into a private storage bucket, a folder for files in Supabase.

The setup SQL you ran once has added triggers to `vault_files`. A trigger is a small program that the database runs by itself whenever a row changes. Each time SupaBase Jump writes a file, the triggers read it and turn it into a record the website can use: a post with a title, a date, its links and its author.

The database offers the entries through views, read-only tables such as `cms_entries` and `cms_menus`. Anyone with the project's public key (the anon key) can read them, but they only return what is public: members-only notes need a signed-in member, and only you, the owner, see drafts ([[What is public and when]]). Your website reads the views and turns the markdown into HTML. SupaBase CMS stops at the views, and the website is yours to build.

The SupaBase CMS plugin sits beside this path. It holds the settings, creates notes with the right properties, checks them and builds a dashboard.

## The settings travel too

The database has to know which folders hold pages, which hold posts and which hold authors, what the website is called in each language, which page is its home page and what each menu lists. It reads all of that from the plugin's settings.

The plugin saves its settings in the vault, in `.obsidian/plugins/supabase-cms/data.json`. SupaBase Jump syncs that file like any other, but only when its option **Sync settings, themes and plugins** is on. The database then finds the file in `vault_files` and reads it. Here is part of it, with the default content base:

```json
{
  "content": {
    "folder": "content",
    "bases": [
      {
        "name": "posts",
        "folder": "posts",
        "route": "posts",
        "attachments": "_attachments",
        "properties": [
          { "name": "authors", "collection": "authors", "type": "list" },
          { "name": "category", "collection": "categories", "type": "single" }
        ]
      }
    ]
  }
}
```

That part says that notes in `content/posts` are content of the base `posts`, that their English addresses start with `/en/posts`, that their images go to `content/posts/_attachments`, and that `authors` links to a list of entries of one collection and `category` to a single entry of another.

A change to the settings can change every note: a new address prefix moves every post. So when the settings file changes, the database processes the whole site again. Without the file, or with a file that isn't valid JSON, it processes no note at all and reports the problem `no-settings`. That is why switching on the settings sync is part of [[Set up SupaBase CMS]].

## The folder decides what a note is

There is no property that says "this is a post". The database places each note by its folder, using the same settings the plugin uses. A note in the pages folder is a page. A note in the folder of a content base is content of that base. A note in the folder of a collection is an entry of that collection, and in the `media` collection a media note.

If one folder the settings name sits inside another, the inner one wins. Some files are never notes of the CMS: files in an attachments folder such as `content/posts/_attachments`, and conflict copies. SupaBase Jump makes a conflict copy when a note changed on two devices at once. Any other note, in a folder the settings don't name, stays in `vault_files` but never becomes part of the website. [[Why only registered properties count]] explains why the CMS works this way.

## Folders inside folders

Below the three main folders, a subfolder means something different in each area.

In a content base, a folder can be one **multipage post**: a book, a course or a series. This needs the feature **Multipage content**, which is off by default. Without it, subfolders change nothing and every note in a content base is a single post. With it, Mia's `content/posts/Sourdough basics/` holds the start page `Sourdough basics.md` and the chapters next to it. A deeper folder with a note of its own name, such as `Shaping/Shaping.md`, is a section. The feature needs the Folder notes plugin, which uses the same layout: clicking the folder opens `Sourdough basics.md`.

The database treats the whole folder as one post. Every page of it gets an address below the start page, such as `/en/posts/sourdough-basics/mix-the-dough`, and carries the start page's address in the column `post`. A website that lists the newest posts shows "Sourdough basics" once, not each of its chapters. A dashboard created while the feature is on does the same. The folder only works with its start page: without `Sourdough basics.md`, none of the chapters gets an address, and each one reports `missing-start-page`.

The folder already says where a chapter belongs, so content notes don't use `up`: a second structure could contradict the folders. A post with `up` gets a `not-registered` hint, and you move the note into the right folder instead.

Pages nest by folder too, without any feature to turn on. A page sits below the folder note of the nearest folder above it, so `pages/Guide/Install.md` sits below `pages/Guide/Guide.md`, and its address follows: `/en/guide/install`. A small site often has a flat pages folder, so pages also accept `up`, which lets you nest a Team page below About without moving files. When a page has `up`, `up` wins. In a collection, folders change nothing; nested entries such as subcategories use `up`.

## Menus are lists in the settings

A menu is a list in the settings, under **Pages** → **Menus**. Every site has the menus `header` and `footer`, and you can add your own. Each item has a **Target**, a **Label** and a **Language**, and below it a list of **Sub-items**, one level deep. The target is a note, given by its vault path such as `pages/Recipes/Recipes.md`; the name of a content base or a public collection, for its list of notes (`posts` for all posts); or a URL, such as Mia's shop. When you rename or move the note in Obsidian, the path in the settings follows. An item without a label shows the title of what it leads to. The order of the list is the order of the menu, and you drag an item to move it.

A note appears in a menu only when the menu lists it. Its folder, its properties and publishing it add nothing. So the menu says exactly what the site shows, in the order you chose, and you read it in one place. A page can be in the header, in the footer or in no menu without moving its file. Addresses follow folders and never menus ([[Addresses, links and redirects]]), so changing a menu never changes a URL. The home page is usually in no menu, because a website links it from the site's name or logo.

The cost is that a new page stays out of the menus until you add it. **Autodiscover**, on a menu item, does the typing for you. It fills the item's sub-items from the folder of its target note: the other notes in that folder and the folder notes of its subfolders, by `order` and then title. If that would remove or change sub-items you already have, it asks first; new ones are always added. It runs only when you click it, so a sync never changes a menu on its own.

The database makes every menu once per language, from the items for every language and the items for that one. An item for a note leads to the note's translation in each menu's language, so one item serves every language. An item whose note the reader may not read is left out, with its sub-items ([[What is public and when]]). [[Folders and settings]] lists the exact rules.

## Why the plugin never goes online

All the work happens in the database, while SupaBase Jump writes your note.

A note you edit on your phone, where the SupaBase CMS plugin may not be installed, is processed exactly like one edited on your laptop. The plugin needs no password, key or second sync of its own. SupaBase Jump already moves the files, settings included, and a second upload would only create a second copy that could differ from the first.

The drawback is that some problems only show up after a sync. The plugin can check a single note before it leaves your vault, for example a missing description or a broken link. It can't know that another note already has the same address, because that is a question about the whole site. The database answers it and lists the result in `cms_issues`. [[Check your notes for problems]] shows both places to look.

## One file at a time, then the whole site

The database works in two passes. First it reads each changed file on its own: its properties, its text and its links. Then, once per write SupaBase Jump makes, it looks at the whole site. It takes the website's languages and menus from the settings, finds the target of every link, and works out everything that depends on other notes.

Addresses are the clearest case. The category "Bread" lives at `/en/categories/recipes/bread` because its parent is "Recipes". Rename "Recipes" and the address of "Bread" changes too, even though nobody touched that note. The same goes for the order of chapters, the menus and which notes are translations of each other. [[Addresses, links and redirects]] explains the rules.

## Problems never block a sync

The triggers run inside SupaBase Jump's own write. If they stopped with an error, the database would reject the write, and your note would not sync at all. So processing never stops with an error. A post with a date like `next Tuesday` still syncs. The date is left empty and a row in `cms_issues` says why. The note is stored, and you can fix it later. The codes and their meaning are in [[Problem codes]].

## One setup SQL, run again for updates

Everything the database derives from your notes and settings can be made again from them. So there is only one setup SQL. When a new version of the plugin comes out, you run the setup SQL again. It deletes everything it made and builds it again from the synced files. It keeps only what the files can't give back: which of your synced vaults are websites, the addresses your published notes had in the past, and the plugin's log records. [[Update or remove the database setup]] has the steps.

## Where to go next

- [[Read your content from a website]] shows a website reading the views.
- [[Database views]] lists every view and column.
- [[Folders and settings]] lists every setting and its default.
