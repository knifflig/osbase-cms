---
title: Architecture decisions
description: Every design decision of SupaBase CMS with its reason, grouped by topic, from SQL processing to logging.
draft: false
order: 9
---
This page lists the decisions that shape SupaBase CMS and why each was made. Before you change one, read its reason: most protect a quality goal from [[Introduction and goals]].

## Processing and settings

| Decision | Why |
|---|---|
| The content model is derived in SQL, by a trigger on `public.vault_files`. The plugin makes no network calls. | Notes edited on any device are processed, also where this plugin is not installed. No second sync, no credentials in this plugin. |
| The plugin settings are the CMS configuration. The database reads the synced `data.json` from `public.vault_files`; no settings live in notes. | One place to edit them (the settings tab, with search). The same JSON drives the plugin and the database. A changed settings file reprocesses the site. Without it nothing is processed (`no-settings`). |
| `normalizeSettings`, `locate` and `valueFits` exist twice, in `src/core` and as `cms.normalize_config`, `cms.locate` and `cms.value_fits`. | The plugin checks notes offline; the database must not depend on the plugin. `supabase/fixtures/settings.json` and shared examples keep both sides equal. |
| Only what is registered is processed: folders of registered bases and collections, built-in and registered properties. | No heuristics about what a note or property means; anything else stays private. The plugin hints `not-processed` and `not-registered`; the database reports values it leaves out (`unknown-entry`, `bad-value`). |
| Properties are flat scalars and simple lists. | SupaBase Jump's frontmatter parser keeps nothing else intact. |
| An entry is one file; its address is computed for the whole site. | SupaBase Jump has no stable file id: a rename is a new row plus a tombstone of the old one. Addresses depend on other notes (`up`, folder notes, `lang`), so they are recomputed after every statement, not per row. |
| Processing never fails. Every problem is a row in `cms.issues`. | The trigger runs inside the write of the note. An error would reject the sync of that note. |
| Links are resolved in SQL, and in the plugin only through Obsidian's own `metadataCache`. | Obsidian's rules (exact path, relative path, shortest path) live in one place for the site. No second resolver in TypeScript. |

## Content model

| Decision | Why |
|---|---|
| No page roles: the home page of each language is a setting, and the footer is a second default menu whose legal pages (`Contact`, `Imprint`, `Privacy policy`, as drafts in `pages/`) Autosetup creates and lists. | No special slug (`index`), folder or property marks a role. A language without its own home page falls back to the main one's (302). |
| Menus are explicit lists in the settings: `header` and `footer` by default, items with one level of sub-items, ordered by their place in the list. There are no menu folders (`pages/<key>/`) and no `menu` property. **Autodiscover** fills an item's sub-items from its target's folder on request and asks before it removes or relabels an entry. | With menu folders, a page could be in one menu only, the folder decided both where a page lived and where it was linked, and `menu: false` put a site setting into a note. A list in the settings shows the menu as the website draws it, can link any note, listing or URL from any menu, and keeps the rule that no settings live in notes. Autodiscover still fills a section's sub-items from its folder, but only when asked. In SQL, `cms_menus` reads the items alone instead of walking a page tree; the change of meaning made the website API 2.0. |
| Settings name notes and files by vault path (`pages/home.md`); `[[note]]` links are still read. | A path is unambiguous, where a name can match several files (`ambiguous-link`). The file suggestions in the settings write paths. |
| Every address has its language prefix by default (`/en/…`, `site.languagePrefix`). | The same URLs as a website with a prefix per language (next-intl's `localePrefix: "always"`). A note with its own `lang` keeps its address when the main language changes. `others` keeps the main language unprefixed. |
| Redirects come from history: every address a published entry had is kept in `cms.route_history`. | Renames, slug changes and moved parents redirect without anyone writing a rule. A rename is matched by content hash. |
| Listing titles and descriptions live in the settings, per language (`names` of a content base or collection), not in notes. | A listing is not a note; the settings already hold the bases, collections and languages. Fallback: the language's, then the main language's, then the name. |
| Property names follow Pretty Properties and Front Matter Title. | The same notes then look right in Obsidian with those plugins, and none is required. |
| Features (`src/core/features.ts`): mandatory ones are always on and work with the plugin's own code alone; optional ones are off until turned on. Each names its complementary plugins, required or not. | The settings say what the CMS does and which plugin adds what. A mandatory feature never requires a plugin. An optional one (Multipage content) may, and cannot be turned on without it. |

## Database and website API

| Decision | Why |
|---|---|
| One setup script, one removal script, never a chain of migrations. | It is pasted by hand, as SupaBase Jump's is. Everything derived from notes is dropped and rebuilt on every run, so an update is "run it again". Only `cms.sites` (with the read settings), the address history `cms.route_history` and the log records `cms.logs` are kept. |
| Tables in a private schema `cms`, read access through `public.cms_*` views. | No dashboard step ("exposed schemas") for the user. The prefix keeps the views apart from the user's own objects. |
| Views are `security_invoker`; row level security on the tables decides. | The Supabase advisors flag views that run with the rights of the view's owner. The read rule (published, members-only for members, everything for editors) lives in one place. |
| The website API is views plus SQL functions (`cms_paths` for every address, `cms_resolve` for what is at one, `cms_api_version` for its version), read with supabase-js. No Edge Functions. | Everything installs and rolls back with the one setup SQL. PostgREST serves views and functions with the caller's rights, so a static build (anon) and a signed-in reader get the same API. An Edge Function would be a second deploy step, and a static build gains nothing from it. |
| The website API is a versioned contract (`cms_api_version()`, `MAJOR.MINOR`), pinned by `supabase/tests/050_contract.sql` and described by generated TypeScript types (`supabase/types.ts`, checked against the contract test by vitest). | Websites are built elsewhere (obase-cms-starter) and must know when a change breaks them: an addition raises MINOR; a rename, removal or new meaning raises MAJOR. A test fails on any unannounced change. The types come from Supabase's own generator, not by hand. |
| Access goes through two functions, `cms.can_edit(site)` (today: the vault owner) and `cms.is_member(site)` (today: every signed-in user who is not an anonymous sign-in). A note is members-only when it has `access: members`. | Members, roles or teams later change two function bodies, not every policy. Members-only notes need a website that signs readers in; a static build never contains them. |
| Media stay in SupaBase Jump's private bucket. One read policy on `storage.objects` opens exactly the files that content the reader may read uses (or the site's favicon, logo and cover). | No second upload, no plugin network code, no public bucket that leaks drafts. Visibility is checked at download time, so scheduling and drafts apply to images too. |
| Media resizing and caching are the website's job: a build step for a static site, the server for a dynamic Next.js site (Edge Functions are possible later, see [[Risks and technical debt]]). The CMS gives `cms_media.version` and the entry's `media` in `cms_resolve`. | Image transformations are not on every Supabase stack, and the website knows the sizes it needs. `version` changes with the file, so caches can key on it. |
| A website is not told when content changes. | How it should learn of changes (rebuild hooks, revalidation) will be decided together with the website starter's publishing step. |

## Plugin code

| Decision | Why |
|---|---|
| A functional core, adapters and features (`src/core`, `src/adapters`, `src/features`, `src/ui`, `src/log`): hexagonal in spirit, without port interfaces. `src/core` never imports `obsidian` (ESLint enforces it). | The core is the TypeScript mirror of `cms.sql` and is unit-tested without Obsidian. Obsidian's and SupaBase Jump's unofficial APIs sit in a few adapter files. A feature keeps its commands, use cases and modals together. Port interfaces would only wrap one Obsidian API each. |
| SupaBase Jump is used through one adapter (`src/adapters/jump.ts`) that reads six settings fields with guards. | It has no public API; this keeps the unsupported surface small and in one file. |
| Error types per source (`src/core/errors.ts`) and one error boundary (`src/ui/action.ts`, `runAction`). | Adapters turn Obsidian's exceptions into `CmsError`s with a code, the context and a message that says what to do. Every command, modal and settings button runs through `runAction`, which logs the error with its cause and shows one alert (an Obsidian notice). Nothing ends in an unhandled rejection. Problems in notes stay findings, as in the database. |
| Dashboards are `.base` files, not a view of our own. | Obsidian Bases and the Bases CMS plugin already provide the views. |
| One `CMS.base` serves core Bases and Bases CMS: every view holds the table columns and the card options, and only its `type` changes. **Repair dashboard** switches it and adds the status formula, and table columns to views that have none, leaving the user's lines alone. | Turning Bases CMS on or off must not mean deleting the dashboard and losing the user's changes. Bases CMS's own draft badge knows only two states; the formula `status` (Draft, Scheduled, Expired, Published) follows the website's rule. |
| New attachments of a CMS note go to its area's attachments folder (pages, each content base, each collection, optionally each multipage post). The plugin wraps Obsidian's unofficial `Vault.getAvailablePathForAttachments` with monkey-around 3.0.0 (`src/adapters/attachments.ts`). Other notes keep Obsidian's setting. | Obsidian has one vault-wide attachment location and no hook for it; paste, drop and `FileManager.getAvailablePathForAttachment` all ask this method. monkey-around removes the wrapper on unload and keeps other plugins' wrappers of the same method working. Checked and not used: the plugins Custom Attachment Location and Attachment Management. They work with their own per-note templates, not with folders that follow the CMS settings, so a user would configure every area twice. A folder inside the base or collection moves with it when it is renamed. |
| Autosetup scripts for complementary plugins live in the source (`PLUGIN_SETUPS` in `src/features/setup/plugins.ts`), one per plugin. A script merges only the keys it names into the plugin's settings through the plugin's own `loadData`/`saveData`, then reloads the plugin. Users cannot add scripts. | Obsidian has no way for one plugin to configure another. Each script's keys are checked against one version of the other plugin (Front Matter Title 4.5.0, Folder notes 1.8.29) and covered by tests; scripts from users would be code nobody checked. Keys that would write into the user's notes (Front Matter Title's `alias` and `noteLink`) stay off. |
| The CMS works without SupaBase Jump. The Sync plugin page shows its state and the way to connect a database; a missing SupaBase Jump is an info record, not a warning. | Settings, commands, checks and the dashboard all work in the vault alone. A database is an optional step up: it syncs other devices and carries a website. |
| The settings tab uses Obsidian's declarative settings (`getSettingDefinitions`), one sub-page per list entry. | The settings search finds every value. No hand-built UI. |

## Logging

| Decision | Why |
|---|---|
| Logging with LogTape (pinned, bundled), with sinks for a log file, the Log tab, the console and memory. Alerts (Obsidian notices) are kept apart from log records, which go to the Log tab (see [[Crosscutting concepts]]). | LogTape has no dependencies, works on mobile, has categories and structured properties, and lets each sink filter by level. Its configuration is global to the JavaScript realm, which all Obsidian plugins share: the plugin configures it only while nobody else has, and the settings say so otherwise. |
| The log file is synced: JSON lines in the plugin folder, one file per device and day. The database reads them into `cms.logs` (`public.cms_logs`). | The vault owner sees the logs of every device in one place without a second network path; SupaBase Jump already syncs the plugin folder. A file per device avoids conflict copies. Writes are buffered (10 s), so SupaBase Jump uploads rarely. Records are idempotent by device, session and seq. Debug mode is off by default: only warnings and errors are written. |
