---
title: Crosscutting concepts
description: "Rules that apply across SupaBase CMS: shared rules, addresses, links, access, media, menus, problems, errors, logging and the API contract."
draft: false
order: 8
---
This page collects the rules that more than one part of SupaBase CMS follows. When you change one of them, you usually change code in `src/` and in `supabase/cms.sql` at the same time.

## The same rules in TypeScript and SQL

The plugin checks notes offline, and the database must not depend on the plugin. So these rules exist twice and must stay equal:

| TypeScript (`src/core`) | SQL (`supabase/cms.sql`) | Shared examples |
|---|---|---|
| `slugify` | `cms.slugify` | |
| `isConflictCopy` | `cms.is_conflict_copy` | |
| `parseLink` | `cms.parse_link` | |
| `normalizeSettings`, `DEFAULT_SETTINGS` | `cms.normalize_config`, `cms.default_config` | `supabase/fixtures/settings.json` |
| `normalizeLogging` | `cms.normalize_logging` | `supabase/fixtures/logging-cases.json` |
| `locate` | `cms.locate` | |
| `isFolderNote` | `cms.is_folder_note` | |
| `valueFits` | `cms.value_fits` | |
| `MEDIA_TYPES` | `cms.media_types` | |
| the note issues of `validateNote` | the note issues of `cms.process_file` | |

Change both sides together, and the examples in both test files (`tests/unit/core/config.test.ts` and `supabase/tests/010_rules.sql`, among others).

## Rules for the SQL

- One setup script and one removal script, never a second migration (see [[Constraints]]). On a database with an older version, run the removal and then the corrected setup (during development), or just the setup again: it rebuilds everything derived.
- `cms.sql` never changes SupaBase Jump's objects. It only adds the triggers `cms_vault_files_sync` and `cms_vault_files_rebuild` to `public.vault_files` and one read policy of its own on `storage.objects`.
- `supabase/fixtures/jump-setup.sql` is SupaBase Jump's setup SQL, verbatim. Refresh it when SupaBase Jump changes its schema. Do not edit it.
- Functions run with `set search_path = ''`. The functions that policies and views call are granted to `anon` and `authenticated`; the others are for the database owner.

## Addresses

Every address starts with its language: `/en/posts/hello`, `/de/posts/hallo-welt`; the home page is `/en`. With `site.languagePrefix: others` the main language's addresses have no prefix (`/posts/hello`, home `/`).

A language without a home page of its own (none set, or not readable) uses the main language's. `cms_site.home_path` gives it, and `cms_resolve` answers the language's address with a 302 redirect to it.

Changing the main language or the prefix setting moves addresses; the old ones redirect. Folder names never appear in addresses. Slugs of parents (by `up`, folder notes and post folders) do.

When two notes want the same address, a published note wins over a draft, then the older file. The other gets no address and a `path-taken` issue.

### Slugs

A slug is lower case. `ä ö ü ß` become `ae oe ue ss`, and every other run of characters outside `a-z0-9` becomes one hyphen, without hyphens at the ends. `Über uns.md` becomes `ueber-uns`.

### Redirects

Every address a published entry had stays in `cms.route_history`, so renames, slug changes and moved parents redirect without anyone writing a rule. `aliases` also become redirects. User-facing: [[Addresses, links and redirects]].

## Links

Links (`→ note`, `→ media`, link properties, menu targets) are written as in Obsidian: `"[[Note]]"`, `"[[Note|label]]"`, `"![[image.png]]"`, `"[label](path/to/note.md)"`, a vault path, or a URL.

They are resolved as Obsidian does: exact or relative path first, then among files with that name the one in the note's folder, then the shortest path. Links in the settings resolve from the vault root. A vault path in the settings follows a rename or move made in Obsidian (`renameSettingPaths`). A note renamed outside Obsidian, or deleted, leaves the path behind, and the database reports it as `broken-link`.

There is one resolver per side: `cms.rebuild` in SQL, and Obsidian's `metadataCache` in the plugin. Do not write a second one in TypeScript.

## Published, public and who reads what

A note is published when it is not a draft, its `date` has passed (content notes must have one; others may leave it out), its `expires` has not passed, and, if it has its own page, it has an address. Scheduled and expired notes appear and disappear by themselves; nothing has to run. A note is public when it is published with `access: public` (the default).

| Reader | Reads |
|---|---|
| Anyone (the anon key, signed out) | Public notes, their media, the site, menus, redirects. |
| A member (`cms.is_member(site)`: today every signed-in user who is not an anonymous sign-in; editors count as members) | Also published notes with `access: members`, their media and their menu items. |
| An editor (`cms.can_edit(site)`: today the vault owner) | Everything of the site: drafts, scheduled and expired notes, every file, `cms_issues`, `cms_logs`. |

Every policy, view and function asks these two functions, so adding members, roles or teams later (for example a `cms.members (site, user_id, role)` table) changes only their bodies.

- Members-only notes exist only for a website that signs readers in (server mode). A static build reads as anyone.
- Control who can sign up in Supabase Auth: disable open sign-ups, or invite readers. Supabase's anonymous sign-ins are never members.
- Entries of a collection that is not public have no address, but are readable in `cms_collections` under the same rules.
- Media notes are never listed as entries; their data shows in `cms_media`.

Views are `security_invoker`, so row level security on the tables decides. The Supabase advisors flag views that run with the rights of the view's owner. User-facing: [[What is public and when]].

## Media

In the vault, a CMS note's new attachments go to its area's attachments folder: the pages', its content base's or its collection's, or its multipage post's own with **Store attachments in folder** ([[Building block view]], [[Runtime view]]). Notes in those folders are never processed. Other notes keep Obsidian's own setting.

In Supabase, attachments stay where SupaBase Jump puts them: in the private bucket `vault-attachments`. The setup SQL adds one read policy, `"CMS: media of published content"`. A file can be downloaded while a note the reader may read uses it (`cover`, `banner`, `ogImage`, `icon`, an embed or a link in the body), or while the settings make it the site's favicon, logo or cover. Editors read every file. So the images of a members-only note are for members, and drafts and their images stay private.

Alternative text comes from the note (`coverAlt`, `bannerAlt`, `![[image.png|text]]`), else from the file's media note (`alt`).

To download a file: `download` in `cms_media` is the storage path `storage/v1/object/authenticated/vault-attachments/<key>`, fetched from `<url>/<download>` with the anon key as `apikey` and, as bearer token, the anon key or the member's access token. Storage serves every file as `text/plain`, because SupaBase Jump uploads them so; take the type from `mime`. Images can be resized through `<url>/<render>?width=800` (`render` is empty for files that are not resizable images) where the project has image transformations: Supabase's platform, or a self-hosted stack with imgproxy enabled.

Resizing and caching are the website's job. `cms_media.version` changes with the file, so caches can key on it. User-facing: [[Images and privacy]].

## Navigation and menus

`up` nests only pages below pages, and entries of a nested collection below entries of that collection. Content nests by folder (multipage posts). Children's order: `order` (missing = 0), then the `next`/`prev` chain, then the title. `next` and `prev` imply each other. `next`, `prev` and `same` count only with the feature Multipage content (`features.multipage`). While it is off they are ignored, and each gives the issue `multipage-off`.

A menu holds exactly the items the settings list: no folder, property or page tree adds anything. The defaults are `header` and `footer`, always first and in that order. Each item can have one level of sub-items. The order is the list order in the settings; neither items nor sub-items have an order number. **Autodiscover** fills an item's sub-items from its target's folder, by the notes' `order`, then title, and asks before it removes or relabels entries.

`cms_menus` builds every menu for every language of `site.languages`:

- the items for every language, or for that one, in list order (`depth` 0), each followed by its sub-items (`depth` 1, `parent` = the item's `position`); a sub-item has its item's language;
- a sub-item shows only below an item that is shown;
- a listing item links to `/<lang>/<route>` (with `languagePrefix: others`, `/<route>` in the main language);
- a note item leads to the note's translation in the menu's language where the reader may read one, else to the note (`target_lang` says the language). It is left out while the reader may read neither, and so is a target that does not exist (`broken-link` in `cms_issues`).

Listing titles and descriptions come from the settings (`names` of a content base or collection), per language. Fallback: the language's, then the main language's, then the name.

## Problems (issues)

Problems in notes are findings, never exceptions. The database writes them to `cms.issues` (`cms_issues` for editors); the plugin shows them from **Check this note** and **Check all content**. The user pages call them problems ([[Problem codes]]).

By scope:

- Plugin only: `not-processed`, `not-registered`.
- Note scope: `missing-title`, `bad-slug`, `bad-date`, `bad-value`, `missing-date`, `title-length`, `missing-description`, `description-length`, `multipage-off`, `bad-log`.
- Site scope: `no-settings`, `broken-link` (also for a menu item or home page in the settings), `ambiguous-link`, `missing-home`, `bad-home`, `missing-media`, `unknown-entry`, `missing-alt`, `path-taken`, `up-cycle`, `missing-start-page`.
- `error`: note or site, for an unexpected error while processing.

**Check this note** and **Check all content** find these too, except `bad-log`, `error`, `no-settings`, `ambiguous-link`, `missing-home`, `bad-home`, `path-taken` and `up-cycle` ([[Runtime view]]).

Note-scope issues are replaced each time the note is processed; site-scope issues each time the site is rebuilt. Issues about the settings (`no-settings`, menu, home, favicon, logo and cover links) have the settings file as `path`.

Meanings and fixes: [[Problem codes]].

## Errors in the plugin

Each known source of failure has a type in `src/core/errors.ts`. All extend `CmsError` and carry a stable `code`, a `message` for the log, a `userMessage` that says what failed and what to do, `context` (paths and names, never secrets) and the `cause` it wraps.

| Type | Code |
|---|---|
| `SettingsError` | `settings-load`, `settings-save` |
| `NoteExistsError` | `note-exists` |
| `NoteCreateError` | `note-create` |
| `NotFoundError` | `note-not-found` (defined, not used yet) |
| `FolderError` | `folder-create`, `folder-exists`, `folder-move` |
| `MenuDiscoverError` | `menu-discover` (Autodiscover on a target that is not a note in a folder) |
| `PluginSetupError` | `plugin-setup` (an Autosetup script could not change another plugin's settings) |
| `FrontmatterError` | `frontmatter-write` |
| `FileOpenError` | `file-open` |
| `NoMediaCollectionError` | `no-media-collection` |
| `DefaultLockedError` | `default-locked` |
| `ClipboardError` | `clipboard` |
| `ImageDecodeError` | `image-decode` (not fatal: the media note gets no size) |
| `JumpUnavailableError` | `jump-missing` (defined, not used yet; the Jump adapter degrades to "not configured" instead) |
| `FeaturePluginError` | `feature-plugin` (an optional feature turned on without its required plugin) |
| `InternalApiError` | `internal-api` (an Obsidian internal is missing in this version) |
| `LogWriteError` | `log-write` (a log file cannot be written or removed; logged as a warning in the area `log`, never shown as an alert) |
| `UnexpectedError` | `unexpected` (anything else) |

The rules:

- Adapters turn Obsidian's exceptions into these types. Pure rules never throw.
- Every command, modal, menu item and settings button runs through `runAction(area, name, fn)` in `src/ui/action.ts`, the one error boundary. It logs a failure at error and shows the `userMessage` once in an Obsidian notice. The record is marked `notified`, so the notice is not shown twice.
- Non-fatal sources log a warning and carry on.
- A failed start is logged at fatal and shown once.
- No bare `catch {}`, no floating promises. Do not log and rethrow.

## Logging

Use `logger(area)` from `src/log/logger.ts`, never `console`. It gives a [LogTape](https://logtape.org) logger (version 2.4.3, pinned and bundled) for the category `supabase-cms.<area>`. Areas are in `LOG_AREAS`: `settings`, `notes`, `structure`, `check`, `dashboard`, `setup`, `vault`, `jump`, `log`.

Messages are templates with named properties:

```ts
log.info('Created {path}.', { path });
```

| Level | For |
|---|---|
| `trace` | Per-file loops (check all, folder scans). |
| `debug` | Decisions and inputs: where a note goes, a setting changed, a folder created. |
| `info` | A user action completed (note created, base added, folders created, a plugin set up). Also the start-up note that SupaBase Jump is not enabled: the CMS works without it, so this is no warning and shows only in debug mode. |
| `warning` | Degraded but working: SupaBase Jump without a vault id or not syncing the settings, an image without size, a log file that cannot be written, an Obsidian without the attachment path to route. |
| `error` | An action failed: `runAction` logs it. Do not log and rethrow. |
| `fatal` | The plugin could not start. |

Properties whose name contains a secret word are redacted in every record, also inside the message. The words are `key`, `token`, `secret`, `password`, `passwd`, `email`, `auth`, `authorization`, `cookie`. The name is split at camelCase, `_`, `-` and `.`, so `apiKey` is redacted and `authors` is not (`src/log/record.ts`).

`LogRuntime` (`src/log/runtime.ts`) configures LogTape from the settings' `logging` block, only while no other plugin has configured it. The settings say so otherwise. It has four sinks:

- **file** (`src/log/sinks/file.ts`): JSON lines in `<config folder>/plugins/supabase-cms/logs/<YYYY-MM-DD>-<device>.jsonl`, one file per device and day, appended every 10 seconds and on unload, a new part (`-2`, `-3`…) past 1 MB. On start and every 6 hours, files older than `logging.fileDays` are deleted.
- **view** (`src/log/sinks/view.ts`): the `LogBook` of the Log tab (`src/ui/views/log.ts`, an `ItemView` that **Open log** opens with `ensureSideLeaf` in the right sidebar, `src/features/log/commands.ts`). It keeps the last 500 records and has listeners for the open tab and the status bar counter. The counter counts warnings and worse not yet seen; records an alert already showed (property `notified`) are not counted.
- **console**: off unless debug mode is on.
- **memory** (`src/log/sinks/memory.ts`): the last 500 records, for **Copy debug report**.

With debug mode off, the file and the Log tab get warnings and worse and the console gets nothing. With it on, `logging.levels` and `logging.areas` apply.

### Alerts and log records

A failed action's message and confirmations appear as Obsidian notices. `runAction` also logs the failure, marked `notified`, so the status bar counter skips it. Every other record goes only to the Log tab in the right sidebar, with a status bar counter of new warnings and errors (desktop), and never pops up.

## The website API contract

The `public.cms_*` views with their columns, the two functions `cms_resolve` and `cms_api_version`, and the answers of `cms_resolve` are a versioned contract.

- `cms_api_version()` returns `MAJOR.MINOR`, now `2.0`. 2.0 renamed `cms_site.icon` to `favicon`, added `logo`, `logo_alt`, `logo_name` and `logo_wordmark` to `cms_site`, and builds `cms_menus` from the settings' items and sub-items alone (`depth` 0–1) instead of menu folders. 1.1 had added `cms_logs`.
- An addition raises MINOR. A rename, a removal or a new meaning raises MAJOR. A website checks MAJOR when it builds.
- `supabase/tests/050_contract.sql` pins every view's columns and the functions to that version. A change there is a change of the API: raise the version in `cms.sql` and update the test with it.
- `supabase/types.ts` holds the TypeScript types, made with Supabase's postgres-meta generator and trimmed to the API. `tests/unit/api-types.test.ts` keeps them in step with the contract test.

## Property names and complementary plugins

Property names shared with Pretty Properties and Front Matter Title keep those plugins' meaning. The same notes then look right in Obsidian with those plugins, and none is required.

The features in `src/core/features.ts` name their complementary plugins; the Features page of the settings shows each one's state, with Install, Enable, Open and Autosetup. Only Folder notes is required, by the optional feature Multipage content. The Autosetup scripts (`src/features/setup/plugins.ts`) are part of the source; users cannot add their own.

| Plugin | Version checked | Reads |
|---|---|---|
| [Pretty Properties](https://github.com/anareaty/pretty-properties) | 2.3.8 | `cover`, `banner`, `icon`. Its own `cover_shape`, `cover_position`, `banner_position` are not processed and not reported. |
| [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) | 4.5.0 | `title`. Its Autosetup script makes it show `title` wherever Obsidian shows a note's name. |
| [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) | 0.5.15 | `CMS.base` holds its card options in every view; the views are cards while it is enabled, else tables. **Repair dashboard** and its Autosetup script switch them. |
| [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) | 1.8.29 | Opens a folder's note (a multipage post's start page or a section) when the folder is clicked. Required by Multipage content. Needs the folder note name `{{folder_name}}` and the storage location inside the folder; the feature's page warns otherwise (`folderNotesMismatch`), and its Autosetup script sets both. |

## The settings tab

The settings tab uses Obsidian's declarative settings (`getSettingDefinitions`, Obsidian 1.13), with one sub-page per list entry, so Obsidian's settings search finds every value. The top level is Sync plugin, Website, Pages, Content bases, Collections, Features and Logging. There is a file per page in `src/ui/settings/`: vault (Sync plugin: SupaBase Jump's state, account, device and last sync, its plugin row, and the Database group with the setup, registration and removal SQL), site, pages (with the menus), content, collections, features and logging. `keys.ts` holds the key paths. Settings that hold a vault path (home pages, favicon, logo, cover, menu targets) suggest files through `suggest.ts` and store the explicit path, such as `pages/home.md`; a typed `[[link]]` still works.
