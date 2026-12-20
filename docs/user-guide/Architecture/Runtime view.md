---
title: Runtime view
description: "What happens step by step when the plugin starts, a note syncs, the settings change, a command runs, or a website reads an address or a menu."
draft: false
order: 6
---
This page walks through the main scenarios of SupaBase CMS in the order things happen. The parts named here are described in [[Building block view]].

## The plugin starts

`src/main.ts`, `onload`:

1. Creates the file sink for `<plugin folder>/logs`, with the device id and a new session id, and applies the default logging settings.
2. Loads `data.json` and normalises it with `normalizeSettings`. Settings of any older version, or edited by hand, become complete version 4 settings and are saved back if they changed. If the settings cannot be read, the plugin uses the defaults, logs and shows an error, and leaves the file as it is until the next change.
3. Applies the logging settings and starts two timers: flush the log file every 10 seconds (`FLUSH_MS`) and delete old log files every 6 hours (`PRUNE_MS`).
4. On first run (no `data.json` yet), runs Autosetup through `runAction('structure', 'Autosetup', …)` once the layout is ready.
5. When the layout is ready:
   - reads `CMS.base` into `dashboardText` and rereads it whenever the file is created, changed, renamed or deleted, so the Dashboard page knows when it needs a repair;
   - follows renames: on the vault's `rename` event, `followRename` runs `renameSettingPaths` and saves the settings if a path changed (see "A note or folder is renamed in Obsidian" below);
   - deletes log files older than `logging.fileDays`;
   - checks SupaBase Jump once: not enabled gives an info record (seen only in debug mode, since the CMS works without it); no vault id yet, or "Sync settings, themes and plugins" off, gives a warning;
   - warns once for each optional feature that is on while a plugin it requires is not enabled.
6. Wraps Obsidian's attachment path (`routeAttachments`, see "A new attachment is added" below) and registers the unwrap for unload.
7. Registers the Log tab, then the setup, note, structure, check and dashboard commands, then the settings tab.
8. Starts polling the complementary plugins' state every second, so the Features and Sync plugin pages stay current.

If any step throws, the failure is logged at fatal and shown once: "SupaBase CMS could not start. Details are in the log; try reloading the plugin."

On unload, the attachment wrapper is removed and the log runtime is closed, which writes the buffered records.

## A note syncs

```text
Obsidian ──save──▶ SupaBase Jump ──insert/update/delete──▶ public.vault_files
                                                     │
              row trigger cms_vault_files_sync ──────┤ for each row: cms.process_file
                                                     │   and mark the site dirty (cms.dirty)
         statement trigger cms_vault_files_rebuild ──┘ once: cms.reprocess (settings changed)
                                                           or cms.rebuild (any other change)
```

1. SupaBase Jump writes one or more rows to `public.vault_files` in one statement.
2. For each row, `cms.on_vault_file` runs `cms.process_file`. A deletion is processed as the old row with `deleted` set. The site is noted in the transaction setting `cms.dirty` if it is registered.
3. `cms.process_file` takes the per-site lock, then:
   - for the settings file: if the settings differ from the stored ones, stores them in `cms.sites.config` and notes the site in `cms.full`;
   - for a log file: reads its lines into `cms.logs` (`cms.ingest_log`);
   - for a deleted file, a conflict copy, a file in a dot folder (`.obsidian`, `.trash`), a file of another user or one synced for a single platform only: removes it from `cms.files` and `cms.entries`;
   - for any other file: updates `cms.files`, with the MIME type and kind from its extension (SupaBase Jump stores every object as `text/plain`);
   - if `cms.locate` places the note, updates its row in `cms.entries` (area, base, built-in properties, typed collection properties in `data`, body, excerpt, word count);
   - writes its links to `cms.refs`: body wikilinks, markdown links outside code, built-in link properties, and registered link properties as `relation`;
   - writes its note problems to `cms.issues`.
4. After the statement, `cms.on_vault_statement` runs once. It calls `cms.reprocess` for each site whose settings changed and `cms.rebuild` for every other dirty site.
5. `cms.rebuild` recomputes the whole site:
   - from the settings: the site per language (`cms.site_info`), the listings with their names (`cms.listings`), the menus (`cms.menus`), and in `cms.config_links` the menu items and sub-items in list order (an item without a target is left out with its sub-items), the favicon, logo, cover and home pages;
   - every link, in notes and in `cms.config_links`, resolved against `cms.files`;
   - parents (pages: `up`, else folder notes; content: the start page and sections of a multipage post; nested collections: `up`);
   - the implied `prev` and `next`, languages and translation groups;
   - addresses (recursive along the parents within a base), who wins a taken address, sibling positions, the address history and the site problems. A menu target that does not resolve becomes `broken-link` on the settings file, for example `Menu header, item 4.3: "pages/Nope.md" does not exist.` (item 4, sub-item 3).

Nothing in steps 2 to 5 raises. An unexpected error becomes the issue `error`, so the sync of the note always succeeds.

### A rename

SupaBase Jump has no stable file id. A rename arrives as a new row (same content) first, then a tombstone of the old row. When `cms.process_file` handles the tombstone, it finds the new note by content hash and moves the old note's rows in `cms.route_history` to it. After the rebuild the note has its new address, and the old addresses redirect to it with a 301 (`cms_redirects`).

## The settings change

1. The writer changes a value in the settings tab. The plugin saves `data.json` and applies the logging part at once.
2. SupaBase Jump syncs `.obsidian/plugins/supabase-cms/data.json` (only with "Sync settings, themes and plugins" on).
3. `cms.process_file` reads it with `cms.read_config` into `cms.sites.config`.
4. The statement trigger calls `cms.reprocess`: it reads the settings again, deletes the site's entries, files and issues, processes every synced file of the vault in path order, then runs `cms.rebuild`.

When `data.json` changes on disk, for example synced from another device, Obsidian calls `onExternalSettingsChange`. The plugin reloads and normalises the settings, applies the logging part and redraws the settings tab.

## A site is registered

1. The database owner runs `select cms.register_site('<vault id>');` in the SQL editor. The plugin's settings give this line.
2. The function finds the user who owns most rows of that vault in `public.vault_files`. With no synced files it raises: "Sync the vault with SupaBase Jump first."
3. It creates or updates the row in `cms.sites` (key: the given key slugified, else the slugified vault id). Run again without a key, it keeps the current key.
4. It runs `cms.reprocess` and returns the number of entries.

A second run of `cms.sql` ends with `cms.reprocess` for every registered site.

## A command runs

1. The user picks a command, a modal button, a menu item or a settings button.
2. The callback runs its work through `runAction(area, name, fn)` in `src/ui/action.ts`.
3. The use case in `src/features` calls `src/core` for the rules and `src/adapters` for the vault.
4. An adapter turns an Obsidian exception into a `CmsError` with a code, context and user message.
5. On failure, `runAction` logs the error at error level with its code, context and cause, marks the record `notified`, and shows the `userMessage` once in an Obsidian notice. It resolves to `undefined`, so nothing ends in an unhandled rejection.

A non-fatal source logs a warning and carries on. Example: an image the platform cannot decode (`ImageDecodeError`) leaves the media note without a size.

## A note is checked

**Check this note** and **Check all content** (`src/features/check`) run `validateNote` from `src/core/schema/validate.ts` on each note, plus link checks through Obsidian's `metadataCache`. They report, before a sync, the note problems, broken links, missing media, `unknown-entry`, `missing-start-page` and missing alternative text. They also give the plugin-only hints `not-processed` and `not-registered`. Check all content skips notes in any attachments folder, a multipage post's own included (`inAttachmentsFolder`). Only the database can find taken addresses (`path-taken`) and loops (`up-cycle`).

## A new attachment is added

Obsidian has no hook for the attachment folder. Pasting, dropping and the public `FileManager.getAvailablePathForAttachment` all ask `Vault.getAvailablePathForAttachments(name, extension, note)`, an unofficial method (checked in Obsidian 1.15). `routeAttachments` in `src/adapters/attachments.ts` wraps it with monkey-around 3.0.0:

1. The user pastes or drops a file into a note.
2. The wrapper runs `locate` on the note's path and `attachmentFolderFor` on the result. Notes outside the CMS, and areas whose attachments folder setting is empty, go on to Obsidian's own method, so Obsidian's "Default location for new attachments" applies.
3. Otherwise it creates the folder if needed (`ensureFolder`): the post's own folder with **Store attachments in folder**, else the base's, collection's or the pages' attachments folder.
4. It returns a free path in that folder (`availablePath`) and logs it at debug.

On unload, monkey-around removes the wrapper and keeps other plugins' wrappers of the same method working. In an Obsidian without the method, nothing is wrapped and a warning is logged.

## Autodiscover fills a menu item

1. On Pages → Menus → a menu → an item, the user clicks **Autodiscover**. The icon turns while it works.
2. `autodiscover` (`src/features/structure/menus.ts`) finds the folder of the item's target and lists what it offers (`folderEntries`). A target that is not a note in a folder throws `MenuDiscoverError`, and `runAction` shows its message.
3. `discoverItems` compares that with the item's sub-items.
4. If some would be removed or relabelled, `chooseDiscovery` (`src/ui/modals/discover.ts`) asks with up to two checkboxes, "Remove entries that no longer exist" and "Overwrite changed entries". New entries are always added. Cancel leaves the list as it is.
5. `applyDiscovery` builds the new list, and `autodiscover` returns `changed`, `unchanged` or `cancelled`. On `changed` the settings are saved and the item's page redraws. On `unchanged` the notice says "The sub-items are up to date." After Cancel nothing is shown.

## A note or folder is renamed in Obsidian

1. Obsidian fires the vault's `rename` event with the old and the new path.
2. `followRename` (`src/main.ts`) calls `renameSettingPaths` (`src/core/settings/paths.ts`). It rewrites every vault path in the settings that equals the old path or lies below it: the home pages, the favicon, the cover, the logo, and the menu items' targets and sub-targets. `[[link]]` values stay, since Obsidian resolves them by name.
3. If a path changed, the plugin logs it at info, saves `data.json` and redraws the settings tab. Otherwise nothing happens.
4. The database gets the new settings with the next sync ("The settings change" above).

## A complementary plugin is set up

1. On the Features page, the user clicks **Autosetup** on a plugin's row. The button only works while the plugin is enabled and has a script in `PLUGIN_SETUPS`.
2. `runAction('setup', 'Autosetup <plugin>', …)` runs the script.
3. For Front Matter Title and Folder notes, `configurePlugin` merges the script's patch into the plugin's own settings, saves them through the plugin's `saveData()`, and disables and enables the plugin so it reads them. For Bases CMS, the script repairs the dashboard (next scenario).
4. The notice shows the script's sentence, for example "Front Matter Title now shows the title property of your notes."

## The dashboard is repaired

**Repair dashboard**, Features → Dashboard → **Autosetup** and the Bases CMS script run `repairDashboardFile` (`src/features/dashboard/commands.ts`):

1. Checks whether Bases CMS is enabled (`pluginState`).
2. Without `CMS.base`, creates it as **Create dashboard** does, with card views if Bases CMS is enabled, else tables.
3. Otherwise rewrites the file through `vault.process` with `repairDashboard`: view types follow Bases CMS's state; the status formula is added, and table columns to views that have none; an older status formula is replaced; the user's own lines stay.
4. Updates `dashboardText` and says what happened: "CMS.base now shows Bases CMS cards." (or tables), or "CMS.base is fine as it is."

## A log record is written

1. Code calls `logger(area).info('Created {path}.', { path })`.
2. LogTape sends the record to the sinks whose level it reaches: the file, the Log tab, the console and memory.
3. The file sink redacts secrets, buffers the line and appends it to `<YYYY-MM-DD>-<device>.jsonl` every 10 seconds and on unload.
4. SupaBase Jump syncs the plugin folder, and with it the log file.
5. `cms.ingest_log` stores each new record once in `cms.logs`. Editors read it in `cms_logs`.

## A website asks for an address

1. The website calls `supabase.rpc('cms_resolve', { p_site, p_path })` with the anon key, or with a member's session.
2. `cms_resolve` normalises the address (lower case, a leading slash, no trailing slash), then looks in this order, always with the caller's rights:
   1. an entry in `cms_entries`: answers `entry` with `lang`, the `cms_entries` row, its `cms_links` rows and the `cms_media` rows of the files it uses (embeds, links, cover, banner, social image, icon);
   2. a listing in `cms_paths`: answers `listing` with `lang`, `area`, `base`, `title` and `description`;
   3. an old address or alias in `cms_redirects`: answers `redirect` with `to_path` and status 301;
   4. a language's own address without a readable home page: answers `redirect` with 302 to the main language's home;
   5. a published members-only entry at that address (`cms.members_only_at`): answers `login-required`;
   6. otherwise `not-found`, also for a bad input. `cms_resolve` never raises.
3. To download an image, the website fetches `<url>/<download>` with the anon key as `apikey` and, as bearer token, the anon key or the member's access token. The storage policy calls `cms.is_readable_object(name)` at that moment, so drafts and scheduled notes keep their images private until they are published.

## A website reads a menu

1. The website selects from `cms_menus` with `site`, `menu` (for example `header`) and `lang`, ordered by `position`.
2. The view takes the menu's items and sub-items from `cms.config_links`, for every language or this one; a sub-item has its item's language.
3. A note item leads to its translation in that language where the reader may read one, else to the note itself (`target_lang` says which). A listing item leads to `/<lang>/<route>` (`/<route>` in the main language with `languagePrefix: others`). A URL stays as it is.
4. An item whose note is missing or not readable is left out with its sub-items. A sub-item whose own note is not readable is left out.
5. Each row has `depth` 0 for an item and 1 for a sub-item, and `parent`, the `position` of the sub-item's item. The website draws the tree from these two columns.
