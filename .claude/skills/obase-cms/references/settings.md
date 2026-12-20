# Settings, commands and database setup

Source: `src/core/settings/` (`CmsSettings`, `DEFAULT_SETTINGS`, `normalizeSettings`), `src/ui/settings/` (`tab.ts` and a file per page)
(the tab), `src/features/structure/manage.ts`, `src/features/*/commands.ts`, `src/main.ts`; in SQL `cms.default_config`,
`cms.normalize_config`. Example: `vault/.obsidian/plugins/supabase-cms/data.json`.

## Contents

1. Where the settings live
2. Every setting and its default
3. The settings tab, as the reader sees it
4. Registering content bases, collections and properties
5. Commands
6. Database setup

## 1. Where the settings live

The plugin saves its settings in `<vault>/.obsidian/plugins/supabase-cms/data.json` (version 3).
SupaBase Jump syncs that file into `public.vault_files` when its option **Sync settings, themes and
plugins** is on; `cms.process_file` reads it into `cms.sites.config`, and a change to it reprocesses the
whole site. Without the synced file, or with invalid JSON in it, no note is processed and the site gets
the issue `no-settings`. The settings tab's first line (**Sync plugin**) shows whether SupaBase Jump is
enabled, has a vault ID, and syncs settings.

Settings edited by hand or saved by an older version are normalised on load (missing fields get their
defaults, wrong types are replaced, names are trimmed, folders cleaned of extra slashes; a version-2
site title and description move into the main language's entry, an older `site.mainLanguage` moves
that language to the front of the list and is dropped, version-2 menus of the same key are merged). The database normalises the same way (`cms.normalize_config`).

**Defaults.** A fresh install has exactly these, and they can't be deleted or renamed: the main
language (`en`), the menus `main` and `footer`, the content base `posts`, the collections `authors`,
`categories`, `media`, the link properties `authors` and `category` of every content base, and the
property `links` of every collection. Normalising puts a missing default back at the front of its list
and keeps the user's order otherwise. On first run the plugin also creates the folders (with one per
menu: `pages/main/`, `pages/footer/`), the home page `pages/home.md` (`title: Home`, a draft) while the
main language's Home page setting is still `[[home]]` and that link leads nowhere, and in a newly made
`pages/footer/` the draft pages `Contact`, `Imprint` and `Privacy policy`.

## 2. Every setting and its default

| Setting | Default | Meaning |
|---|---|---|
| `site.url` | empty | The website's address, e.g. `https://example.com`. |
| `site.languages[]` | `en` (`English`) only | Every language of the website, in order. **The first is the main language**: notes without `lang` are in it. Each has `code` (as in `lang`, e.g. `de`), `name` (the language's own name for a language switcher, e.g. `Deutsch`; a new language gets it from the runtime's `Intl.DisplayNames`; empty for an unknown code and for languages from older settings, and the list then shows the code), `title` and `description` of the website in that language, and `home`. An empty title or description falls back to the main language's. |
| `site.languages[].home` | `[[home]]` (main language), `[[home.<code>]]` (others) | The language's home page: a link to a page in that language. It gets the language's own address (`/en`, or `/` for an unprefixed main language). Empty, or not a page in that language (`bad-home`): the language uses the main language's home page (its address redirects there, 302). The main language must have one (`missing-home`). A language added in the settings gets `pages/home.<code>.md` (`lang: <code>`, `translationOf: "[[home]]"`, a draft) while its link leads nowhere. |
| `site.languagePrefix` | `all` | Which addresses start with their language: `all` = every one (`/en/about`, home `/en`), `others` = all but the main language's (`/about`, home `/`). Changing it moves addresses; the old ones redirect. |
| `site.links[]` | none | Profiles and other sites, URLs. |
| `site.icon` | empty | An emoji, a Lucide icon name, or an image (link/path/URL). |
| `site.cover`, `site.coverAlt` | empty | Social image of the site (a link to an attachment, e.g. `[[cover.png]]`) and its alt text. |
| `pages.folder` | `pages` | Notes in it are pages. Must not be empty. |
| `pages.attachments` | `_attachments` | Inside the pages folder; files there are not pages. Empty: no attachments folder. |
| `pages.properties[]` | none | Link properties of pages: `name`, `collection`, `multiple`. |
| `menus[]` | `main`, `footer` | Each: `key` (websites ask for it; also the name of the menu's folder `pages/<key>/`, whose pages it shows), `items[]` (extra items). |
| `menus[].items[]` | none | `target` (a note as wikilink, name or path; a content base's name; a public collection's name; or a URL), `label` (empty = the note's title, a listing's title in the menu's language from `names` (else the main language's, else its name), or the URL), `order` (place among the top-level pages, compared with their `order`), `lang` (empty = every language). An item without target is left out. |
| `content.folder` | `content` | Holds one folder per content base. |
| `content.attachments` | `_attachments` | Inside the content folder. |
| `content.bases[]` | `posts` | Each: `name`, `names` (the listing's `title` and `description` per language code; none by default), `folder` (inside the content folder; default = name), `route` (address prefix; default = name in lower case), `properties[]` (link properties). |
| base properties | `authors` → collection `authors`, several; `category` → `categories`, one | Every content base has them; their collection and multiplicity are fixed. |
| `collections.folder` | `collections` | Holds one folder per collection. |
| `collections.attachments` | `_attachments` | Inside the collections folder. |
| `collections.items[]` | `authors`, `categories`, `media` | Each: `name`, `names` (as for content bases), `folder` (default = name), `kind` (`media` for the collection named `media`, else `entries`), `public` (entries get their own pages), `route`, `nested` (entries can sit below each other with `up`), `properties[]` (typed: `name`, `type`). |
| collection properties | `links` (List) | Every collection has it; its type is fixed. |
| `authors` | public, route `authors` | |
| `categories` | public, route `categories`, nested | |
| `media` | kind `media`, never public | The built-in collection of media notes. |
| `features` | `{"multipage": false}` | The optional features that are on. Today one: `multipage` (Multipage content; needs the Folder notes plugin enabled to turn on). Unknown ids are dropped; a value that is no boolean is off. |
| `logging.debug` | off | Debug mode. Off: warnings and errors go to the log file and the Log tab, nothing to the developer console. On: the levels below apply. |
| `logging.levels` | file `debug`, view `debug`, console `debug` | The lowest level each target gets in debug mode: `trace`, `debug`, `info`, `warning`, `error`, `fatal`, or `off`. Targets: the log file, `view` = the **Log tab** in the right sidebar, the developer console. An older `notice` key is dropped. |
| `logging.areas` | none | Per area (`settings`, `notes`, `structure`, `check`, `dashboard`, `setup`, `vault`, `jump`, `log`) its own lowest level for every target that is on, in debug mode. |
| `logging.fileDays` | 7 | Days a log file is kept on the device (at least 1). |
| `logging.tableDays` | 90 | Days the database keeps log rows in `cms_logs` (0 keeps them). |

Typed property types (Obsidian's own): `text`, `multitext` (list), `number`, `checkbox`, `date`
(`YYYY-MM-DD`), `datetime` (`YYYY-MM-DD` with optional `THH:MM[:SS]`). A value of the wrong type is
left out and reported as `bad-value`.

Names of bases, collections and properties: letters, digits, `-` and `_`, not already taken; a
registered property may not reuse a built-in property name (`nameProblem`).

### The menus a website gets

Every menu has a folder in the pages folder, named like its key: `pages/main/`, `pages/footer/`. A
menu lists the published pages of each language in its folder as a tree (up to three levels): the
top-level pages by `order`, then title, each with its sub-pages below it in the same order. The folder
never appears in addresses (`pages/main/About.md` → `/en/about`). A page's parent is its `up`, else the
folder note of the nearest folder above it (`pages/main/Guide/Install.md` sits below
`pages/main/Guide/Guide.md`); the menu's own folder note (`pages/main/main.md`) is a page of the menu,
not a parent. Pages directly in `pages/` (the home pages) are in no menu. A page with `menu: false` is
left out with its sub-pages. The extra items are merged among the top-level pages by `order` (after
pages of the same order); an item for a content base or public collection links to its listing
(`/en/posts`, `/de/posts`; with `languagePrefix: others`, `/posts` in the main language); a note item
leads to the note's translation in the menu's language where there is one, else to the note, and is
left out while the reader may read neither. Menus are made for every language of `site.languages`
(`cms_menus`, see `website.md`).

### Listing names

A content base's or public collection's listing (`/en/posts`) gets a title and description from
`names` in the settings: the language's, else the main language's; the title else the base's or
collection's name, the description else none (`cms_paths`, `cms_resolve`).

## 3. The settings tab, as the reader sees it

Settings → **SupaBase CMS**. Lists are edited on their own sub-pages; the settings search finds every
control. Changes are saved at once. Every entry that is not a default has a **Delete** button on its
sub-page (with a confirmation); a default shows **Default** instead and its name can't be changed.

- **Sync plugin**: SupaBase Jump's state (see section 1).
- **Website** (sub-page): Address, **Home page** (the main language's; empty: "Choose the home page."),
  Icon, Cover, Cover alternative text, Links (one URL per line),
  **Language prefix** (dropdown: "Every language (/en/…)" or "All but the main language"); list
  **Languages** (**Add language**, drag to reorder; each shows its Name and its code, the first with
  "main language"; each sub-page: Name, Code, Title, Description, **Home page**, list **Names** (one
  sub-page per content base and collection, not media: Title, Description of its listing in this
  language), then for the main language a **Main language** line (its Code can't be changed, it can't
  be deleted), for every other one **Make main language** (moves it to the top) and **Delete**).
- **Pages** (sub-page): Folder, Attachments folder, **Create missing folders**; list **Properties** (**Add property**; each: Name,
  Collection, Several entries); list **Menus** (**Add menu**; each menu: Key,
  list **Extra items** with **Add item**; each item: Target (suggests content bases, public collections
  and notes as you type), Label, Order, Language (*Every language* or one)). Menus and items can be
  reordered.
- **Content bases** (sub-page): Folder, Attachments folder, **Create missing folders**; list **Content bases** (**Add content
  base**; each: Name, Folder, Address prefix, Title and Description of its listing in the main
  language, list **Properties** as for pages).
- **Collections** (sub-page): Folder, Attachments folder, **Create missing folders**; list **Collections** (**Add collection**;
  each: Name, Folder, **Entries get their own pages**, Address prefix (only when public), **Entries can
  nest**, Title and Description of its listing in the main language, list **Properties**: Name, Type *Text, List, Number, Checkbox, Date, Date and time*). The media
  collection shows Name, Folder and Properties.
- **Features** (sub-page; shows "7 of 8 on"): what the CMS does, one sub-page per feature, in two
  groups. **Always on** (mandatory, a lean solution of their own, never need a plugin): Publishing,
  Properties (**Set property types**), Templates, Media, Dashboard (**Create dashboard**), Checks,
  Commands (lists the plugin's commands). **Optional** (off by default): Multipage content. A feature's
  entry shows "Always on", "On" or "Off". A mandatory feature's sub-page starts with a row **Always on** repeating its
  description; Commands adds a row **In the command palette** listing the commands' names. An optional
  feature's sub-page starts with the toggle **Use multipage content**; turning it on while its required plugin (Folder notes) is not installed or not
  enabled shows an alert ("Multipage content needs the plugin Folder notes. Install and turn it on in
  Community plugins, then try again." or "… Turn it on in Community plugins, then try again.") and it
  stays off. With Multipage content on, a row **Folder notes settings** reads "Folder notes is not running." while that plugin is off, and warns unless Folder notes'
  **Folder note name template** is `{{folder_name}}` and its **Storage location** is **Inside the
  folder**. Each sub-page ends with **Complementary plugins**: one row per plugin with an icon (a badge
  with a plus: not installed; a plain badge: installed, not enabled; a badge with a check: enabled),
  what it adds, and a button **Install**, **Enable** or **Open** that opens the plugin's page in
  Obsidian. "Required." marks a plugin the feature needs. A feature's entry shows the common icon of
  its non-required plugins, or a badge with a minus when their states differ. The plugins: Properties:
  Front Matter Title (title instead of file name), Pretty Properties (cover, banner, icon in the note);
  Dashboard: Bases CMS (cards with bulk publish); Multipage content: Folder notes, required (opens a
  multipage post's start page when you click its folder). An optional feature that is on while its
  required plugin is not enabled shows a warning on the page and logs a warning at start.
- **Logging** (sub-page; shows "Debug mode on" or "Debug mode off"): **Debug mode** (toggle); when on,
  **Log file**, **Log tab**, **Developer console** (each a level or *Off*) and a heading **Areas** with
  a dropdown per area (*Default* or a level: Settings, New notes, Folders, bases and collections,
  Checks, Dashboard, Database setup, Vault access, SupaBase Jump, Logging itself); always **Keep log
  files** (days), **Keep database log rows** (days), **Open log** and **Copy debug report** (its
  description names the log folder). If another plugin set up the logging library first, a line
  **Logging is shared** says these settings take effect after Obsidian restarts.
- Group **Database**: **Copy setup SQL** (step 1), **Copy registration SQL** (step 2; needs SupaBase
  Jump's vault ID), **Copy removal SQL**.

Behaviour worth knowing:

- Changing a folder setting **moves the folder** once typing stops, so notes go along and Obsidian
  updates links. If the new path exists, the folder and the setting stay as they were and a notice says
  so. Clearing an Attachments folder moves nothing: the folder stays, it is just no longer special.
- Renaming a collection updates the link properties that point to it. Changing a language's code
  moves its listing names along. Changing a menu's key moves its folder.
- Deleting a content base or collection only unregisters it: its folder and notes stay in the vault but
  are no longer published; properties linking to a deleted collection stop working. Deleting a language
  removes only its `cms_site` row and its menus: its notes keep their `lang` and their `/xx/…` addresses.
- Adding a base, collection or menu creates its folder; adding a language creates its home page (see
  `site.languages[].home`). A new base gets route = name in lower case and the
  default properties; a new collection starts not public, not nested, with the property `links`.

## 4. Registering content bases, collections and properties

To add a kind of content (e.g. recipes): **Add content base** `recipes` → folder `content/recipes`,
addresses `/en/recipes/<slug>`. Notes there are content notes like posts.

To link content to a new kind of thing (e.g. an audience):

1. **Add collection** `audience` (folder `collections/audience`). Leave **Entries get their own pages**
   off if the entries need no page of their own.
2. Create its entries as notes: `collections/audience/beginner.md`, `intermediate.md`, `expert.md`
   (each with a `title`, optionally `description`).
3. Under **Content bases → posts → Properties**, **Add property** `audience`, Collection `audience`,
   **Several entries** off (one value) or on (a list).
4. In a post: `audience: "[[beginner]]"`. The website reads it in `cms_entries.relations`.

To give the entries of a collection their own fields, add typed properties to the collection (e.g.
`website` of type Text on `authors`); they appear in the entries' `data`.

After changing properties, run **Set property types** so Obsidian shows the right editor (checkbox,
date, list) for every CMS property.

## 5. Commands

Command palette names (prefix **SupaBase CMS:**):

| Command | Does | Available |
|---|---|---|
| **New note in…** | Asks where (Content: <base>, Pages (in no menu), Menu: <key> (`pages/<key>`), Collection: <name>), then the title; creates the note with the starting properties of that place (below) and opens it. | always |
| **New multipage post in…** | Asks for the content base and the title; creates the folder `<base>/<title>/` with the start page `<title>.md` inside it (`title` as typed) and opens it. | Multipage content on |
| **New page below this one** | Page: a child page with `up` linking to the open page, in a folder named after it, next to it; below a page that is a folder note, a page in that folder without `up`. Content: a new page of the post in the open note's folder. Entry of a nested collection: as for a page. | open note is a page, the start page or a section note (folder note) of a multipage post (Multipage content on), or an entry of a nested collection |
| **New chapter after this one** | A sibling after the open note in the same folder: `prev` = open note (pages also keep the same `up`); the open note's `next` and the following chapter's `prev` are updated. | open note is a page or content note, and Multipage content is on |
| **Describe this attachment (media note)** | Creates a media note for the open attachment in the media collection with `file`, `width`, `height` filled in. Also in an attachment's file menu as **Describe in a media note**. | open file is an attachment |
| **Check this note** | Lists the open note's problems. | open file is a note |
| **Check all content** | Lists the problems of every note in the pages, content and collections folders. | always |
| **Create content base**, **Create collection** | As **Add …** in the settings. | always |
| **Create missing folders** | Creates every folder the settings name (also each menu's `pages/<key>/`), each language's default home page (`pages/home.md`, `pages/home.<code>.md`, drafts) while its Home page setting is the default link and leads nowhere, and in a `pages/footer/` it made just now the drafts `Contact`, `Imprint`, `Privacy policy`. Also runs on the first start. | always |
| **Create dashboard** | `CMS.base` at the vault root (Obsidian Bases): a view per content base, pages, drafts, scheduled notes, each collection. Cards if Bases CMS is enabled. | always |
| **Set property types** | Sets Obsidian's property types for the built-in and registered properties. | always |
| **Copy database setup SQL**, **Copy database removal SQL** | Copies the SQL to the clipboard. | always |
| **Open log** | Opens the Log tab in the right sidebar (see below). | always |
| **Copy debug report** | Copies the plugin and Obsidian versions, SupaBase Jump's state (version, enabled, vault ID set or not, settings sync), the shape of the settings (languages, prefix, folders, names of bases, collections and menus, logging) and the last log records since the plugin started (up to 500, from memory: Trace and up in debug mode, Info and up otherwise, whatever the target levels; secrets removed) to the clipboard, to paste into a bug report. Copy it before restarting Obsidian. | always |

**Log files.** The plugin writes log records as JSON lines to
`<config folder>/plugins/supabase-cms/logs/<YYYY-MM-DD>-<device>.jsonl` (usually `.obsidian`; one file per device and UTC day, a new
part `-2`, `-3`… past 1 MB), every 10 seconds. SupaBase Jump syncs them with the plugin folder when
**Sync settings, themes and plugins** is on; the database reads each record once into `cms_logs`.
The plugin deletes log files of every device after **Keep log files** days, at start and every 6
hours; the rows stay. The database skips records older than **Keep database log rows** and deletes
older rows whenever it reads a log file.

**Alerts and the Log tab.** Alerts are Obsidian notices (popups): when an action fails, an alert says
what to do (the error also goes to the log with its cause), and successful actions confirm with one
("Debug report copied. …"). Every other log record goes to the **Log tab** in the right sidebar
instead of popping up: **Open log** (command, or the button on the Logging page) opens it. It lists the
records of this session that reach the **Log tab** level (up to 500; with debug mode off: warnings
and up) newest first, as they come, with a level filter ("Trace and up" …),
an area filter, Copy (the shown records as JSON lines) and Clear (the tab and the counter, not the log file); a
record's path opens the note; **Details** shows its properties. On desktop a status bar counter
("CMS: 2 ⚠") counts warnings and errors that arrived while the tab was not shown (alerts not
counted); clicking it opens the tab. Mobile has no status bar: open the tab with the command.

Starting properties of a new note (`src/core/templates.ts`): page `title, description, draft: true, up,
cover, coverAlt`; content note `title, description, date (now), draft: true, tags, cover, coverAlt`;
entry `title, description`; media note `file, alt, caption, credit, width, height`. The registered link
properties (empty) and typed properties of the area follow.

## 6. Database setup

Once per Supabase project, after SupaBase Jump's own setup:

1. In SupaBase Jump, switch on **Sync settings, themes and plugins** first: the database reads these
   settings from the synced `data.json`; without it every note stays unprocessed (`no-settings`).
2. **Copy setup SQL** and run it in Supabase's SQL editor (`supabase/cms.sql`). Safe to run again after
   an update: everything derived is rebuilt; registered sites and old addresses are kept.
3. Sync the vault once, then **Copy registration SQL** and run it: `select
   cms.register_site('<vault id>');` makes the vault a site. The site's public key is the slugified vault
   ID (a second argument sets another key).

New images dropped into a note go where Obsidian's own attachment setting says (by default the vault
root), not into an `_attachments` folder: move them there, or drop them onto the folder first.

**Copy removal SQL** (`supabase/cms.down.sql`) removes the content model; the synced notes stay.
