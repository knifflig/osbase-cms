---
title: Folders and settings
description: The folders the CMS reads, which notes count, and every setting with its default, for website, pages, menus, content bases, collections, features and logging.
draft: false
audience: "[[intermediate]]"
order: 1
next: "[[Properties]]"
date: 2026-12-19
---
This page lists the folders SupaBase CMS reads, the rules that decide which notes count, and every setting on the **Website**, **Pages**, **Content bases**, **Collections**, **Features** and **Logging** pages of the settings tab, with its default.

## The three areas

The folder a note is in decides what it is. There is no `type` property.

| Area | Folder setting | Default folder | Holds | Kind of note | Address |
|---|---|---|---|---|---|
| Pages | **Pages → Folder** | `pages` | Standalone pages: the home pages, and one folder per menu with its pages | page | `/<language>/<slug>`, e.g. `/en/about`; the language's home page (**Home page** in the settings) is `/en` |
| Content | **Content bases → Folder** | `content` | One folder per content base | content note | `/<language>/<address prefix>/<slug>`, e.g. `/en/posts/feed-your-starter`; with **Multipage content** on, the pages of a multipage post sit below its start page |
| Collections | **Collections → Folder** | `collections` | One folder per collection | entry, or media note in the media collection | `/<language>/<address prefix>/<slug>` if the collection's entries get their own pages; otherwise none |

`<language>` is the note's `lang`, or the main language for notes without one. With **Language prefix** set to **All but the main language**, addresses in the main language have none: `/about`, and the home page `/` (see Website below).

With the default settings and **Multipage content** turned on, a vault with an About page and one multipage post looks like this:

```text
pages/                     pages
  home.md                  the home page (Website → Home page), created on first run as a draft
  main/                    the pages of the menu main
    About.md               /en/about
  footer/                  the pages of the menu footer
    Contact.md             created on first run as drafts
    Imprint.md
    Privacy policy.md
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
| Pages | A folder directly in the pages folder that is named like a menu's **Key** puts its pages in that menu; pages directly in the pages folder are in no menu. Below that, a folder with a folder note puts the folder's other pages below the folder note; without one, it changes nothing. A page's own `up` always wins. A menu's own folder note, such as `pages/main/main.md`, is a page of the menu, not a parent. | `pages/main/Guide/Install.md` is in the menu `main` and sits below `pages/main/Guide/Guide.md`: `/en/guide/install` |
| Content | With **Multipage content** on (see Features below), a folder directly in the base folder is a **multipage post**. The note named like the folder is its start page; every other note in it is a page of the post. A deeper folder with a folder note is a section; without one it adds no level. With it off, subfolders change nothing: every note in the base is a single post. | On: `content/posts/Sourdough basics/Mix the dough.md` is `/en/posts/sourdough-basics/mix-the-dough`. Off: `/en/posts/mix-the-dough` |
| Collections | Changes nothing. Entries nest only with `up`, if **Entries can nest** is on. | `collections/categories/old/Rye.md` is the entry `Rye` |

With **Multipage content** on, a note in a post folder without a start page gets no address and is reported as `missing-start-page`. Folder names never appear in addresses; only the slugs of folder notes do. How to build a multipage post: [[Write a multipage book]].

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

Open **Settings → SupaBase CMS**. Changes are saved at once to `.obsidian/plugins/supabase-cms/data.json`. Lists (languages, properties, menus, extra items, content bases, collections) are edited on their own sub-pages, and the settings search finds every field.

![[setup-settings-tab.png|The SupaBase CMS settings tab with the Sync plugin line, the pages Website, Pages, Content bases, Collections, Features (8 of 8 on) and Logging, and the group Database]]

The database reads the same file. SupaBase Jump syncs it only with its option **Sync settings, themes and plugins** on; without it no note is processed, and the database reports `no-settings` in the view `cms_issues` (see [[Problem codes]]). When the synced settings change, the database processes the whole site again.

The JSON names in the tables below are the keys in `data.json`. If you edit the file by hand, the plugin reloads it. Missing fields and values of the wrong type get their defaults, and a missing default entry is put back at the front of its list.

## Website

![[setup-site-settings.png|The Website page with Address, Home page, Icon, Cover, Cover alternative text, Links, the dropdown Language prefix set to Every language, and the list Languages with English, marked en, main language, and Deutsch, marked de]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Address** | `site.url` | empty | The website's URL, e.g. `https://crumb.example`. |
| **Home page** | `site.languages[0].home` | `[[home]]` | The main language's home page; the same field as **Home page** on its sub-page (below). |
| **Icon** | `site.icon` | empty | An emoji, the name of a Lucide icon (the icon set Obsidian uses), or an image (a link to an attachment, a path or a URL). |
| **Cover** | `site.cover` | empty | Social image of the website: a link to an attachment, e.g. `[[cover.png]]`. |
| **Cover alternative text** | `site.coverAlt` | empty | Alternative text of the cover. |
| **Links** | `site.links` | none | Profiles and other sites, one URL per line. |
| **Language prefix** | `site.languagePrefix` | **Every language (/en/…)** (`all`) | Which addresses start with their language. **Every language (/en/…)**: all of them, such as `/en/about`, `/de/ueber-uns`, and the home pages `/en` and `/de`. **All but the main language** (`others`): the main language's addresses have none, such as `/about` and the home page `/`; the others keep theirs. Changing it moves addresses, and the old ones redirect to the new ones. |
| **Languages** | `site.languages` | English (`en`) | Every language of the website, in order. The first is the main language: notes without `lang` are in it. The list shows each language's **Name** with its code, the first with `main language`. Click **+** next to **Languages** to add one; it asks for the code. Drag a language to change the order; dragging one to the top makes it the main language. |

Each language:

![[website-language-de.png|The sub-page of the language Deutsch with Name, Code, Title, Description, Home page, the list Names, Make main language and Delete the language de]]

| Field | JSON | Meaning |
|---|---|---|
| **Name** | `name` | The language's name, written in that language (`Deutsch`), as a language switcher shows it. Filled in from the code for a new language; empty for a code the plugin doesn't know and for languages from settings of an older version of the plugin, and the list then shows the code. |
| **Code** | `code` | The language code as written in `lang`, e.g. `de`. Letters, digits, `-` and `_`, stored in lower case as you type; a code that is already in the list is refused. |
| **Title** | `title` | The website's title in this language. Empty: the main language's title. |
| **Description** | `description` | The website's description in this language, for search results and social cards. Empty: the main language's description. |
| **Home page** | `home` | The language's home page: a link to a page in this language. Default: `[[home]]` (`pages/home.md`) for the main language, `[[home.<code>]]` (`pages/home.<code>.md`) for the others. The page gets the language's own address: `/en`, `/de`, or `/` for a main language without prefix. The main language must have one (`missing-home`). Another language uses the main language's home page, and its own address redirects there (302), while its **Home page** is empty, links a note that is not a page with this `lang` (`bad-home`), or links a page that is not published. |
| **Names** | `names.<code>` of each content base and collection | One sub-page per content base and collection except media, each with **Title** and **Description**: the heading and introduction of its listing, such as `/de/posts`, in this language. Empty title: the main language's, else the name of the base or collection. Empty description: the main language's, else none. |

When you add a language, the plugin creates its home page `pages/home.<code>.md`: a draft with `title: Home`, `lang: <code>` and `translationOf: "[[home]]"`. It does so only while **Home page** is the default link and leads nowhere.

Below these fields, the main language shows the line **Main language**: it can't be deleted, and its code can't change. Every other language shows **Make main language**, which moves it to the top of the list, and **Delete the language** with its code.

![[website-language-en.png|The sub-page of the language English with Name, the code en greyed out, Title, Description, Home page, the list Names and the line Main language]]

The website's icon, cover and home pages are checked by the database only. A missing file gives `missing-media`, and a home page that does not exist gives `broken-link`, both with the settings file as their path.

## Pages

![[pages-settings.png|The Pages page with Folder, Attachments folder, the button Create missing folders, an empty Properties list and the menus footer and main]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `pages.folder` | `pages` | Notes in this folder are pages. Cannot be empty. |
| **Attachments folder** | `pages.attachments` | `_attachments` | Inside the pages folder. Its files are not pages. |
| **Create missing folders** | | | A button. It does the same as the command of that name ([[Commands]]). |
| **Properties** | `pages.properties` | none | Link properties of pages. Each links to the entries of one collection; see [[Properties]]. |
| **Menus** | `menus` | `main`, `footer` | The menus a website can ask for, described below. |

Each entry of **Properties** (here and on a content base):

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Name** | `name` | | The property name in the notes. |
| **Collection** | `collection` | a collection of the same name, else the first one that is not media | Values must link to entries of this collection. The media collection is not offered. |
| **Several entries** | `multiple` | off | On: a list of links. Off: one link; only the first value counts. |

A property whose collection no longer exists shows a warning mark.

## Menus

Menus are on the **Pages** page, in the list **Menus**. The defaults are `main` and `footer`. Click **+** next to **Menus** to add one; it asks for a key and creates the menu's folder. Menus can be reordered.

Every menu has a folder in the pages folder, named like its key: `pages/main/`, `pages/footer/`. The pages in that folder make up the menu. The folder never appears in addresses: `pages/main/About.md` is `/en/about`.

![[menu-main-settings.png|The menu main with its key and five extra items with their order]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Key** | `menus[].key` | | Websites ask for a menu by key, e.g. `main`, `footer`. It is also the name of the menu's folder in the pages folder. Letters, digits, `-` and `_`; unique. Changing it moves the folder. The keys `main` and `footer` can't be changed. |
| **Extra items** | `menus[].items` | none | Further items. Click **+** next to **Extra items** to add an empty item, with an **Order** 10 higher than the highest one in the menu. |

Each extra item:

![[menu-extra-item.png|An extra item with Target obsidian-supabase-cms, Label Documentation, Order 70, Language Every language and a Delete button]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Target** | `target` | empty | What the item links to: a note (suggested as you type and written as `[[Note]]`; a name or a vault path works too), the name of a content base, the name of a collection whose entries get their own pages, or a URL. A content base or collection links to its listing, e.g. `/en/posts`. An item without a target, or with a collection whose entries have no pages, is left out. |
| **Label** | `label` | empty | The text of the item, the same in every language. Empty: for a content base or collection, the title of its listing in the menu's language (from **Names**, else the main language's, else the name); else the label in the target link, else the title of the note the item leads to, else the URL. |
| **Order** | `order` | | A number. The item's place among the top-level pages, compared with their `order` property. |
| **Language** | `lang` | **Every language** (empty) | **Every language**, or one of the **Languages**: the item then appears only in that language's menu. |

A website gets each menu once per language, in the view `cms_menus` ([[Database views]]). The menu is made like this:

- The published pages of that language in the menu's folder, as a tree of up to three levels. A page sits below its `up`, else below the folder note of the nearest folder above it. The menu's own folder note, such as `pages/main/main.md`, is a top-level page of the menu, not a parent.
- Pages directly in the pages folder, such as the home pages, are in no menu.
- The top-level pages are sorted by `order` (a missing `order` counts as 0), then by title. Sub-pages are sorted the same way below their parent.
- A page with `menu: false` is left out, together with its sub-pages.
- The extra items sit among the top-level pages by **Order**. On the same order, pages come first. The order of the list in the settings only decides between items of the same **Order**.
- An extra item for a note leads to the note's translation in the menu's language where there is one, else to the note itself. It is left out while the reader can read neither, so a members-only note appears only in the menus members get. A listing gets the address in the menu's language, e.g. `/en/posts` or `/de/posts`.

Menu targets are links in the settings, so only the database checks them. A note target that does not exist gives `broken-link` on the settings file, with a message such as `Menu main, item 3: "Bake the loaf" does not exist.`

## Content bases

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `content.folder` | `content` | Holds one folder per content base. Cannot be empty. |
| **Attachments folder** | `content.attachments` | `_attachments` | Inside the content folder. Its files are not content. |
| **Create missing folders** | | | A button, as on the **Pages** page. |
| **Content bases** | `content.bases` | `posts` | The registered content bases. Click **+** next to **Content bases** to add one; it asks for a name. |

Each content base:

| Field | JSON | Default for a new base | Meaning |
|---|---|---|---|
| **Name** | `name` | | Shown in the settings, in **New note in…** and as the `base` column in the database. |
| **Folder** | `folder` | the name | Inside the content folder. With **Multipage content** on, a folder in it with a note of the same name is one multipage post. |
| **Address prefix** | `route` | the name in lower case | Notes get addresses like `/<language>/<prefix>/<slug>`. |
| **Title** | `names.<main language>.title` | empty | The heading of the base's listing, such as `/en/posts`, in the main language. Empty: the name. Other languages: **Website → Languages → Names**. |
| **Description** | `names.<main language>.description` | empty | The introduction of the listing in the main language. Empty: none. |
| **Properties** | `properties` | `authors`, `category` | Link properties, as on the **Pages** page. |

Every content base has the link properties `authors` (collection `authors`, several entries) and `category` (collection `categories`, one entry). A content base whose folder is missing shows a warning mark.

## Collections

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `collections.folder` | `collections` | Holds one folder per collection. Cannot be empty. |
| **Attachments folder** | `collections.attachments` | `_attachments` | Inside the collections folder. Its files are not entries. |
| **Create missing folders** | | | A button, as on the **Pages** page. |
| **Collections** | `collections.items` | `authors`, `categories`, `media` | The registered collections. Click **+** next to **Collections** to add one; it asks for a name. |

Each collection:

| Field | JSON | Default for a new collection | Meaning |
|---|---|---|---|
| **Name** | `name` | | Link properties refer to the collection by this name. |
| **Folder** | `folder` | the name | Inside the collections folder. |
| **Entries get their own pages** | `public` | off | On: each entry has an address and appears in `cms_entries`. Off: entries have no address; websites read them from `cms_collections`. See [[Database views]]. |
| **Address prefix** | `route` | the name in lower case | Shown only when entries get their own pages. Addresses like `/<language>/<prefix>/<slug>`. |
| **Entries can nest** | `nested` | off | An entry can sit below another entry of the same collection with `up`, like subcategories. |
| **Title**, **Description** | `names.<main language>` | empty | The heading and introduction of the collection's listing in the main language, as for a content base. |
| **Properties** | `properties` | `links` | Typed properties of the entries, each with **Name** and **Type**; see [[Properties]]. |

Every collection has the property `links`, of type **List**. A collection whose folder is missing shows a warning mark. The default collections:

| Collection | Folder | Own pages | Address prefix | Nested |
|---|---|---|---|---|
| `authors` | `authors` | on | `authors` | off |
| `categories` | `categories` | on | `categories` | on |
| `media` | `media` | never | | off |

`media` is the built-in collection of media notes (`kind: media` in the JSON). Its sub-page shows only **Name**, **Folder** and **Properties**. Its notes describe attachments and never get pages of their own. See [[Describe images with media notes]].

## Features

The **Features** page lists what the CMS does, one sub-page per feature. The features under **Always on** can't be turned off. The ones under **Optional** are off by default. The buttons and complementary plugins on these pages are described in [[Commands]].

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Use multipage content** | `features.multipage` | off | On the sub-page **Multipage content**. Turns on multipage posts and the properties `next`, `prev` and `same`. You can switch it on only while the plugin Folder notes is installed and enabled. Otherwise an alert says what to do, and the switch stays off. |

With **Multipage content** off:

- Every note in a content base is a single post at `/<language>/<address prefix>/<slug>`, even in a subfolder. No note is reported as `missing-start-page`.
- `next`, `prev` and `same` are ignored on every page, content note and entry, and each one is reported as `multipage-off` ([[Problem codes]]).
- The commands **New multipage post in…** and **New chapter after this one** are not available, and **New page below this one** is not offered on content notes.
- A new dashboard lists every note of a content base in its view, not just the start pages.

`up` works either way: pages and the entries of a nested collection still nest.

If Multipage content is on while Folder notes is not enabled, for example after you disabled the plugin, the page shows a warning, and the plugin writes a warning to the log each time it starts. In `data.json`, a feature that the plugin doesn't know is dropped, and a value that is not `true` or `false` counts as off.

## Logging

**Logging** is a page of the settings tab, between the page **Features** and the group **Database**. Its status line shows `Debug mode on` or `Debug mode off`. The page decides which log records of the plugin go where and how long they are kept. How to use it when something goes wrong: [[Turn on debug logging and send a report]].

The levels, from the most records to the fewest, are **Trace**, **Debug**, **Info**, **Warning**, **Error** and **Fatal**. The log file, the Log tab and the developer console are the three targets. A target set to a level gets the records of that level and above; **Off** gets none.

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Debug mode** | `logging.debug` | off | Off: warnings and errors go to the log file and the Log tab, and nothing goes to the developer console. The fields **Log file** to **Areas** are hidden. On: the levels set below apply. |
| **Log file** | `logging.levels.file` | **Debug** | Shown in debug mode. The lowest level written to the log file, or **Off**. |
| **Log tab** | `logging.levels.view` | **Debug** | Shown in debug mode. The lowest level listed in the Log tab in the right sidebar, or **Off**. A failed action still shows its own alert. If your settings still have the older key `logging.levels.notice`, the plugin removes it. |
| **Developer console** | `logging.levels.console` | **Debug** | Shown in debug mode. The lowest level written to Obsidian's developer console (**View → Toggle developer tools**), or **Off**. |
| **Areas** | `logging.areas` | **Default** for every area | Shown in debug mode. One dropdown per area of the plugin (table below): **Default**, or a level. A level replaces the level of every target that is not **Off**, for that area's records only. **Default** uses the targets' levels. |
| **Keep log files** | `logging.fileDays` | 7 | Days, at least 1. Older log files are deleted from the device; the database keeps their rows. |
| **Keep database log rows** | `logging.tableDays` | 90 | Days, 0 or more. The database deletes older rows of `cms_logs`. 0 keeps every row. |

Below the fields:

- **Open log** opens the Log tab, as the command of that name does ([[Commands]]).
- **Copy debug report** copies a report for a bug report to the clipboard, as the command of that name does ([[Commands]]). The text next to the button names the log folder. If the log file can't be written, it also says why.
- **Logging is shared** appears only when another plugin set up the same logging library first. These settings then have no effect until Obsidian restarts.

The areas:

| Area in the settings | JSON key | `category` in `cms_logs` |
|---|---|---|
| Settings | `settings` | `supabase-cms.settings` |
| New notes | `notes` | `supabase-cms.notes` |
| Folders, bases and collections | `structure` | `supabase-cms.structure` |
| Checks | `check` | `supabase-cms.check` |
| Dashboard | `dashboard` | `supabase-cms.dashboard` |
| Database setup | `setup` | `supabase-cms.setup` |
| Vault access | `vault` | `supabase-cms.vault` |
| SupaBase Jump | `jump` | `supabase-cms.jump` |
| Logging itself | `log` | `supabase-cms.log` |

### Log files

The plugin writes its log records to the folder `logs` inside its own plugin folder:

```text
.obsidian/plugins/supabase-cms/logs/2026-12-20-k3f9x2ab.jsonl
```

- `.obsidian` is the vault's configuration folder. The file name is the day in UTC and a code of eight letters and digits for the device, so each device writes its own files. Past 1 MB, a new file gets `-2`, `-3` and so on at the end of the name.
- Each line is one record in JSON. The plugin appends new records every 10 seconds and when it is unloaded.
- A property's value is written as `[redacted]` when its name contains one of these whole words: `key`, `token`, `secret`, `password`, `passwd`, `email`, `auth`, `authorization` or `cookie`. This includes names joined from several words, such as `apiKey` or `auth_header`. A property such as `authors` is not redacted.
- When the plugin starts and every six hours after that, it deletes the log files in the folder whose day is more than **Keep log files** days ago, the files of other devices included.
- SupaBase Jump syncs the folder along with the plugin when **Sync settings, themes and plugins** is on. The database reads each record once into the view `cms_logs` ([[Database views]]). It leaves out records older than **Keep database log rows** days, and deletes the site's older rows each time it reads a log file. A line that is not a log record is left out and reported as `bad-log` ([[Problem codes]]).

## Defaults and Delete

A fresh install has these entries. They can't be deleted, and their names (for the main language: its code) can't be changed:

| Entry | Where in the settings |
|---|---|
| The main language, whichever is first in the list (`en` on a fresh install). Its code can't be changed; its **Name**, **Title** and **Description** can. | **Website → Languages** |
| The menus `main` and `footer` | **Pages → Menus** |
| The content base `posts` | **Content bases** |
| The link properties `authors` and `category` of every content base; their collection and **Several entries** are fixed too | **Properties** of each base |
| The collections `authors`, `categories` and `media` | **Collections** |
| The property `links` of every collection; its type is fixed too | **Properties** of each collection |

The sub-page of a default ends with a line **Default** (for the main language, **Main language**) instead of a delete button. Every other entry's sub-page ends with **Delete**, which asks for confirmation first.

On first run the plugin also creates the folders, one per menu among them, and these pages, all drafts with `title` set:

- `pages/home.md` (`title: Home`), while the main language's **Home page** is still `[[home]]` and that link leads nowhere. **Create missing folders** creates it again under the same condition.
- `pages/footer/Contact.md`, `pages/footer/Imprint.md` and `pages/footer/Privacy policy.md`, only when the plugin has just created the folder `pages/footer`. Once you delete them, they don't come back.

You can edit, move or delete all of them.

## Names

Names of content bases, collections, properties, menu keys and language codes may contain letters, digits, hyphens and underscores, and must be unique in their list. A registered property cannot use the name of a built-in property, such as `title` or `tags`.

## What changes do

| Change | What happens |
|---|---|
| Change a **Folder** or **Attachments folder** | Once you stop typing, the plugin moves the folder to the new path. The notes go along, and Obsidian updates the links to them. |
| Change a folder to a path that already exists | The folder and the setting stay as they were, and an alert says so. |
| Clear an **Attachments folder** | Nothing moves; the folder becomes an ordinary folder of the area. |
| Set an **Attachments folder** that was empty | Nothing moves and no folder is created. Run **Create missing folders**. |
| Add a content base, collection or menu | Its folder is created. |
| Add a language | Its home page `pages/home.<code>.md` is created as a draft, unless its **Home page** link already leads to a note. |
| Rename a collection | Link properties that point to it are updated to the new name. |
| Change a menu's **Key** | The plugin moves the menu's folder in the pages folder. Addresses don't change. |
| Change an **Address prefix** | Addresses change. A published note's old address redirects to the new one. |
| Change **Language prefix** | Every address of the main language gains or loses its prefix, such as `/en/about` and `/about`. Old addresses of published notes redirect to the new ones. |
| Move another language to the top of **Languages** (by dragging, or with **Make main language**) | That language is now the main one. Notes without `lang` are in it, so their addresses move to that language; with the default **Language prefix**, `/en/about` becomes `/de/about`. With **All but the main language**, their addresses stay as they are, without a prefix; instead, notes with `lang: en` gain `/en` and notes with `lang: de` lose `/de`. Old addresses of published notes redirect to the new ones. Give the notes of the former main language a `lang` first; see [[Translate your site]]. |
| Delete a content base or collection | It is unregistered. Its folder and notes stay in the vault but are no longer published. Link properties that point to a deleted collection stop working. |
| Delete a language | The language gets no row in `cms_site` and no menus. Notes that still have that `lang` keep their addresses with its prefix. |
| Delete a link property or collection property | Notes keep the property, but it is no longer published. |
| Delete a menu | Websites that ask for it get no menu. Its folder and pages stay; the pages keep their addresses and are in no menu. |

After you edit `data.json` by hand, run **Create missing folders** ([[Commands]]).
