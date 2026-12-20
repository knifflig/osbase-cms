---
title: Building block view
description: "The parts of SupaBase CMS: the plugin's layers and folders, the content model, the settings, the properties and the database objects."
draft: false
order: 5
---
This page breaks SupaBase CMS into its parts, from the two top-level blocks down to folders, files, tables and views. Use it to find where a piece of behaviour lives.

## Level 1: two blocks

```text
┌────────────────────────────┐   data.json, notes, log files   ┌──────────────────────────────┐
│ Plugin (src/, main.js)     │ ─────── via SupaBase Jump ─────▶ │ Setup SQL (supabase/cms.sql) │
│ settings, commands, checks │                                  │ schema cms, triggers, views  │
└────────────────────────────┘                                  └──────────────────────────────┘
        same rules, same settings: src/core  ◀── kept equal by tests ──▶  cms.* functions
```

The plugin and the database never talk to each other directly. The plugin writes files, SupaBase Jump syncs them, and the database reads them. Both apply the same content model to the same settings.

## The plugin (`src/`)

```text
src/
  main.ts        lifecycle: settings, logging, registering the features
  core/          pure TypeScript, no `obsidian` import: the TS side of cms.sql
    errors.ts      the error types (CmsError and one subclass per source)
    features.ts    the features (mandatory, optional) and their complementary plugins, required or not
    settings/      types, DEFAULT_SETTINGS, normalizeSettings (with the logging block), names,
                   renameSettingPaths (paths.ts)
    location/      locate (which area, base or collection a path is in), folders, note targets, paths
    rules/         slug and conflict copies, links, typed values, names
    schema/        built-in properties and media types; validateNote (the problems of one note)
    templates.ts   starting properties of new notes, chapters, file names
    menus.ts       Autodiscover: compare a menu item's sub-items with what its folder offers, merge them
    dashboard/     the CMS.base file, its status formula and repairDashboard
    sql/           the bundled cms.sql / cms.down.sql, the registration line
  adapters/      the only code that touches the vault and unofficial APIs, each guarded
    vault.ts       folders, files, frontmatter, moves, links: Obsidian's exceptions become CmsErrors
    attachments.ts routes new attachments of a CMS note to its area's attachments folder
    jump.ts        SupaBase Jump's settings (vault id, URL, "Sync settings", account, device, last sync)
    internals.ts   Obsidian's plugin list (state, commands, the plugin page, reload), property type manager,
                   Folder notes' settings, configurePlugin (changes another plugin's settings)
    clipboard.ts, image.ts, logfiles.ts (the log folder through the DataAdapter, the device id)
  log/           LogTape: logger(area), the runtime, levels per target and area, records (redacted),
                 sinks: file (buffered, rotated, pruned), view (`LogBook`, the Log tab's list of records), memory (debug report)
  features/      use cases with their commands
    notes/         New note in…, New multipage post in…, New page below this one, New chapter after this one,
                   Describe this attachment (media note)
    structure/     content bases, collections, Autosetup, home pages, Autodiscover (menus.ts)
    check/         Check this note / all content (validateNote plus link checks with metadataCache)
    dashboard/     Create dashboard, Repair dashboard
    setup/         Copy database setup SQL / removal SQL, Set property types, Copy debug report,
                   the Autosetup scripts of the complementary plugins (plugins.ts)
    log/           Open log, the Log tab's view and the status bar counter
  ui/
    action.ts      runAction: the one error boundary
    modals/        title, name, target, confirm, discover (the Autodiscover question); confirm and
                   discover use Obsidian's ConfirmationModal
    views/         the Log tab (an ItemView in the right sidebar)
    settings/      the declarative settings tab, a file per page (vault: the Sync plugin page with the
                   Database steps; site, pages with the menus, content, collections, features,
                   logging), the key paths and the vault-path suggestions (suggest.ts); the tab
                   redraws when a complementary plugin's state changes (polled, Obsidian has no event)
```

The commands are listed for users in [[Commands]].

### Dependency rule

Dependencies point inwards:

- `features` and `ui` use `adapters`, `log`, `core` and each other: commands run through `ui/action.ts` and open `ui/modals`, and the settings pages call feature use cases;
- `adapters` use `core` and `log`;
- `core` uses nothing else, except `core/sql`, which bundles `supabase/cms.sql` and `cms.down.sql` as text.

ESLint (`eslint.config.mts`) forbids `obsidian` and the outer folders in `src/core`, `console` everywhere (logs go through LogTape) and floating promises. It also allows Obsidian's internals (`plugins`, `internalPlugins`, `metadataTypeManager`) only in `src/adapters`.

Why there are no port interfaces: see [[Architecture decisions]] (Plugin code).

### Features

`src/core/features.ts` lists what the CMS does. The settings tab shows each feature on its Features page.

| Feature | Id | Kind | Complementary plugins |
|---|---|---|---|
| Publishing | `publishing` | mandatory | none |
| Properties | `properties` | mandatory | Front Matter Title, Pretty Properties (optional) |
| Templates | `templates` | mandatory | none |
| Media | `media` | mandatory | none |
| Dashboard | `dashboard` | mandatory | Bases CMS (optional) |
| Checks | `checks` | mandatory | none |
| Commands | `commands` | mandatory | none |
| Multipage content | `multipage` | optional, off by default | Folder notes (required) |

A mandatory feature is always on and works with the plugin's own code alone. It never requires a plugin: the type `MandatoryFeature` allows only `required: false` complements, and a test checks the list. An optional feature is off until the user turns it on, and cannot be turned on while a required plugin is missing (`FeaturePluginError`).

### Autosetup scripts for complementary plugins

`src/features/setup/plugins.ts` holds `PLUGIN_SETUPS`: one script per complementary plugin, keyed by its id in `src/core/features.ts`. The Features page shows an **Autosetup** button on each plugin's row, greyed out while the plugin has no script or is not enabled. A script changes only the settings it names and returns the sentence for the notice. Users cannot add scripts; a new one is added in the source.

| Plugin | What the script does |
|---|---|
| Front Matter Title | Merges `FRONT_MATTER_TITLE_SETUP`: the template `title`, and the features explorer, tab, header, graph, bookmarks, search, suggest, inline title, canvas, backlink and window frame turned on. Its `alias` and `noteLink` features stay off, because they write into notes. |
| Folder notes | Merges `FOLDER_NOTES_SETUP`: `{{folder_name}}` as the name of folder notes and of new ones, stored inside the folder. Does nothing if `folderNotesMismatch` finds no difference. |
| Bases CMS | Runs `repairDashboardFile`, the same as **Repair dashboard**. |

The first two go through `configurePlugin` in `src/adapters/internals.ts`. It reads the plugin's settings with the plugin's own `loadData()`, merges the patch with `deepMerge` (objects key by key; any other value in the patch replaces), saves it with `saveData()`, then disables and enables the plugin so it reads them again. A missing method or a failure becomes `PluginSetupError` (`plugin-setup`).

## The content model

What is content comes from the plugin settings (`src/core/settings/`). The built-in properties are in `src/core/schema/properties.ts`. The same defaults and rules exist in `supabase/cms.sql` (`cms.normalize_config`, `cms.locate`, `cms.value_fits`). `supabase/fixtures/settings.json` holds the default settings as JSON, used by the tests on both sides. User-facing details are in [[Folders and settings]].

### Areas

Three folders at the vault root.

| Area | Folder (default) | Holds | Note kind | Address |
|---|---|---|---|---|
| Pages | `pages/` | Standalone pages: home, about, a guide, the footer pages. Sections are folders with a folder note (`pages/Tutorials/Tutorials.md`). Where a page sits says nothing about menus: a menu lists its items in the settings. | `page` | `/<slug>` after the language prefix, nested below another page by `up` or, without `up`, by a folder note: `/en/guide/install`. A language's home page (`site.languages[].home`) has the language's own address: `/en`. |
| Content | `content/<base>/` | One folder per registered content base. Default: `posts`. | `content` | `/<route>/<slug>`. A multipage post nests by folder: `/en/posts/book/part-1/chapter-1`. |
| Collections | `collections/<collection>/` | One folder per registered collection. Defaults: `authors`, `categories`, `media`. | `entry`, or `media` in a media collection | Public collections: `/<route>/<slug>`, nested by `up` in a nested collection. Others and media notes: none. |

Default collections:

- `authors`: public, route `authors`;
- `categories`: public, nested, route `categories`;
- `media`: the built-in media notes, which hold the alternative text, caption, credit and size of one attachment.

Every collection has the typed property `links: multitext`.

### Attachments folders

The pages, each content base and each collection have their own attachments folder, a folder inside their own (setting `attachments`, default `_attachments`): `pages/_attachments`, `content/posts/_attachments`, `collections/authors/_attachments`. With Multipage content on and its option **Store attachments in folder** (`content.postAttachments`), each multipage post has one too, inside the post's folder (default `_attachments`). `src/core/location/folders.ts` names them: `attachmentsFolder`, `postAttachmentsFolder`, `allAttachmentsFolders`, `attachmentFolderFor`, which picks the post's folder first, then the base's, collection's or the pages', and `inAttachmentsFolder`, whether a path lies in any attachments folder, a multipage post's own included (Check all content uses it). An empty setting means the area has none.

Notes inside an attachments folder are not processed. `src/adapters/attachments.ts` sends a CMS note's new attachments to its folder ([[Runtime view]]); notes outside the CMS keep Obsidian's own setting.

### Autosetup

On first run, with the command **Autosetup** and with the Autosetup buttons on the Pages, Content bases and Collections pages, `autosetup` in `src/features/structure/manage.ts` creates what is missing:

- every folder the settings name (`configuredFolders`): the three areas, each base and collection, and their attachments folders, plus the attachments folder of each existing multipage post while **Store attachments in folder** is on;
- each language's home page, while its setting is still the default (`pages/home.md`, or version 3's `[[home]]`) and no note exists at that path: `pages/home.md` for the main language, `pages/home.<code>.md` (with `lang: <code>` and `translationOf: "[[home]]"`) for the others, as drafts;
- while the footer menu has no items: the draft pages `Contact`, `Imprint` and `Privacy policy` in the pages folder, each listed as an item of the footer menu.

It answers "Everything is set up." when nothing was missing. **New multipage post in…** also creates the new post's attachments folder while the option is on.

### Folder notes and multipage posts

A **folder note** is a note named exactly like the folder it is in (`pages/Guide/Guide.md`; `isFolderNote` and `cms.is_folder_note`). This is the layout of the optional Folder notes plugin.

In the pages folder, a page without `up` sits below the folder note of the nearest folder above it. A written `up` wins, and an `up` that leads nowhere leaves the page at the top level. `pages/pages.md` is never a parent.

With the feature **Multipage content** on (`features.multipage`, off by default), a folder in a content base with a folder note directly inside it (`content/posts/Book/Book.md`) is **one multipage post**:

- that note is its start page (`/en/posts/book`);
- a subfolder with its own folder note is a section (`/en/posts/book/part-1`);
- every other note of the folder is a page below the folder note of the nearest folder above it (`/en/posts/book/part-1/chapter-1`).

Content does not use `up` (the plugin hints `not-registered`). Notes in a post folder without a start page get no address (`missing-start-page`). With the feature off, every note in a content base is a single post at `/<route>/<slug>`, wherever its folder.

### Which notes are processed (`locate`)

A file is a note of the CMS when it:

1. is a `.md` file,
2. is not a SupaBase Jump conflict copy (`<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md`),
3. lies below the pages folder, a registered base folder (`<content folder>/<base folder>`) or a registered collection folder (`<collections folder>/<collection folder>`).

If several folders match, the longest wins. A note in the attachments folder of the matching area, base or collection, or of its multipage post, is not processed. For content, `locate` also returns `post`: the first folder below the base folder, or null for a note directly in it and whenever Multipage content is off.

Everything else is ignored: other folders, unregistered folders inside `content/` or `collections/`, `.obsidian`, `.trash` and other dot folders. The plugin reports such a note as `not-processed`.

`locate` lives in `src/core/location/locate.ts` and as `cms.locate`.

### Dashboard

`CMS.base` at the vault root is the dashboard, written by **Create dashboard** (`dashboardBase` in `src/core/dashboard/base.ts`) and never overwritten. It has a view per content base (one row per post: single posts and start pages), pages, drafts, scheduled notes and one view per collection.

The file works with and without Bases CMS. Every view holds the core table's columns (`order`) and Bases CMS's card options (`titleProperty`, `imageProperty` and the like), which core Bases ignores. Only the view's `type` differs: `cms` (cards) while Bases CMS is enabled, `table` otherwise. The views of pages and content show the formula `status`: **Draft** while `draft` is not false, **Scheduled** while the `date` is still to come, **Expired** once `expires` has passed, else **Published**. It reads the note's own properties as `cms.entry_is_published` does. What only the database knows, an address another note already has or a content note without a date, shows only in Check all content. The cards show this formula instead of Bases CMS's own draft badge, which knows only two states.

`repairDashboard` changes only what the CMS owns: it switches the `type` of `cms` and `table` views; adds the status formula, and table columns to views that have none; replaces the plugin's older three-value formula (`OLD_STATUS`) with the current one; and replaces an old draft badge with the formula. Views of other types and the user's own lines stay. **Repair dashboard**, the Autosetup button on Features → Dashboard and the Bases CMS Autosetup script all run it through `repairDashboardFile`, which creates `CMS.base` if it is missing. The plugin keeps the file's text (`dashboardText`), so the Dashboard page can warn while views need Bases CMS and it is off, or the other way round (`dashboardNeedsRepair`).

## The settings

The plugin's `data.json` (`version: 4`), edited in the settings tab. SupaBase Jump syncs it to `public.vault_files` as `.obsidian/plugins/supabase-cms/data.json` when its option "Sync settings, themes and plugins" is on. `cms.read_config` reads it from there, and `cms.normalize_config` fills in every missing field, as `normalizeSettings` does. Without the file, or with invalid JSON, no note is processed and `cms_issues` shows `no-settings`. A change of the settings reprocesses the whole site.

Every field, its key in `data.json` and its default: [[Folders and settings]]. The settings types are in `src/core/settings/types.ts`.

Normalising, the same on both sides:

- version 2's `site.title` and `site.description` become the main language's entry;
- menus with the same key are merged;
- version 3's menu `main` becomes `header` (unless a menu `header` exists), and its items, which had an order number, are sorted by it (an item without one keeps its place) and stored in list order without it;
- version 3's `multiple: true | false` of a link property becomes `type: list | single`;
- version 3's `site.icon` becomes `site.favicon`, and `site.logo` is added (`name`, `alt`, `path`, `wordmark`);
- version 3's area-wide `content.attachments` and `collections.attachments` are dropped: each base and collection gets its own `attachments` (default `_attachments`), and `content.postAttachments` is added (off, folder `_attachments`);
- an older `site.mainLanguage` moves its entry to the front of `site.languages` and is dropped;
- an older `logging.levels.notice` key and unknown feature ids are dropped;
- `site.languagePrefix` is `all` unless it is `others`;
- a language's missing `home` gets the default of its place, a vault path in the pages folder (`pages/home.md` for the main language, `pages/home.<code>.md` for the others; `[[home]]` links are still read);
- `logging.fileDays` is at least 1 (default 7) and `logging.tableDays` at least 0 (default 90; 0 keeps the rows). The database reads only `tableDays`.

### Defaults

The defaults (`DEFAULT_SETTINGS` and `isDefault` in TypeScript, `cms.default_config` in SQL) cannot be deleted or renamed:

- the main language entry;
- the menus `header` and `footer`, always first and in that order;
- the content base `posts`;
- the collections `authors`, `categories` and `media`;
- the link properties `authors` (to `authors`, `type: list`) and `category` (to `categories`, `type: single`) of every content base;
- the typed property `links` (multitext) of every collection.

The default properties keep their collection and type. Normalising puts a missing default in front of its list and keeps the stored order otherwise.

Names of bases, collections and properties: letters, digits, `-` and `_`, unique. A registered property may not reuse a built-in name (`nameProblem`).

### Registered properties

**Link properties** (`{name, collection, type}`, on pages and content bases) link to entries of one collection: `single` takes the first value, `list` every value. A value that does not resolve to an entry of that collection is left out and reported as `unknown-entry`. In `cms_entries` they appear in `relations`.

**Typed properties** (`{name, type}`, on collections) have an Obsidian property type: `text`, `multitext`, `number`, `checkbox`, `date`, `datetime`. A value that does not fit the type (`valueFits` and `cms.value_fits`) is left out and reported as `bad-value`. Fitting values are stored in the entry's `data`.

No other property is processed. The plugin hints `not-registered` for one in a note. Properties written by Obsidian or the optional plugins (`cssclasses`, `cover_shape`, `cover_position`, `banner_position`, `publish`, `permalink`; `FOREIGN_PROPERTIES`) are not reported.

### Menus

A menu lists exactly what the settings give it; no folder and no property puts a note in a menu. `menus[]` holds `{key, items[]}`. An item is `{label, target, lang, items[]}`: its place in the list is its order, `lang` is empty for every language or a language code, and `items` are its sub-items `{label, target}`, one level deep. A target is a vault path (`pages/Tutorials/Tutorials.md`), a `[[link]]` or note name, the name of a content base or public collection (its listing), or a URL. Without a label, the website shows the note's title, or a listing's title in the menu's language (else its name).

`src/core/menus.ts` is the pure half of **Autodiscover**, the button on a menu item that fills its sub-items from the folder of the item's target:

- `targetKey` compares targets as notes: case, `[[ ]]`, an alias and `.md` do not count;
- `discoverItems` returns what is `added` (found, not listed), `missing` (listed, not found, and pointing into the folder; sub-items the user added that point elsewhere are never missing) and `changed` (found with another label);
- `needsChoice` is true when something would be removed or relabelled, so the user must choose first;
- `applyDiscovery` keeps the existing list in its order, drops the missing ones or takes the found labels only if chosen, and appends the new ones in the folder's order.

The other half, `src/features/structure/menus.ts`, reads the folder: `discoverFolder` takes the folder of the target note (it throws `MenuDiscoverError` for a target that is not a note in a folder), and `folderEntries` lists its notes and its subfolders' folder notes, without the target itself and attachments folders, by `order`, then title, as vault paths with empty labels. The question is the modal in `src/ui/modals/discover.ts`.

## Built-in properties

Every property is flat: text, number, checkbox, date or a simple list, because SupaBase Jump keeps nothing else intact. Kinds: `page` (pages), `content` (notes of a content base), `entry` (collection entries), `media` (media notes). The user-facing version is [[Properties]].

| Property | Type | Kinds | Meaning |
|---|---|---|---|
| `title` | text | all | Title (Front Matter Title reads it too). Defaults to the file name. |
| `slug` | text | page, content, entry | Last URL segment. Defaults to the slugified file name. The home page is set in the settings (Website → Home page). |
| `description` | text | page, content, entry | Summary for lists, search results and social cards (50–160 characters). |
| `excerpt` | text | page, content | Teaser for lists. Defaults to the first paragraph. |
| `lang` | text | page, content, entry | Language (for example en, de). Defaults to the main language. |
| `translationOf` | text → note | page, content, entry | The note this one translates. |
| `aliases` | aliases | page, content, entry | Former names or paths (Obsidian aliases); each becomes a redirect. |
| `draft` | checkbox | page, content, entry | Drafts are never public. A page or content note without it is a draft; a collection entry is live. |
| `date` | datetime | page, content, entry | Publish date. In the future, the note is scheduled. Content notes need it. |
| `updated` | datetime | page, content | Date of the last substantial change. |
| `expires` | datetime | page, content, entry | The note is hidden again after this date. |
| `access` | text | page, content, entry | Who reads the published note: `public` (default, everyone) or `members` (signed-in readers only). Any other value is reported (`bad-value`) and read as `members`. |
| `featured` | checkbox | page, content | Highlight in lists. |
| `cover` | text → media | page, content, entry | Card and social image (Pretty Properties cover). |
| `coverAlt` | text | page, content, entry | Alternative text of the cover. |
| `banner` | text → media | page, content, entry | Wide image at the top of the page (Pretty Properties banner). |
| `bannerAlt` | text | page, content, entry | Alternative text of the banner. |
| `icon` | text | page, content, entry | An emoji, a Lucide icon name or an image (Pretty Properties icon). |
| `metaTitle` | text | page, content, entry | Title for search engines if it should differ from the title (at most 60 characters). |
| `canonical` | text | page, content, entry | Canonical URL if the content first appeared elsewhere. |
| `noindex` | checkbox | page, content, entry | Ask search engines not to index the page. |
| `ogImage` | text → media | page, content, entry | Social image if it should differ from the cover. |
| `tags` | tags | page, content, entry | Tags; `cms_tags` counts pages and content notes. |
| `order` | number | page, content, entry | Position among siblings (lowest first). |
| `up` | text → note | page, entry | Parent: nests pages, and entries of nested collections. Content notes nest by folder. |
| `next` | text → note | page, content, entry | Next note, for example the next chapter. Multipage content only. |
| `prev` | text → note | page, content, entry | Previous note. Multipage content only. |
| `same` | multitext → note | page, content, entry | Related notes. Multipage content only. |
| `file` | text → media | media | The attachment this note describes. |
| `alt` | text | media | Alternative text, used wherever the file appears without its own. |
| `caption` | text | media | Caption. |
| `credit` | text | media | Author or source of the file. |
| `width` | number | media | Width in pixels (filled by the plugin). |
| `height` | number | media | Height in pixels (filled by the plugin). |

### Example note

`content/posts/Bread handbook/Starter/Make a starter.md`, with the default settings and Multipage content on. The folder `Bread handbook` has the start page `Bread handbook.md`, and the subfolder `Starter` has the section note `Starter/Starter.md`.

```markdown
---
title: Make a starter
description: Mix flour and water, wait five days, and you have a sourdough starter.
date: 2026-12-19T09:00
draft: false
tags: [sourdough]
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
order: 1
next: "[[Keep it alive]]"
cover: "[[starter-jar.png]]"
coverAlt: A glass jar of bubbling starter
---
Stir 50 g flour into 50 g water. Next: [[Keep it alive]].
```

`authors` and `category` are the link properties of `posts`. `[[Mia Baker]]` must be a note in `collections/authors/`, `[[Bread]]` one in `collections/categories/`. The folders make the note a page of the section `Starter` in the post `Bread handbook`: its address is `/en/posts/bread-handbook/starter/make-a-starter`, with `post` = `/en/posts/bread-handbook`.

## The database (`supabase/cms.sql`)

### Tables in the schema `cms`

| Table | Holds | On a rerun of the setup |
|---|---|---|
| `cms.meta` | `schema_version` (now `4`). | rebuilt |
| `cms.sites` | Which synced vaults are sites: `vault_id`, `user_id` (the vault owner), `key` (public name), `config` (the settings as read last). | kept |
| `cms.route_history` | Every address a published entry had, with its file path, for redirects. | kept |
| `cms.logs` | The plugin's log records, one row each, unique by site, device, session and seq. | kept |
| `cms.media_types` | MIME type and kind by file extension (the same table as `MEDIA_TYPES`). | rebuilt |
| `cms.files` | Every live file of a site's vault, outside dot folders: what links resolve against. | rebuilt |
| `cms.entries` | One row per note of the CMS: pages, content, collection entries and media notes. | rebuilt |
| `cms.refs` | The links of each entry. | rebuilt |
| `cms.site_info` | The site per language, with the favicon when it is an emoji or icon name, and the logo's name, alternative text and `logo_wordmark`. | rebuilt |
| `cms.listings` | The listings of content bases and public collections, with their names. | rebuilt |
| `cms.menus` | The menus of the settings by number and key. Their items are in `cms.config_links`. | rebuilt |
| `cms.config_links` | Links in the settings, resolved from the vault root: menu items (`position`) and sub-items (`sub`), the favicon file, the logo file, the cover and the home pages (`kind`: `menu`, `favicon`, `logo`, `cover`, `home`). | rebuilt |
| `cms.issues` | Every problem found while processing. | rebuilt |

### Settings functions

- `cms.read_config` reads the synced `data.json` into `cms.sites.config`.
- `cms.normalize_config` completes it (and `cms.normalize_logging` the logging block).
- `cms.default_config` gives the defaults.
- `cms.locate` places a path in an area, base or collection.

### Processing in two stages

Both stages run inside SupaBase Jump's write:

1. **Per file**: the row trigger `cms_vault_files_sync` calls `cms.process_file`, which updates `cms.files`, `cms.entries`, `cms.refs` and the note problems in `cms.issues` (or the settings, or `cms.logs`).
2. **Per site**: the statement trigger `cms_vault_files_rebuild` calls `cms.reprocess` for a site whose settings changed, else `cms.rebuild`, once per statement. `cms.rebuild` recomputes everything that depends on other notes.

Each step is in [[Runtime view]]. `cms.process_file` and `cms.rebuild` take the same per-site lock (`pg_advisory_xact_lock` on `cms.rebuild:<site>`), so two statements that sync at once cannot deadlock.

### Access functions

| Function | Answers |
|---|---|
| `cms.can_edit(site)` | Is the caller an editor? Today: the vault owner. |
| `cms.is_member(site)` | Is the caller a member? Today: every signed-in user who is not an anonymous sign-in, and the editors. |
| `cms.entry_is_published(e)` | Not a draft, `date` passed (content notes must have one), `expires` not passed, and an address for notes with their own page. Media notes are never published entries. |
| `cms.entry_is_public(e)`, `cms.entry_is_readable(e)` | Published and public, or published and members-only for a member. |
| `cms.is_readable_file`, `cms.media_note_is_readable` | Whether a file or media note belongs to readable content. |
| `cms.is_readable_object(name)` | `security definer`; used by the storage policy. Finds readable entries, or the settings, that refer to the object. |
| `cms.members_only_at(site, path)` | `security definer`; whether a published members-only entry has or had the address, so `cms_resolve` can answer `login-required`. |

Visibility is decided by row level security on the tables, so it changes without a job. Editors read everything. The rules are in [[Crosscutting concepts]].

### Log ingestion

`cms.ingest_log` (called from `cms.process_file`) reads the plugin's log files into `cms.logs`, one row per record, once (unique by site, device, session and seq). It skips records older than `logging.tableDays` and deletes older rows. A deleted log file keeps its rows. Bad lines become the issue `bad-log`.

### The website API

The views in `public` are `security_invoker` and only join and rename. `cms_menus` also builds each menu per language from the items and sub-items in `cms.config_links`, leaving out those the reader cannot read. Everything is read with the anon key and the reader's rights. Every view has a `site` column (the site key).

- `cms_entries`: one row per entry with its own page (pages, content, entries of public collections).
- `cms_collections`: one row per collection entry, with or without its own page (not media notes).
- `cms_links`: links and embeds in the body of an entry with a page, with what they resolve to.
- `cms_media`: one row per public file, with its media note's data and its storage paths.
- `cms_site`: one row per language of the site, with its favicon, logo and cover.
- `cms_menus`: one row per visible menu item or sub-item, per menu and language (`depth` 0 or 1, `parent`).
- `cms_redirects`: old addresses and aliases, with their targets.
- `cms_relations`: one row per value of a link property.
- `cms_tags`: tags per language, with counts.
- `cms_paths`: every address the reader may open, entries and listings.
- `cms_issues`: problems (editors only).
- `cms_logs`: the plugin's log records (editors only).

Every column: [[Database views]].

Two functions: `cms_api_version()` returns the API's version (see [[Crosscutting concepts]]), and `cms_resolve(p_site, p_path)` (`security invoker`) answers what is at an address in one call. Its answers are in [[Runtime view]].

### Functions for the database owner

The database owner (the Postgres role that runs `cms.sql`) runs these in the SQL editor:

- `cms.register_site(vault_id, key default null)` makes a synced vault a site (its key defaults to the slugified vault id), or changes its key. Run again without a key, it keeps the current key. It processes the site and returns the number of entries. It raises if no files with that vault id are synced.
- `cms.reprocess(vault_id)` rebuilds a site from the synced files and settings and returns the number of entries (media notes not counted).

### Removal (`supabase/cms.down.sql`)

The removal script drops the two triggers, the storage policy, the views, `cms_resolve`, `cms_api_version` and the schema `cms` with everything in it, including the list of sites, the address history and the log records. SupaBase Jump's tables, its storage policy and the synced files stay untouched. It is safe to run twice.
