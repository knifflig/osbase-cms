---
title: Why only registered properties count
description: Why Supabase CMS publishes only registered folders, properties and collection entries, and why its settings live in the plugin instead of in notes.
draft: false
audience: "[[expert]]"
order: 5
prev: "[[Images and privacy]]"
date: 2026-12-19
---
Supabase CMS publishes only what its settings name: the folders of the pages, content bases and collections, the built-in properties, and the properties you register. This page explains why it doesn't guess the rest, why a link property only accepts entries of its collection, and why all of this is configured in the plugin's settings and not in notes.

## Nothing is published by guessing

A vault is rarely only a website. Mia's vault holds the Crumb & Co blog, but also her shopping lists, a diary and notes on recipes she hasn't tried yet. A CMS that published every note it could read, or every property it found in a note, would have to guess what she meant for the public. A wrong guess publishes something private, and she might only notice when someone else does.

So the database guesses nothing. A note is processed only when it sits in the pages folder or in the folder of a registered content base or collection. Everything else stays in `vault_files` and never appears in a view. Inside a note, the database reads the built-in properties for that kind of note and the properties the settings register for its area, and keeps nothing else of the frontmatter. A property such as `costPerLoaf: 1.20` in a post never reaches the website. The built-in set differs by kind of note: `up` counts on pages and entries, but not on posts, because content nests by folder ([[How notes become a website]]).

The price is that the database ignores a property you forgot to register and reports nothing. Only the plugin can warn you. **Check this note** reports `not-processed` for a note outside the registered folders. **Check all content** does the same for notes in the content and collections folders that no base or collection claims. Both report `not-registered` for a property the CMS doesn't know. The database itself never reports these two, because it can't tell a forgotten registration from a private note. [[Check your notes for problems]] shows where to look.

The same goes for content bases and collections you delete in the settings. Their folders and notes stay in your vault, but the database no longer processes them, so their notes leave the website.

## Entries are notes, links are properties

A link property, such as `authors` or `category` on posts, accepts only entries of one collection. Take the `audience` collection from [[What is public and when]], with its notes in `collections/audience`. Mia registers a link property `audience` on the posts base. A post then reads, in `content/posts/Feed your starter.md`:

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
audience: "[[beginner]]"
---
Feed your starter the evening before you bake.
```

If she writes `audience: guru` instead, the value is left out and reported as `unknown-entry`, because no note `guru` exists in the `audience` collection. The same happens to a link to a note in another folder.

Free text would be easier to type, and it would also let every typo become a new audience. With entries, the list of possible values is the list of notes in one folder. Every value has a title, a slug and maybe a page of its own, which the website gets in `cms_entries.relations`; descriptions and other fields are in `cms_collections`. Renaming an entry in Obsidian updates every link to it when Obsidian's **Automatically update internal links** is on, so you never edit the posts by hand. For words that need no such list, `tags` stays free: any tag is accepted.

Typed properties on collections follow the same idea. A collection can register its own fields with one of Obsidian's property types, such as `links` as a list on `authors`. A value of the wrong type is left out and reported as `bad-value`, so a website can rely on a Number property holding a number. Because they are Obsidian's own types, **Set property types** can give each property the right editor in Obsidian. [[Create your own collection]] shows how to set one up.

## Why every value is flat

Each property holds text, a number, a checkbox, a date or a simple list. There are no nested objects and no multi-line text blocks (YAML's `|` or `>`), because SupaBase Jump's frontmatter reader keeps only those simple forms intact. A property that relied on nesting would work in Obsidian and break after the sync, with no warning in the vault.

The same reason explains the quotes around links. In YAML, `up: [[Recipes]]` is a list inside a list. Obsidian then no longer sees a link, so it doesn't update the property when you rename "Recipes". `up: "[[Recipes]]"` is plain text that Obsidian and the database both read as a link.

## Names borrowed from other plugins

Many built-in names come from three Obsidian plugins: [Pretty Properties](https://github.com/anareaty/pretty-properties) shows `cover`, `banner` and `icon` at the top of a note, [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) shows `title` instead of the file name, and [Breadcrumbs](https://github.com/michaelpporter/breadcrumbs) draws the tree from `up`, `next`, `prev` and `same`. With them installed, your vault shows the same covers, titles and chapter order that your website will. None of them is required. [[Use the dashboard and optional plugins]] shows how to add them.

The CMS also uses these names the way those plugins do. Breadcrumbs treats `next` and `prev` as two sides of one link, so the CMS does too. A property you register can't reuse a built-in name either, so `cover` always means the same thing, in every content base and every vault. [[Properties]] lists the built-in set.

## Why the settings live in the plugin

The folders, bases, collections, registered properties, the website with its languages, and the menus are all settings of the plugin. None of them is a note. There are two reasons.

There is one place to change them. The settings tab lists everything, and Obsidian's settings search finds each value. Settings spread over notes would be harder to find. A note can also be a draft, a duplicate or a conflict copy, and then it is unclear which version counts. There is only one settings file.

The plugin and the database read the same file. The plugin needs the settings without a network connection, to know which folder a new note goes to and to check notes before they sync. The database needs them to process notes from any device, also one without the plugin. So they can't disagree about what a note is.

The cost is that every settings change reprocesses the whole site, which takes longer on a large vault ([[How notes become a website]]).

## Defaults that stay

A few entries of the settings can't be deleted or renamed: the main language, the menus `main` and `footer`, the content base `posts`, the link properties `authors` and `category` of every content base, the collections `authors`, `categories` and `media`, and the property `links` of every collection. Websites and themes can rely on them in every vault: a `main` menu to ask for, posts with authors and a category, a media collection for alternative text. If you don't need one, leave it empty: a post without `authors` is still a valid post. [[Folders and settings]] lists every setting.
