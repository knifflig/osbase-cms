---
title: Folders and settings
description: The three folders the CMS reads, which notes count, and every setting for the website, pages, menus, content bases and collections, with defaults.
draft: false
audience: "[[intermediate]]"
order: 1
next: "[[Properties]]"
date: 2026-12-19
---
This page lists the folders Supabase CMS reads, the rules that decide which notes count, and every setting on the **Website**, **Pages**, **Content bases** and **Collections** pages of the settings tab, with its default.

## The three areas

The folder a note is in decides what it is. There is no `type` property.

| Area | Folder setting | Default folder | Holds | Kind of note | Address |
|---|---|---|---|---|---|
| Pages | **Pages → Folder** | `pages` | Standalone pages such as Home and About | page | `/<language>/<slug>`, e.g. `/en/about`; a top-level page with `slug: index` is `/en` |
| Content | **Content bases → Folder** | `content` | One folder per content base | content note | `/<language>/<address prefix>/<slug>`, e.g. `/en/posts/feed-your-starter`; the pages of a multipage post sit below its start page |
| Collections | **Collections → Folder** | `collections` | One folder per collection | entry, or media note in the media collection | `/<language>/<address prefix>/<slug>` if the collection's entries get their own pages; otherwise none |

`<language>` is the note's `lang`, or the main language for notes without one. With **Language prefix** set to **All but the main language**, addresses in the main language have none: `/about`, and the home page `/` (see Website below).

With the default settings and one multipage post, the vault looks like this:

```text
pages/                     pages
  Home.md                  the home page (slug index), created on first run as a draft
  _attachments/            images of pages
content/
  posts/                   content base "posts"
    Feed your starter.md   a single post
    Sourdough basics/      a multipage post
      Sourdough basics.md  its start page
      Mix the dough.md     a page of the post
  _attachments/            images of content
collections/
  authors/                 collection "authors"
  categories/              collection "categories"
  media/                   media notes
  _attachments/            images of entries
```

## Subfolders

What a subfolder means depends on the area. A folder note is a note named exactly like the folder it is in, such as `Guide/Guide.md`.

| Area | A subfolder | Example |
|---|---|---|
| Pages | With a folder note, the folder's other pages sit below the folder note. Without one, it changes nothing. A page's own `up` always wins. | `pages/Guide/Install.md` sits below `pages/Guide/Guide.md`: `/en/guide/install` |
| Content | A folder directly in the base folder is a **multipage post**. The note named like the folder is its start page; every other note in it is a page of the post. A deeper folder with a folder note is a section; without one it adds no level. | `content/posts/Sourdough basics/Mix the dough.md`: `/en/posts/sourdough-basics/mix-the-dough` |
| Collections | Changes nothing. Entries nest only with `up`, if **Entries can nest** is on. | `collections/categories/old/Rye.md` is the entry `Rye` |

A note in a post folder without a start page gets no address and is reported as `missing-start-page`. Folder names never appear in addresses; only the slugs of folder notes do. How to build a multipage post: [[Write a multipage book]].

## Attachments folders

Each area has its own attachments folder, set by **Attachments folder** (default `_attachments`): `pages/_attachments`, `content/_attachments` and `collections/_attachments`. Files in it are never notes of the CMS, even `.md` files. Subfolders are allowed. An empty value means the area has no attachments folder.

Links to files in other folders of the vault work too. An attachment becomes readable from the website only while a published note uses it, and only for readers who may read that note; see [[Images and privacy]].

## Which notes count

A file is a note of the CMS when all of these hold:

1. It is a `.md` file and not a conflict copy. SupaBase Jump makes a conflict copy when a note changed on two devices at once. Its name looks like `<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md`.
2. It is in the pages folder, in the folder of a registered content base, or in the folder of a registered collection.
3. It is not in the attachments folder of that area.

If one folder is inside another, the inner one wins: a base folder inside the pages folder belongs to the base.

Everything else is not processed: a note at the vault root, in another folder, or in a folder under `content/` or `collections/` that no base or collection is registered for. **Check this note** reports such a note as `not-processed`.

| Note | Kind |
|---|---|
| `content/recipes/Rye bread.md` | not processed, until you add a content base `recipes` |
| `content/_attachments/notes.md` | not processed: attachments folder |
| `Ideas.md` | not processed: vault root |

## Where the settings are saved

Open **Settings → Supabase CMS**. Changes are saved at once to `.obsidian/plugins/supabase-cms/data.json`. Lists (languages, properties, menus, extra items, content bases, collections) are edited on their own sub-pages, and the settings search finds every field.

![[setup-settings-tab.png|The Supabase CMS settings tab with the Sync plugin line and the pages Website, Pages, Content bases and Collections]]

The database reads the same file. SupaBase Jump syncs it only with its option **Sync settings, themes and plugins** on; without it no note is processed, and the database reports `no-settings` in the view `cms_issues` (see [[Problem codes]]). When the synced settings change, the database processes the whole site again.

The JSON names in the tables below are the keys in `data.json`. If you edit the file by hand, the plugin reloads it. Missing fields and values of the wrong type get their defaults, and a missing default entry is put back at the front of its list.

## Website

![[setup-site-settings.png|The Website page with Address, Icon, Cover, Cover alternative text, Links, the dropdown Language prefix set to Every language, and the list Languages with English, marked en, main language, and Deutsch, marked de]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Address** | `site.url` | empty | The website's URL, e.g. `https://crumb.example`. |
| **Icon** | `site.icon` | empty | An emoji, the name of a Lucide icon (the icon set Obsidian uses), or an image (a link to an attachment, a path or a URL). |
| **Cover** | `site.cover` | empty | Social image of the website: a link to an attachment, e.g. `[[cover.png]]`. |
| **Cover alternative text** | `site.coverAlt` | empty | Alternative text of the cover. |
| **Links** | `site.links` | none | Profiles and other sites, one URL per line. |
| **Language prefix** | `site.languagePrefix` | **Every language (/en/…)** (`all`) | Which addresses start with their language. **Every language (/en/…)**: all of them, such as `/en/about`, `/de/ueber-uns`, and the home pages `/en` and `/de`. **All but the main language** (`others`): the main language's addresses have none, such as `/about` and the home page `/`; the others keep theirs. Changing it moves addresses, and the old ones redirect to the new ones. |
| **Languages** | `site.languages` | English (`en`) | Every language of the website, in order. The first is the main language: notes without `lang` are in it. The list shows each language's **Name** with its code, the first with `main language`. Click **+** next to **Languages** to add one; it asks for the code. Drag a language to change the order; dragging one to the top makes it the main language. |

Settings saved by an older version of the plugin may name the main language in `site.mainLanguage`. When the plugin loads them, it moves that language to the front of the list and drops `site.mainLanguage`.

Each language:

![[website-language-de.png|The sub-page of the language Deutsch with Name, Code, Title, Description, Make main language and Delete the language de]]

| Field | JSON | Meaning |
|---|---|---|
| **Name** | `name` | The language's name, written in that language (`Deutsch`), as a language switcher shows it. Filled in from the code for a new language; empty for a code the plugin doesn't know and for languages from settings of an older version of the plugin, and the list then shows the code. |
| **Code** | `code` | The language code as written in `lang`, e.g. `de`. Letters, digits, `-` and `_`, stored in lower case as you type; a code that is already in the list is refused. |
| **Title** | `title` | The website's title in this language. Empty: the main language's title. |
| **Description** | `description` | The website's description in this language, for search results and social cards. Empty: the main language's description. |

Below these fields, the main language shows the line **Main language**: it can't be deleted, and its code can't change. Every other language shows **Make main language**, which moves it to the top of the list, and **Delete the language** with its code.

![[website-language-en.png|The sub-page of the language English with Name, the code en greyed out, Title, Description and the line Main language]]

The website's icon and cover are checked by the database only. A missing file gives `missing-media` with the settings file as its path.

## Pages

![[pages-settings.png|The Pages page with Folder, Attachments folder, an empty Properties list and the menu main]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `pages.folder` | `pages` | Notes in this folder are pages. Cannot be empty. |
| **Attachments folder** | `pages.attachments` | `_attachments` | Inside the pages folder. Its files are not pages. |
| **Properties** | `pages.properties` | none | Link properties of pages. Each links to the entries of one collection; see [[Properties]]. |
| **Menus** | `menus` | `main` | The menus a website can ask for, described below. |

Each entry of **Properties** (here and on a content base):

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Name** | `name` | | The property name in the notes. |
| **Collection** | `collection` | a collection of the same name, else the first one that is not media | Values must link to entries of this collection. The media collection is not offered. |
| **Several entries** | `multiple` | off | On: a list of links. Off: one link; only the first value counts. |

A property whose collection no longer exists shows a warning mark.

## Menus

Menus are on the **Pages** page, in the list **Menus**. The default is one menu, `main`. Click **+** next to **Menus** to add one; it asks for a key. Menus can be reordered.

![[menu-main-settings.png|The menu main with its key, Include the pages switched on, and five extra items with their order]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Key** | `menus[].key` | | Websites ask for a menu by key, e.g. `main`, `footer`. Letters, digits, `-` and `_`; unique. |
| **Include the pages** | `menus[].pages` | on for `main`, off for a new menu | Adds the published pages of the pages folder as a tree. |
| **Extra items** | `menus[].items` | none | Further items. Click **+** next to **Extra items** to add an empty item, with an **Order** 10 higher than the highest one in the menu. |

Each extra item:

![[menu-extra-item.png|An extra item with Target obsidian-supabase-cms, Label Documentation, Order 70, Language Every language and a Delete button]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Target** | `target` | empty | What the item links to: a note (suggested as you type and written as `[[Note]]`; a name or a vault path works too), the name of a content base, the name of a collection whose entries get their own pages, or a URL. A content base or collection links to its listing, e.g. `/en/posts`. An item without a target, or with a collection whose entries have no pages, is left out. |
| **Label** | `label` | empty | The text of the item. Empty: the base or collection name, else the label in the target link, else the title of the note, else the URL. |
| **Order** | `order` | | A number. The item's place among the top-level pages, compared with their `order` property. |
| **Language** | `lang` | **Every language** (empty) | **Every language**, or one of the **Languages**: the item then appears only in that language's menu. |

A website gets each menu once per language, in the view `cms_menus` ([[Database views]]). The menu is made like this:

- With **Include the pages** on, the published pages of that language, as a tree of up to three levels. A page sits below its `up`, else below the folder note of the nearest folder above it.
- The home page comes first. The other top-level pages follow by `order` (a missing `order` counts as 0), then by title. Sub-pages are sorted the same way below their parent.
- A page with `menu: false` is left out, together with its sub-pages.
- The extra items sit among the top-level pages by **Order**. On the same order, pages come first. The order of the list in the settings only decides between items of the same **Order**.
- An extra item for a note the reader can't read is left out, so a members-only note appears only in the menus members get. A listing gets the address in the menu's language, e.g. `/en/posts` or `/de/posts`.

Menu targets are links in the settings, so only the database checks them. A note target that does not exist gives `broken-link` on the settings file, with a message such as `Menu main, item 3: "Bake the loaf" does not exist.`

## Content bases

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `content.folder` | `content` | Holds one folder per content base. Cannot be empty. |
| **Attachments folder** | `content.attachments` | `_attachments` | Inside the content folder. Its files are not content. |
| **Content bases** | `content.bases` | `posts` | The registered content bases. Click **+** next to **Content bases** to add one; it asks for a name. |

Each content base:

| Field | JSON | Default for a new base | Meaning |
|---|---|---|---|
| **Name** | `name` | | Shown in the settings, in **New note in…** and as the `base` column in the database. |
| **Folder** | `folder` | the name | Inside the content folder. A folder in it with a note of the same name is one multipage post. |
| **Address prefix** | `route` | the name in lower case | Notes get addresses like `/<language>/<prefix>/<slug>`. |
| **Properties** | `properties` | `authors`, `category` | Link properties, as on the **Pages** page. |

Every content base has the link properties `authors` (collection `authors`, several entries) and `category` (collection `categories`, one entry). A content base whose folder is missing shows a warning mark.

## Collections

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `collections.folder` | `collections` | Holds one folder per collection. Cannot be empty. |
| **Attachments folder** | `collections.attachments` | `_attachments` | Inside the collections folder. Its files are not entries. |
| **Collections** | `collections.items` | `authors`, `categories`, `media` | The registered collections. Click **+** next to **Collections** to add one; it asks for a name. |

Each collection:

| Field | JSON | Default for a new collection | Meaning |
|---|---|---|---|
| **Name** | `name` | | Link properties refer to the collection by this name. |
| **Folder** | `folder` | the name | Inside the collections folder. |
| **Entries get their own pages** | `public` | off | On: each entry has an address and appears in `cms_entries`. Off: entries have no address; websites read them from `cms_collections`. See [[Database views]]. |
| **Address prefix** | `route` | the name in lower case | Shown only when entries get their own pages. Addresses like `/<language>/<prefix>/<slug>`. |
| **Entries can nest** | `nested` | off | An entry can sit below another entry of the same collection with `up`, like subcategories. |
| **Properties** | `properties` | `links` | Typed properties of the entries, each with **Name** and **Type**; see [[Properties]]. |

Every collection has the property `links`, of type **List**. A collection whose folder is missing shows a warning mark. The default collections:

| Collection | Folder | Own pages | Address prefix | Nested |
|---|---|---|---|---|
| `authors` | `authors` | on | `authors` | off |
| `categories` | `categories` | on | `categories` | on |
| `media` | `media` | never | | off |

`media` is the built-in collection of media notes (`kind: media` in the JSON). Its sub-page shows only **Name**, **Folder** and **Properties**. Its notes describe attachments and never get pages of their own. See [[Describe images with media notes]].

## Defaults and Delete

A fresh install has these entries. They can't be deleted, and their names (for the main language: its code) can't be changed:

| Entry | Where in the settings |
|---|---|
| The main language, whichever is first in the list (`en` on a fresh install). Its code can't be changed; its **Name**, **Title** and **Description** can. | **Website → Languages** |
| The menu `main` | **Pages → Menus** |
| The content base `posts` | **Content bases** |
| The link properties `authors` and `category` of every content base; their collection and **Several entries** are fixed too | **Properties** of each base |
| The collections `authors`, `categories` and `media` | **Collections** |
| The property `links` of every collection; its type is fixed too | **Properties** of each collection |

The sub-page of a default ends with a line **Default** (for the main language, **Main language**) instead of a delete button. Every other entry's sub-page ends with **Delete**, which asks for confirmation first.

On first run the plugin also creates the folders and the page `pages/Home.md` (`title: Home`, `slug: index`, a draft), unless a page already has `slug: index` or `pages/Home.md` exists. You can edit or delete that note. If neither is there, **Create missing folders** creates it again.

## Names

Names of content bases, collections, properties, menu keys and language codes may contain letters, digits, hyphens and underscores, and must be unique in their list. A registered property cannot use the name of a built-in property, such as `title` or `tags`.

## What changes do

| Change | What happens |
|---|---|
| Change a **Folder** or **Attachments folder** | Once you stop typing, the plugin moves the folder to the new path. The notes go along, and Obsidian updates the links to them. |
| Change a folder to a path that already exists | The folder and the setting stay as they were, and a notice says so. |
| Clear an **Attachments folder** | Nothing moves; the folder becomes an ordinary folder of the area. |
| Set an **Attachments folder** that was empty | Nothing moves and no folder is created. Run **Create missing folders**. |
| Add a content base or collection | Its folder is created. |
| Rename a collection | Link properties that point to it are updated to the new name. |
| Change an **Address prefix** | Addresses change. A published note's old address redirects to the new one. |
| Change **Language prefix** | Every address of the main language gains or loses its prefix, such as `/en/about` and `/about`. Old addresses of published notes redirect to the new ones. |
| Move another language to the top of **Languages** (by dragging, or with **Make main language**) | That language is now the main one. Notes without `lang` are in it, so their addresses move to that language; with the default **Language prefix**, `/en/about` becomes `/de/about`. With **All but the main language**, their addresses stay as they are, without a prefix; instead, notes with `lang: en` gain `/en` and notes with `lang: de` lose `/de`. Old addresses of published notes redirect to the new ones. Give the notes of the former main language a `lang` first; see [[Translate your site]]. |
| Delete a content base or collection | It is unregistered. Its folder and notes stay in the vault but are no longer published. Link properties that point to a deleted collection stop working. |
| Delete a language | The language gets no row in `cms_site` and no menus. Notes that still have that `lang` keep their addresses with its prefix. |
| Delete a link property or collection property | Notes keep the property, but it is no longer published. |
| Delete a menu | Websites that ask for it get no menu. |

After you edit `data.json` by hand, run **Create missing folders** ([[Commands]]).
