# Architecture

## Idea

A fusion of two kinds of projects:

- **Obsidian CMS builds** (vault-cms, vaultcms-presets, bases-cms, nextjs-obsidian-blog): notes with frontmatter are the content; the vault is the editor.
- **SupaBase CMS builds** (supabase-cms-kit, supasheet, CMSaasStarter, supawald): content lives in Postgres and is read through the Data API with row level security.

The bridge between them already exists: [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs every file of a vault into `public.vault_files` (raw markdown in `content`, parsed frontmatter in `frontmatter jsonb`, tags in `tags text[]`) and attachments into the private bucket `vault-attachments`. With its option "Sync settings, themes and plugins" it also syncs `.obsidian`, and with it this plugin's `data.json`. This project adds the two missing parts: a settings-driven content model on the Obsidian side and the same model in SQL on the Supabase side.

```
Obsidian vault ──SupaBase Jump──▶ public.vault_files ──trigger──▶ cms.* tables ──▶ public.cms_* views ──▶ site (anon key)
  │  pages/ content/ collections/   ▲ (incl. .obsidian/plugins/supabase-cms/data.json = the settings)
  │                     └──────▶ storage: vault-attachments ──policy: used by content the reader may read──▶ site (anon key)
  ▲
 SupaBase CMS plugin: settings, note commands, property types, checks, dashboard, "Copy setup SQL"
```

## Content model

- **Pages** (`pages/`): standalone pages, nested with `up` or by folder notes (a note named like its folder is the parent of the folder's notes). Each menu has a folder `pages/<menu key>/` with its pages; pages directly in `pages/` are in no menu. Each language's home page is a setting (`site.languages[].home`, default `[[home]]` → `pages/home.md`, `[[home.<code>]]` for the others), created as a draft on first run.
- **Content bases** (`content/<base>/`): kinds of content with their own address prefix, e.g. `posts`. A note directly in the base folder is a post; a folder with a note of its own name is one **multipage post** (a book, a series): that note is the start page, the other notes its pages, a subfolder with its own folder note a section. Content does not use `up`.
- **Collections** (`collections/<collection>/`): lists of entries that pages and content link to, e.g. `authors`, `categories` (nested), `media` (the built-in media notes). A public collection gives its entries their own pages.
- **Website and menus** are settings, not notes. A menu is generated from the page tree of its folder plus extra items.
- **Defaults** (main language, menus `main` and `footer`, base `posts`, collections `authors`, `categories`, `media`, their default properties) can't be deleted or renamed.

Pages and content bases get **link properties** that point to entries of one collection; collections get **typed properties** (Obsidian's property types). Only registered folders and properties are processed. Details: [schema.md](schema.md).

## Decisions

| Decision | Why |
|---|---|
| The content model is derived **in SQL**, by a trigger on `public.vault_files`. The plugin makes no network calls. | Notes edited on any device are processed, also where this plugin is not installed. No second sync, no credentials in this plugin. |
| The **plugin settings are the CMS configuration**. The database reads the synced `data.json` from `public.vault_files`; no settings live in notes. | One place to edit them (the settings tab, with search); the same JSON drives the plugin and the database. A changed settings file reprocesses the site. Without it nothing is processed (`no-settings`). |
| `normalizeSettings` / `locate` / `valueFits` exist twice, in `src/core` and as `cms.normalize_config` / `cms.locate` / `cms.value_fits`. | The plugin checks notes offline; the database must not depend on the plugin. `supabase/fixtures/settings.json` and shared examples keep both sides equal. |
| **Only what is registered is processed**: folders of registered bases and collections, built-in and registered properties. | No heuristics about what a note or property means; anything else stays private. The plugin hints `not-processed` / `not-registered`; the database reports values it leaves out (`unknown-entry`, `bad-value`). |
| **One setup script, one removal script**, never a chain of migrations. | It is pasted by hand, as SupaBase Jump's is. Everything derived from notes is dropped and rebuilt on every run, so an update is "run it again". Only `cms.sites` (with the read settings), the address history `cms.route_history` and the log records `cms.logs` are kept. |
| Tables in a private schema **`cms`**, read access through **`public.cms_*` views**. | No dashboard step ("exposed schemas") for the user; the prefix keeps the views apart from the user's own objects. |
| Views are `security_invoker`; row level security on the tables decides. | The Supabase advisors flag owner-rights views; the rule "published or yours" lives in one place. |
| **The website API is views plus SQL functions** (`cms_paths` for every address, `cms_resolve` for what is at one, `cms_api_version` for its version), read with supabase-js; no Edge Functions. | Everything installs and rolls back with the one setup SQL. PostgREST serves views and functions with the caller's rights, so a static build (anon) and a signed-in reader get the same API. An Edge Function would be a second deploy step, and a static build gains nothing from it. |
| **Access goes through two functions**, `cms.can_edit(site)` (today: the vault's owner) and `cms.is_member(site)` (today: every signed-in user who is not an anonymous sign-in). Notes opt into members only with `access: members`. | Members, roles or teams later change two function bodies, not every policy. Members-only notes need a website that signs readers in; a static build never contains them. |
| **Every address has its language prefix by default** (`/en/…`, `site.languagePrefix`). | The same URLs as a website with a prefix per language (next-intl's `localePrefix: "always"`); a note with its own `lang` keeps its address when the main language changes. `others` keeps the main language unprefixed. |
| Properties are **flat** scalars and simple lists. | SupaBase Jump's frontmatter parser keeps nothing else intact. |
| An entry is one **file**; its address is computed for the whole site. | SupaBase Jump has no stable file id: a rename is a new row plus a tombstone of the old one. Addresses depend on other notes (`up`, folder notes, `lang`), so they are recomputed after every statement, not per row. |
| **Media stay in SupaBase Jump's private bucket**; one read policy on `storage.objects` opens exactly the files that content the reader may read (or the site's icon and cover) uses. | No second upload, no plugin network code, no public bucket that leaks drafts. Visibility is checked at download time, so scheduling and drafts apply to images too. |
| **Links are resolved in SQL** (and in the plugin only through Obsidian's own `metadataCache`). | Obsidian's rules (exact path, relative path, shortest path) in one place for the site; no second resolver in TypeScript. |
| Property names follow **Pretty Properties and Front Matter Title**. | The same notes then look right in Obsidian with those plugins, and none is required. |
| **Features** (`src/core/features.ts`): mandatory ones always on with a lean solution of their own, optional ones off until turned on; each names its complementary plugins, required or not. | The settings say what the CMS does and which plugin adds what. A mandatory feature never requires a plugin; an optional one (Multipage content) may, and can't be turned on without it. |
| **Redirects come from history**: every address a published entry had is kept in `cms.route_history`. | Renames, slug changes and moved parents redirect without anyone writing a rule. A rename is matched by content hash. |
| **The website API is a versioned contract** (`cms_api_version()`, `MAJOR.MINOR`), pinned by `supabase/tests/050_contract.sql` and described by generated TypeScript types (`supabase/types.ts`, checked against the contract test by vitest). | Websites are built elsewhere (obase-cms-starter) and must know when a change breaks them: an addition raises MINOR, a rename, removal or new meaning MAJOR. A test fails on any unannounced change; the types come from Supabase's own generator, not by hand. |
| **Listing titles and descriptions live in the settings**, per language (`names` of a content base or collection), not in notes. | A listing is not a note; the settings already hold the bases, collections and languages. Fallback: the language's, then the main language's, then the name. |
| **No page roles**: the footer is a second default menu with seeded legal pages (`Contact`, `Imprint`, `Privacy policy`, drafts); each menu is a folder `pages/<key>/`; the home page of each language is a setting. | Where a page sits in the vault says which menu it is in, as Obsidian shows it; no special slug (`index`) or property marks a role. A language without its own home page falls back to the main one's (302). |
| **Media resizing and caching are the website's job**: a build step for a static site, the server for a dynamic Next.js site (Edge Functions maybe later). The CMS gives `cms_media.version` and the entry's `media` in `cms_resolve`. | Image transformations are not on every Supabase stack; the website knows the sizes it needs. `version` changes with the file, so caches can key on it. |
| **No change signal for publishing yet**. | How a website learns of changes (rebuild hooks, revalidation) is settled with publishing later. |
| Processing **never fails**. Every problem is a row in `cms.issues`. | The trigger runs inside the write of the note. An error would reject the sync of that note. |
| SupaBase Jump is used through **one adapter** (`src/adapters/jump.ts`) that reads three settings fields with guards. | It has no public API; this keeps the unsupported surface small and in one file. |
| Dashboards are `.base` files, not an own view. | Obsidian Bases and the Bases CMS plugin already provide the views. |
| The settings tab uses Obsidian's **declarative settings** (`getSettingDefinitions`), one sub-page per list entry. | The settings search finds every value; no hand-built UI. |
| **A functional core, adapters and features** (`src/core`, `src/adapters`, `src/features`, `src/ui`, `src/log`): hexagonal in spirit, without port interfaces. `src/core` never imports `obsidian` (ESLint enforces it). | The core is the TypeScript mirror of `cms.sql` and is unit-tested without Obsidian; Obsidian's and SupaBase Jump's unofficial APIs sit in a few adapter files; a feature keeps its commands, use cases and modals together. Port interfaces would only wrap one Obsidian API each. |
| **Error types per source** (`src/core/errors.ts`) and **one error boundary** (`src/ui/action.ts`, `runAction`). | Adapters turn Obsidian's exceptions into `CmsError`s with a code, the context and a message that says what to do. Every command, modal and settings button runs through `runAction`, which logs the error with its cause and shows one alert (an Obsidian notice); nothing ends in an unhandled rejection. Problems in notes stay findings, as in the database. |
| **Logging with LogTape** (pinned, bundled), sinks for a log file, the Log tab, the console and memory. **Alerts are not log records**: a failed action's message and confirmations are Obsidian notices; every other record goes to the **Log tab** in the right sidebar, with a status bar counter of new warnings and errors (desktop), instead of popping up. | LogTape has no dependencies, works on mobile, has categories and structured properties, and lets each sink filter by level. Its configuration is global to the JavaScript realm, which all Obsidian plugins share: the plugin configures it only while nobody else has, and the settings say so otherwise. |
| **The log file is synced**: JSON lines in the plugin folder, one file per device and day; the database reads them into `cms.logs` (`public.cms_logs`). | The owner sees the logs of every device in one place without a second network path; Jump already syncs the plugin folder. A file per device avoids conflict copies; writes are buffered (10 s) so Jump uploads rarely; records are idempotent by device, session and seq. Debug mode is off by default: only warnings and errors are written. |

## Parts

### Plugin (`src/`)

```
src/
  main.ts        lifecycle: settings, logging, registering the features
  core/          pure TypeScript, no `obsidian` import: the TS side of cms.sql
    errors.ts      the error types (CmsError and one subclass per source)
    features.ts    the features (mandatory, optional) and their complementary plugins, required or not
    settings/      types, DEFAULT_SETTINGS, normalizeSettings (with the logging block), names
    location/      locate (which area, base or collection a path is in), folders, note targets, paths
    rules/         slug and conflict copies, links, typed values, names
    schema/        built-in properties and media types; validateNote (the problems of one note)
    templates.ts   starting properties of new notes, chapters, file names
    dashboard/     the CMS.base file
    sql/           the bundled cms.sql / cms.down.sql, the registration line
  adapters/      the only code that touches the vault and unofficial APIs, each guarded
    vault.ts       folders, files, frontmatter, moves, links: Obsidian's exceptions become CmsErrors
    jump.ts        SupaBase Jump's settings (vault id, URL, "Sync settings")
    internals.ts   Obsidian's plugin list (state, commands, the plugin page) and property type manager, Folder notes' settings
    clipboard.ts, image.ts, logfiles.ts (the log folder through the DataAdapter, the device id)
  log/           LogTape: logger(area), the runtime, levels per target and area, records (redacted),
                 sinks: file (buffered, rotated, pruned), view (the Log tab's book), memory (debug report)
  features/      use cases with their commands
    notes/         New note in…, New multipage post in…, New page below this one, New chapter, media notes
    structure/     content bases, collections, Create missing folders, home pages
    check/         Check this note / all content (validateNote plus link checks with metadataCache)
    dashboard/     Create dashboard
    setup/         the SQL to copy, property types, Copy debug report
    log/           Open log, the Log tab's view and the status bar counter
  ui/
    action.ts      runAction: the one error boundary
    modals/        title, name, target, confirm (Obsidian's ConfirmationModal)
    views/         the Log tab (an ItemView in the right sidebar)
    settings/      the declarative settings tab, a file per page (site, pages, content, collections,
                   features, logging, vault: the sync line and Database) and the key paths; the tab
                   redraws when a complementary plugin's state changes (polled, Obsidian has no event)
```

Dependencies point inwards: `features` and `ui` use `adapters`, `log` and `core`; `adapters` use `core`; `core` uses nothing else. ESLint forbids `obsidian` and the outer folders in `src/core`, and `console` everywhere (logs go through LogTape).

**Errors.** Each known source has a type in `core/errors.ts` (`SettingsError`, `NoteExistsError`, `NoteCreateError`, `FolderError`, `FrontmatterError`, `FileOpenError`, `NoMediaCollectionError`, `DefaultLockedError`, `ClipboardError`, `ImageDecodeError`, `InternalApiError`, `LogWriteError`; anything else becomes `UnexpectedError`). Each has a stable `code`, `context` (paths and names, never secrets), the `cause` and a `userMessage`. `runAction(area, name, fn)` logs a failure at error and shows the `userMessage` once (the record is marked `notified`, so the notice sink skips it). Non-fatal sources log a warning and carry on (an image the platform can't decode: the media note gets no size). A failed start is logged at fatal and shown once.

**Logging.** `logger(area)` gives a LogTape logger for the category `supabase-cms.<area>`. Levels: trace for per-file loops, debug for decisions and inputs, info for a completed user action, warning for degraded but working, error for a failed action, fatal for a failed start. `LogRuntime` configures LogTape from the settings' `logging` block (only while no other plugin has configured it) with four sinks:
- **file**: JSON lines (`log/record.ts`, secrets redacted by the words of the property name) in `<config folder>/plugins/supabase-cms/logs/<YYYY-MM-DD>-<device>.jsonl`, appended every 10 s and on unload, a new part past 1 MB; on start and every 6 hours files older than `fileDays` are deleted;
- **view**: the `LogBook` (`log/sinks/view.ts`) of the Log tab (`ui/views/log.ts`, an `ItemView` opened with `ensureSideLeaf` in the right sidebar by **Open log**, `features/log/commands.ts`): the last 500 records, listeners for the open tab and the status bar counter, which counts warnings and worse not yet seen (records an alert already showed, property `notified`, are not counted);
- **console**: off unless debug mode is on;
- **memory**: the last 500 records for **Copy debug report**.

### Database (`supabase/cms.sql`)

Settings: `cms.read_config` reads the synced `data.json` into `cms.sites.config`; `cms.normalize_config` completes it; `cms.locate` places a path.

Two stages, both inside SupaBase Jump's write:

1. **Per file** (`cms_vault_files_sync`, a row trigger → `cms.process_file`): the settings file updates `cms.sites.config` and marks the site for a full reprocess. Any other file goes into `cms.files` (with MIME type and kind from its extension; SupaBase Jump stores every object as `text/plain`); a note that `cms.locate` places becomes a row in `cms.entries` (area, base, built-in properties, typed collection properties in `data`, body, excerpt, word count); its links (body wikilinks, markdown links outside code, built-in link properties, registered link properties as `relation`) go to `cms.refs`; note problems to `cms.issues`.
2. **Per site** (`cms_vault_files_rebuild`, a statement trigger → `cms.reprocess` for changed settings, else `cms.rebuild`, once per statement): writes the site per language (`cms.site_info`), the listings with their names (`cms.listings`), the menus (`cms.menus`) and their extra items, icon, cover and home pages (`cms.config_links`) from the settings; resolves every link against `cms.files`; computes each page's menu (the folder it is in) and parents (pages: `up`, else folder notes; content: the start page and sections of a multipage post; nested collections: `up`), implied `prev`/`next`, languages and translation groups, addresses (recursive along the parents within a base), who wins a taken address, sibling positions, the address history and the site problems.

Visibility is decided by row level security on the tables, with the time checks (`date`, `expires`) in `cms.entry_is_published` and the reader in `cms.entry_is_readable` (public, or members only for `cms.is_member`), so it changes without a job. Editors (`cms.can_edit`) read everything. The storage policy asks `cms.is_readable_object(name)`, a `security definer` function that finds readable entries (or the settings) referring to the file.

The plugin's log files are read by `cms.ingest_log` (from `cms.process_file`) into `cms.logs`, a row per record, once (unique by site, device, session and seq), pruned after `logging.tableDays`; a deleted log file keeps its rows; bad lines become the issue `bad-log`.

The views in `public` (`cms_entries`, `cms_collections`, `cms_links`, `cms_media`, `cms_menus`, `cms_site`, `cms_redirects`, `cms_tags`, `cms_relations`, `cms_paths`, `cms_issues`, `cms_logs`) are `security_invoker` and only join and rename; `cms_menus` also builds each menu per language from the readable page tree of its folder and the extra items. `public.cms_resolve(site, path)` (`security invoker`) answers what is at an address in one call; `public.cms_api_version()` gives the API's version. See [schema.md](schema.md).

`cms.down.sql` removes the triggers, the storage policy, the views, `cms_resolve`, `cms_api_version` and the schema; SupaBase Jump's tables and files are untouched.

## Not built yet

- Building blocks (heroes, cards, callouts) as fenced code blocks, and a renderer for Obsidian markdown.
- The website starter (obase-cms-starter, Next.js) reads `cms_paths` and `cms_resolve`; its content layer and sign-in are built there.
- Members, roles and teams beyond "owner, signed-in readers and the public" (through `cms.can_edit` / `cms.is_member`); revisions (SupaBase Jump keeps its own version history).
- A change signal for publishing (how a website learns that content changed).
- Open: the time zone of date-only values (`date: 2026-12-19`, and times without a zone); today they are read in the database's time zone (UTC on Supabase).
