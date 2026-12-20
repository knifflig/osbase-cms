---
title: Folders and settings
description: The folders the CMS reads, which notes count, and every setting with its default, for sync, website, pages, menus, content, collections, features and logging.
draft: false
order: 1
---
This page lists the folders SupaBase CMS reads, the rules that decide which notes count, and every setting in the settings tab, with its default: **Sync plugin**, **Website**, **Pages** with the menus, **Content bases**, **Collections**, **Features** and **Logging**.

## The three areas

The folder a note is in decides what it is. There is no `type` property.

| Area | Folder setting | Default folder | Holds | Kind of note | Address |
|---|---|---|---|---|---|
| Pages | **Pages → Folder** | `pages` | Standalone pages: the home pages, single pages such as About, and sections as folders with a folder note | page | `/<language>/<slug>`, e.g. `/en/about`; the language's home page (**Home page** in the settings) is `/en` |
| Content | **Content bases → Folder** | `content` | One folder per content base | content note | `/<language>/<address prefix>/<slug>`, e.g. `/en/posts/feed-your-starter`; with **Multipage content** on, the pages of a multipage post sit below its start page |
| Collections | **Collections → Folder** | `collections` | One folder per collection | entry, or media note in the media collection | `/<language>/<address prefix>/<slug>` if the collection's entries get their own pages; otherwise none |

`<language>` is the note's `lang`, or the main language for notes without one. With **Language prefix** set to **All but the main language**, addresses in the main language have none: `/about`, and the home page `/` (see Website below).

With the default settings and **Multipage content** turned on, a vault with an About page, a Guide section and one multipage post looks like this:

```text
pages/                       pages
  home.md                    the home page (Website → Home page), created on first run as a draft
  About.md                   /en/about
  Guide/
    Guide.md                 /en/guide, a folder note
    Install.md               /en/guide/install, below Guide
  Contact.md                 created on first run as drafts, listed in the footer menu
  Imprint.md
  Privacy policy.md
  _attachments/              attachments of pages
content/
  posts/                     content base "posts"
    Feed your starter.md     a single post
    Sourdough basics/        a multipage post
      Sourdough basics.md    its start page
      Mix the dough.md       a page of the post
      _attachments/          the post's own attachments, with Store attachments in folder on
    _attachments/            attachments of the base posts
collections/
  authors/                   collection "authors"
    _attachments/
  categories/                collection "categories"
    _attachments/
  media/                     media notes
    _attachments/
```

## Subfolders

What a subfolder means depends on the area. A folder note is a note named exactly like the folder it is in, such as `Guide/Guide.md`.

| Area | A subfolder | Example |
|---|---|---|
| Pages | A folder with a folder note puts the folder's other pages below the folder note. Without one, it changes nothing. A page's own `up` always wins. | `pages/Guide/Install.md` sits below `pages/Guide/Guide.md`: `/en/guide/install` |
| Content | With **Multipage content** on (see Features below), a folder directly in the base folder is a **multipage post**. The note named like the folder is its start page; every other note in it is a page of the post. A deeper folder with a folder note is a section; without one it adds no level. With it off, subfolders change nothing: every note in the base is a single post. | On: `content/posts/Sourdough basics/Mix the dough.md` is `/en/posts/sourdough-basics/mix-the-dough`. Off: `/en/posts/mix-the-dough` |
| Collections | Changes nothing. Entries nest only with `up`, if **Entries can nest** is on. | `collections/categories/old/Rye.md` is the entry `Rye` |

With **Multipage content** on, a note in a post folder without a start page gets no address and is reported as `missing-start-page`. Folder names never appear in addresses; only the slugs of folder notes do. Folders don't put a page in a menu: a menu lists exactly the items in its settings (see Menus below). How to build a multipage post: [[Write a multipage book]].

## Attachments folders

The pages, each content base and each collection have their own **Attachments folder**, inside their own folder. The default is `_attachments` everywhere:

| Attachments folder of | Setting | Default path |
|---|---|---|
| The pages | **Pages → Attachments folder** | `pages/_attachments` |
| A content base | **Attachments folder** on the base's sub-page | `content/posts/_attachments` |
| A collection | **Attachments folder** on the collection's sub-page | `collections/authors/_attachments` |
| A multipage post | **Features → Multipage content → Attachments folder**, while **Store attachments in folder** is on | `content/posts/Sourdough basics/_attachments` |

- When you paste or drop an image or another file into a note of the CMS, Obsidian saves it in the attachments folder of the note's area, a multipage post's own folder first. The folder is created when needed. Notes outside the CMS keep Obsidian's own setting **Default location for new attachments**.
- Files in an attachments folder are never notes of the CMS, even `.md` files. Subfolders are allowed.
- An empty value means the pages, base or collection have no attachments folder. Their new attachments then go where Obsidian's own setting puts them.

Links to files in other folders of the vault work too. An attachment becomes readable from the website only while a published note uses it, and only for readers who may read that note; see [[Images and privacy]].

## Which notes count

A file is a note of the CMS when all of these hold:

1. It is a `.md` file and not a conflict copy. SupaBase Jump makes a conflict copy when a note changed on two devices at once. Its name looks like `<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md`.
2. It is in the pages folder, in the folder of a registered content base, or in the folder of a registered collection.
3. It is not in an attachments folder: the one of its pages, base or collection, or a multipage post's own.

If one folder is inside another, the inner one wins: a base folder inside the pages folder belongs to the base.

Everything else is not processed: a note at the vault root, in another folder, or in a folder under `content/` or `collections/` that no base or collection is registered for. **Check this note** reports such a note as `not-processed`.

| Note | Kind |
|---|---|
| `content/recipes/Rye bread.md` | not processed, until you add a content base `recipes` |
| `content/posts/_attachments/notes.md` | not processed: attachments folder |
| `Ideas.md` | not processed: vault root |

## Where the settings are saved

Open **Settings → SupaBase CMS**. The tab has these pages, in this order: **Sync plugin**, **Website**, **Pages**, **Content bases**, **Collections**, **Features** and **Logging**. Changes are saved at once to `.obsidian/plugins/supabase-cms/data.json`. Lists (languages, properties, menus, menu items, sub-items, content bases, collections) are edited on their own sub-pages, and the settings search finds every field.

![[setup-settings-tab.png|The SupaBase CMS settings tab with the pages Sync plugin, Website, Pages, Content bases, Collections, Features and Logging]]

The database reads the same file. SupaBase Jump syncs it only with its option **Sync settings, themes and plugins** on; without it no note is processed, and the database reports `no-settings` in the view `cms_issues` (see [[Problem codes]]). When the synced settings change, the database processes the whole site again.

The JSON names in the tables below are the keys in `data.json`. If you edit the file by hand, the plugin reloads it. Missing fields and values of the wrong type get their defaults, and a missing default entry is put back at the front of its list.

Fields that name a file (**Home page**, **Favicon**, the logo's **Path**, **Cover**, a menu item's **Target**) take its vault path, such as `pages/home.md`. They suggest files as you type and write the path of the one you pick. When you rename or move the file, or a folder above it, in Obsidian, the path follows. A link such as `[[home]]` works too and stays as written.

## Sync plugin

The CMS works without SupaBase Jump: every setting and command works in the vault. Connecting a Supabase database through SupaBase Jump lets you sync other devices and put a website on top. This page shows where that connection stands.

![[sync-plugin-settings.png|The Sync plugin page: Status Connected vault followed by an ID, the rows Signed in as, This device and Last sync, SupaBase Jump under Plugin, and the three buttons under Database]]

In the list, the entry **Sync plugin** shows the state of the connection only as an icon at the start of its description: a badge with a plus when SupaBase Jump is not installed, a plain badge while it is installed but not connected, and a badge with a check when it is connected. The row **Status** on the page says what to do next:

| Icon | State | Text of the row **Status** |
|---|---|---|
| Badge with a plus | SupaBase Jump is not installed | `You can use the CMS in this vault right away. To sync with other devices and put a website on top, install SupaBase Jump and connect your Supabase project.` |
| Badge | Installed, not enabled | `SupaBase Jump is installed but turned off. Turn it on to sync with your database.` |
| Badge | Enabled, setup not finished | `SupaBase Jump is on, but not set up yet. Finish its setup to connect your Supabase project.` |
| Badge | Connected, but **Sync settings, themes and plugins** is off | `Connected vault: <vault id>. Turn on "Sync settings, themes and plugins" in SupaBase Jump so your website gets these settings.` |
| Badge with a check | Ready | `Connected vault: <vault id>.` |

The entry also shows a warning mark while setup is not finished or the settings are not synced. A missing SupaBase Jump is not a warning.

| Row | Shown | Content |
|---|---|---|
| **Status** | always | The text in the table above. |
| **Signed in as** | while SupaBase Jump is enabled | The account SupaBase Jump syncs with, or `Not signed in.` |
| **This device** | while SupaBase Jump is enabled | The device name set in SupaBase Jump, or `No name set in SupaBase Jump.` |
| **Last sync** | while SupaBase Jump is enabled | The time of the last sync, or `Not synced yet.` |
| Group **Plugin** | always | One row for SupaBase Jump, built like the complementary plugins' rows ([[Commands]]): its state icon, an **Autosetup** button that stays greyed out, and **Install**, **Enable** or **Open**. |
| Group **Database** | always | **Copy setup SQL**, **Copy registration SQL** and **Copy removal SQL**; see [[Commands]]. |

## Website

![[setup-site-settings.png|The Website page with Address, Home page pages/home.md, Favicon, the sub-page Logo, Cover, Cover alternative text, Links, the dropdown Language prefix and the list Languages with English, marked en, main language, and Deutsch, marked de]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Address** | `site.url` | empty | The website's URL, e.g. `https://crumb.example`. |
| **Home page** | `site.languages[0].home` | `pages/home.md` | The main language's home page; the same field as **Home page** on its sub-page (below). |
| **Favicon** | `site.favicon` | empty | The small symbol browsers show for the website: the vault path of an image (SVG or PNG), an emoji, or the name of a Lucide icon (the icon set Obsidian uses). It counts as an image when it is a link, a URL, or a file name ending in `png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `svg` or `ico`. |
| **Logo** | `site.logo` | none | A sub-page, described below. |
| **Cover** | `site.cover` | empty | The picture shown when someone shares the website: the vault path of an image, e.g. `pages/_attachments/cover.png`. |
| **Cover alternative text** | `site.coverAlt` | empty | Alternative text of the cover. |
| **Links** | `site.links` | none | Profiles and other sites, one URL per line. |
| **Language prefix** | `site.languagePrefix` | **Every language (/en/…)** (`all`) | Which addresses start with their language. **Every language (/en/…)**: all of them, such as `/en/about`, `/de/ueber-uns`, and the home pages `/en` and `/de`. **All but the main language** (`others`): the main language's addresses have none, such as `/about` and the home page `/`; the others keep theirs. Changing it moves addresses, and the old ones redirect to the new ones. |
| **Languages** | `site.languages` | English (`en`) | Every language of the website, in order. The first is the main language: notes without `lang` are in it. The list shows each language's **Name** with its code, the first with `main language`. Click **+** next to **Languages** to add one; it asks for the code. Drag a language to change the order; dragging one to the top makes it the main language. |

The logo is shown in the header of the website, and a custom website can use it anywhere. Its entry shows the logo's **Name**, its **Path** if it has no name, or `None` while **Path** is empty.

![[website-logo-settings.png|The Logo sub-page with Name, Alternative text, Path and the toggle Wordmark]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Name** | `site.logo.name` | empty | The name the logo stands for, such as your brand. |
| **Alternative text** | `site.logo.alt` | empty | Describes the logo for people who can't see it. |
| **Path** | `site.logo.path` | empty | The logo file in the vault, e.g. `pages/_attachments/logo.svg`. |
| **Wordmark** | `site.logo.wordmark` | off | On: the logo already shows the name, so the site title next to it is hidden. |

Each language:

![[website-language-de.png|The sub-page of the language Deutsch with Name, Code, Title, Description, Home page pages/home.de.md, the list Names, Make main language and Delete the language de]]

| Field | JSON | Meaning |
|---|---|---|
| **Name** | `name` | The language's name, written in that language (`Deutsch`), as a language switcher shows it. Filled in from the code for a new language; empty for a code the plugin doesn't know and for languages from settings of an older version of the plugin, and the list then shows the code. |
| **Code** | `code` | The language code as written in `lang`, e.g. `de`. Letters, digits, `-` and `_`, stored in lower case as you type; a code that is already in the list is refused. |
| **Title** | `title` | The website's title in this language. Empty: the main language's title. |
| **Description** | `description` | The website's description in this language, for search results and social cards. Empty: the main language's description. |
| **Home page** | `home` | The language's home page: the vault path of a page in this language. Default: `pages/home.md` for the main language, `pages/home.<code>.md` for the others. The page gets the language's own address: `/en`, `/de`, or `/` for a main language without prefix. The main language must have one (`missing-home`). If another language's **Home page** is empty, names a note that is not a page with this `lang` (`bad-home`), or names a page that is not published, that language uses the main language's home page, and its own address redirects there (302). |
| **Names** | `names.<code>` of each content base and collection | One sub-page per content base and collection except media, each with **Title** and **Description**: the heading and introduction of its listing, such as `/de/posts`, in this language. Empty title: the main language's, else the name of the base or collection. Empty description: the main language's, else none. |

When you add a language, the plugin creates its home page `pages/home.<code>.md`: a draft with `title: Home`, `lang: <code>` and `translationOf: "[[home]]"`. It does so only while **Home page** is the default and leads nowhere.

Below these fields, the main language shows the line **Main language**: it can't be deleted, and its code can't change. Every other language shows **Make main language**, which moves it to the top of the list, and **Delete the language** with its code.

![[website-language-en.png|The sub-page of the language English with Name, the code en greyed out, Title, Description, Home page pages/home.md, the list Names and the line Main language]]

The website's favicon, logo, cover and home pages are checked by the database only. A missing file gives `missing-media`, and a home page that does not exist gives `broken-link`, both with the settings file as their path.

## Pages

![[pages-settings.png|The Pages page with Folder, Attachments folder, the button Autosetup, an empty Properties list and the menus header and footer]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `pages.folder` | `pages` | Notes in this folder are pages. Cannot be empty. |
| **Attachments folder** | `pages.attachments` | `_attachments` | Inside the pages folder. New attachments of pages go here; its files are not pages. |
| **Autosetup** | | | A button. It does the same as the command **Autosetup** ([[Commands]]). |
| **Properties** | `pages.properties` | none | Link properties of pages. Each links to the entries of one collection; see [[Properties]]. |
| **Menus** | `menus` | `header`, `footer` | The menus a website can ask for, described below. |

Each entry of **Properties** (here and on a content base):

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Name** | `name` | | The property name in the notes. |
| **Collection** | `collection` | a collection of the same name, else the first one that is not media | Values must link to entries of this collection. The media collection is not offered. |
| **Type** | `type` | **Single entry** (`single`) | **Single entry**: one link; only the first value counts. **List** (`list`): a list of links. Settings of an older version with `multiple` are read as these two. |

The list shows each property with its collection, such as `Entry of categories` or `List of authors`. A property whose collection no longer exists shows a warning mark.

## Menus

Menus are on the **Pages** page, in the list **Menus**. The defaults are `header` and `footer`, always first and in that order. Click **+** next to **Menus** to add one; it asks for a key.

A menu holds exactly the items you list in its settings, in their order. Folders and properties never add a note to a menu.

![[menu-header-settings.png|The menu header with its Key and the list Items: Tutorials, How-to guides, Reference, Explanation, Architecture and Blog]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Key** | `menus[].key` | | Websites ask for a menu by key, e.g. `header`, `footer`. Letters, digits, `-` and `_`; unique. The keys `header` and `footer` can't be changed. |
| **Items** | `menus[].items` | none | The menu's items. Click **+** next to **Items** to add an empty one. Drag an item to change its place: the order of the list is the order of the menu. |

Each item:

![[menu-item-settings.png|The item Reference with Target pages/Reference/Reference.md, an empty Label, Language Every language, the button Autodiscover and the list Sub-items with five pages]]

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Target** | `target` | empty | What the item links to: a note (its vault path, suggested as you type; a wikilink or a name works too), the name of a content base, the name of a collection whose entries get their own pages, or a URL. A content base or collection links to its listing, e.g. `/en/posts`. An item without a target, or with a collection whose entries have no pages, is left out with its sub-items. |
| **Label** | `label` | empty | The text of the item, the same in every language. Empty: for a content base or collection, the title of its listing in the menu's language (from **Names**, else the main language's, else the name); else the label in the target link, else the title of the note the item leads to, else the URL. |
| **Language** | `lang` | **Every language** (empty) | **Every language**, or one of the **Languages**: the item then appears only in that language's menu. |
| **Autodiscover** | | | A button that fills **Sub-items** from a folder (below). |
| **Sub-items** | `items` | none | The entries shown below the item, in list order. Click **+** next to **Sub-items** to add an empty one, and drag to reorder. Each has **Target** (`target`) and **Label** (`label`), as for an item, and the item's language. |

The entry of an item shows its label, else the title of its target, with the number of sub-items and its language. Every item and sub-item ends with a **Delete** button.

**Autodiscover** fills the sub-items from the folder of the item's target note. Its icon turns while it works.

- The target must be a note in a folder, such as a section's folder note `pages/Tutorials/Tutorials.md`. Otherwise an alert says so and what to do.
- It finds the other notes in that folder and the folder notes of its subfolders, attachments folders left out. They are sorted by `order`, notes without one last, then by title. Each found note becomes a sub-item with its vault path as **Target** and an empty **Label**.
- Sub-items you already have keep their place; new ones are added at the end. If nothing changes, a notice says `The sub-items are up to date.`
- If it would remove or change sub-items you have, a dialog asks first. **Remove entries that no longer exist** removes sub-items whose note is no longer in the folder; sub-items that lead elsewhere always stay. **Overwrite changed entries** clears the **Label** of sub-items that have one, so they show their note's title. New entries are always added.

A website gets each menu once per language, in the view `cms_menus` ([[Database views]]). The menu is made like this:

- Each item, then its sub-items below it, in the order of the lists.
- An item or sub-item for a note leads to the note's translation in the menu's language where there is one, else to the note itself. It is left out while the reader can read neither, so a members-only note appears only in the menus members get. A sub-item appears only below an item that is shown.
- A listing gets the address in the menu's language, e.g. `/en/posts` or `/de/posts`.

Menu targets are in the settings, so only the database checks them. A note target that does not exist gives `broken-link` on the settings file, with a message such as `Menu header, item 4.3: "pages/Nope.md" does not exist.` (item 4, sub-item 3).

## Content bases

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `content.folder` | `content` | Holds one folder per content base. Cannot be empty. |
| **Autosetup** | | | A button, as on the **Pages** page. |
| **Content bases** | `content.bases` | `posts` | The registered content bases. Click **+** next to **Content bases** to add one; it asks for a name. |

Each content base:

| Field | JSON | Default for a new base | Meaning |
|---|---|---|---|
| **Name** | `name` | | Shown in the settings, in **New note in…** and as the `base` column in the database. |
| **Folder** | `folder` | the name | Inside the content folder. With **Multipage content** on, a folder in it with a note of the same name is one multipage post. |
| **Address prefix** | `route` | the name in lower case | Notes get addresses like `/<language>/<prefix>/<slug>`. |
| **Attachments folder** | `attachments` | `_attachments` | Inside the base's folder, e.g. `content/posts/_attachments`. New attachments of the base's notes go here; its notes are not published. |
| **Title** | `names.<main language>.title` | empty | The heading of the base's listing, such as `/en/posts`, in the main language. Empty: the name. Other languages: **Website → Languages → Names**. |
| **Description** | `names.<main language>.description` | empty | The introduction of the listing in the main language. Empty: none. |
| **Properties** | `properties` | `authors`, `category` | Link properties, as on the **Pages** page. |

Every content base has the link properties `authors` (collection `authors`, type **List**) and `category` (collection `categories`, type **Single entry**). A content base whose folder is missing shows a warning mark.

## Collections

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Folder** | `collections.folder` | `collections` | Holds one folder per collection. Cannot be empty. |
| **Autosetup** | | | A button, as on the **Pages** page. |
| **Collections** | `collections.items` | `authors`, `categories`, `media` | The registered collections. Click **+** next to **Collections** to add one; it asks for a name. |

Each collection:

| Field | JSON | Default for a new collection | Meaning |
|---|---|---|---|
| **Name** | `name` | | Link properties refer to the collection by this name. |
| **Folder** | `folder` | the name | Inside the collections folder. |
| **Entries get their own pages** | `public` | off | On: each entry has an address and appears in `cms_entries`. Off: entries have no address; websites read them from `cms_collections`. See [[Database views]]. |
| **Address prefix** | `route` | the name in lower case | Shown only when entries get their own pages. Addresses like `/<language>/<prefix>/<slug>`. |
| **Attachments folder** | `attachments` | `_attachments` | Inside the collection's folder, e.g. `collections/authors/_attachments`. New attachments of its entries go here; its notes are not published. |
| **Entries can nest** | `nested` | off | An entry can sit below another entry of the same collection with `up`, like subcategories. |
| **Title**, **Description** | `names.<main language>` | empty | The heading and introduction of the collection's listing in the main language, as for a content base. |
| **Properties** | `properties` | `links` | Typed properties of the entries, each with **Name** and **Type**; see [[Properties]]. |

Every collection has the property `links`, of type **List**. A collection whose folder is missing shows a warning mark. The default collections:

| Collection | Folder | Own pages | Address prefix | Nested |
|---|---|---|---|---|
| `authors` | `authors` | on | `authors` | off |
| `categories` | `categories` | on | `categories` | on |
| `media` | `media` | never | | off |

`media` is the built-in collection of media notes (`kind: media` in the JSON). Its sub-page shows only **Name**, **Folder**, **Attachments folder** and **Properties**. Its notes describe attachments and never get pages of their own. See [[Describe images with media notes]].

## Features

The **Features** page lists what the CMS does, one sub-page per feature. The features under **Always on** can't be turned off. The ones under **Optional** are off by default. The buttons and complementary plugins on these pages are described in [[Commands]].

| Field | JSON | Default | Meaning |
|---|---|---|---|
| **Use multipage content** | `features.multipage` | off | On the sub-page **Multipage content**. Turns on multipage posts and the properties `next`, `prev` and `same`. You can switch it on only while the plugin Folder notes is installed and enabled. Otherwise an alert says what to do, and the switch stays off. |
| **Store attachments in folder** | `content.postAttachments.on` | off | Shown while Multipage content is on. Each multipage post keeps its images and other files in its own folder, inside the post's folder. Turning it on runs **Autosetup**, which creates the folders for the posts you have. **New multipage post in…** gives each new post its folder. |
| **Attachments folder** | `content.postAttachments.folder` | `_attachments` | Shown while **Store attachments in folder** is on. The folder's path, relative to each post's folder: `content/posts/Sourdough basics/_attachments`. |

With **Multipage content** off:

- Every note in a content base is a single post at `/<language>/<address prefix>/<slug>`, even in a subfolder. No note is reported as `missing-start-page`.
- `next`, `prev` and `same` are ignored on every page, content note and entry, and each one is reported as `multipage-off` ([[Problem codes]]).
- The commands **New multipage post in…** and **New chapter after this one** are not available, and **New page below this one** is not offered on content notes.
- Posts have no attachments folders of their own; their new attachments go to the base's.
- A new dashboard lists every note of a content base in its view, not just the start pages.

`up` works either way: pages and the entries of a nested collection still nest.

If Multipage content is on while Folder notes is not enabled, for example after you disabled the plugin, the page shows a warning, and the plugin writes a warning to the log each time it starts. In `data.json`, a feature that the plugin doesn't know is dropped, and a value that is not `true` or `false` counts as off.

## Logging

**Logging** is the last page of the settings tab. Its status line shows `Debug mode on` or `Debug mode off`. The page decides which log records of the plugin go where and how long they are kept. How to use it when something goes wrong: [[Turn on debug logging and send a report]].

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
| The menus `header` and `footer` | **Pages → Menus** |
| The content base `posts` | **Content bases** |
| The link properties `authors` and `category` of every content base; their collection and **Type** are fixed too | **Properties** of each base |
| The collections `authors`, `categories` and `media` | **Collections** |
| The property `links` of every collection; its type is fixed too | **Properties** of each collection |

The sub-page of a default ends with a line **Default** (for the main language, **Main language**) instead of a delete button. Every other entry's sub-page ends with **Delete**, which asks for confirmation first.

On first run the plugin runs **Autosetup** once; [[Commands]] lists what it creates. You can edit, move or delete all of it.

## Names

Names of content bases, collections, properties, menu keys and language codes may contain letters, digits, hyphens and underscores, and must be unique in their list. A registered property cannot use the name of a built-in property, such as `title` or `tags`.

## What changes do

| Change | What happens |
|---|---|
| Change a **Folder** or **Attachments folder** of the pages, a content base or a collection | Once you stop typing, the plugin moves the folder to the new path. The notes go along, and Obsidian updates the links to them. |
| Change a folder to a path that already exists | The folder and the setting stay as they were, and an alert says so. |
| Clear an **Attachments folder** | Nothing moves; the folder becomes an ordinary folder of its area, and new attachments go where Obsidian's own setting puts them. |
| Set an **Attachments folder** that was empty | Nothing moves. The folder is created with the first new attachment, or by **Autosetup**. |
| Change the **Attachments folder** of multipage posts | Nothing moves. New attachments of a post go to the new folder. |
| Add a content base or collection | Its folder is created. |
| Add a menu | Nothing is created. The menu is empty until you add items. |
| Add a language | Its home page `pages/home.<code>.md` is created as a draft, unless its **Home page** already leads to a note. |
| Rename a collection | Link properties that point to it are updated to the new name. |
| Rename or move a note, file or folder in Obsidian | Vault paths in the settings follow: home pages, favicon, logo, cover, menu targets and sub-items. Links written as `[[…]]` are not changed. |
| Change a menu's **Key** | Websites must ask for the menu by its new key. Addresses don't change. |
| Change an **Address prefix** | Addresses change. A published note's old address redirects to the new one. |
| Change **Language prefix** | Every address of the main language gains or loses its prefix, such as `/en/about` and `/about`. Old addresses of published notes redirect to the new ones. |
| Move another language to the top of **Languages** (by dragging, or with **Make main language**) | That language is now the main one. Notes without `lang` are in it, so their addresses move to that language; with the default **Language prefix**, `/en/about` becomes `/de/about`. With **All but the main language**, their addresses stay as they are, without a prefix; instead, notes with `lang: en` gain `/en` and notes with `lang: de` lose `/de`. Old addresses of published notes redirect to the new ones. Give the notes of the former main language a `lang` first; see [[Translate your site]]. |
| Delete a content base or collection | It is unregistered. Its folder and notes stay in the vault but are no longer published. Link properties that point to a deleted collection stop working. |
| Delete a language | The language gets no row in `cms_site` and no menus. Notes that still have that `lang` keep their addresses with its prefix. |
| Delete a link property or collection property | Notes keep the property, but it is no longer published. |
| Delete a menu | Websites that ask for it get no menu. Notes don't change. |
| Delete a menu item | It and its sub-items leave the menu. The notes it led to don't change. |

After you edit `data.json` by hand, run **Autosetup** ([[Commands]]).
