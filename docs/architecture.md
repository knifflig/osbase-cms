# Architecture

## Idea

A fusion of two kinds of projects:

- **Obsidian CMS builds** (vault-cms, vaultcms-presets, bases-cms, nextjs-obsidian-blog): notes with frontmatter are the content; the vault is the editor.
- **Supabase CMS builds** (supabase-cms-kit, supasheet, CMSaasStarter, supawald): content lives in Postgres and is read through the Data API with row level security.

The bridge between them already exists: [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs every file of a vault into `public.vault_files` (raw markdown in `content`, parsed frontmatter in `frontmatter jsonb`, tags in `tags text[]`) and attachments into the private bucket `vault-attachments`. With its option "Sync settings, themes and plugins" it also syncs `.obsidian`, and with it this plugin's `data.json`. This project adds the two missing parts: a settings-driven content model on the Obsidian side and the same model in SQL on the Supabase side.

```
Obsidian vault ──SupaBase Jump──▶ public.vault_files ──trigger──▶ cms.* tables ──▶ public.cms_* views ──▶ site (anon key)
  │  pages/ content/ collections/   ▲ (incl. .obsidian/plugins/supabase-cms/data.json = the settings)
  │                     └──────▶ storage: vault-attachments ──policy: used by content the reader may read──▶ site (anon key)
  ▲
 Supabase CMS plugin: settings, note commands, property types, checks, dashboard, "Copy setup SQL"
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
| `normalizeSettings` / `locate` / `valueFits` exist twice, in `src/config.ts` and as `cms.normalize_config` / `cms.locate` / `cms.value_fits`. | The plugin checks notes offline; the database must not depend on the plugin. `supabase/fixtures/settings.json` and shared examples keep both sides equal. |
| **Only what is registered is processed**: folders of registered bases and collections, built-in and registered properties. | No heuristics about what a note or property means; anything else stays private. The plugin hints `not-processed` / `not-registered`; the database reports values it leaves out (`unknown-entry`, `bad-value`). |
| **One setup script, one removal script**, never a chain of migrations. | It is pasted by hand, as SupaBase Jump's is. Everything derived from notes is dropped and rebuilt on every run, so an update is "run it again". Only `cms.sites` (with the read settings) and the address history `cms.route_history` are kept. |
| Tables in a private schema **`cms`**, read access through **`public.cms_*` views**. | No dashboard step ("exposed schemas") for the user; the prefix keeps the views apart from the user's own objects. |
| Views are `security_invoker`; row level security on the tables decides. | The Supabase advisors flag owner-rights views; the rule "published or yours" lives in one place. |
| **The website API is views plus SQL functions** (`cms_paths` for every address, `cms_resolve` for what is at one, `cms_api_version` for its version), read with supabase-js; no Edge Functions. | Everything installs and rolls back with the one setup SQL. PostgREST serves views and functions with the caller's rights, so a static build (anon) and a signed-in reader get the same API. An Edge Function would be a second deploy step, and a static build gains nothing from it. |
| **Access goes through two functions**, `cms.can_edit(site)` (today: the vault's owner) and `cms.is_member(site)` (today: every signed-in user who is not an anonymous sign-in). Notes opt into members only with `access: members`. | Members, roles or teams later change two function bodies, not every policy. Members-only notes need a website that signs readers in; a static build never contains them. |
| **Every address has its language prefix by default** (`/en/…`, `site.languagePrefix`). | The same URLs as a website with a prefix per language (next-intl's `localePrefix: "always"`); a note with its own `lang` keeps its address when the main language changes. `others` keeps the main language unprefixed. |
| Properties are **flat** scalars and simple lists. | SupaBase Jump's frontmatter parser keeps nothing else intact. |
| An entry is one **file**; its address is computed for the whole site. | SupaBase Jump has no stable file id: a rename is a new row plus a tombstone of the old one. Addresses depend on other notes (`up`, folder notes, `lang`), so they are recomputed after every statement, not per row. |
| **Media stay in SupaBase Jump's private bucket**; one read policy on `storage.objects` opens exactly the files that content the reader may read (or the site's icon and cover) uses. | No second upload, no plugin network code, no public bucket that leaks drafts. Visibility is checked at download time, so scheduling and drafts apply to images too. |
| **Links are resolved in SQL** (and in the plugin only through Obsidian's own `metadataCache`). | Obsidian's rules (exact path, relative path, shortest path) in one place for the site; no second resolver in TypeScript. |
| Property names follow **Pretty Properties, Front Matter Title and Breadcrumbs**. | The same notes then look right in Obsidian with those plugins, and none is required. |
| **Redirects come from history**: every address a published entry had is kept in `cms.route_history`. | Renames, slug changes and moved parents redirect without anyone writing a rule. A rename is matched by content hash. |
| **The website API is a versioned contract** (`cms_api_version()`, `MAJOR.MINOR`), pinned by `supabase/tests/050_contract.sql` and described by generated TypeScript types (`supabase/types.ts`, checked against the contract test by vitest). | Websites are built elsewhere (obase-cms-starter) and must know when a change breaks them: an addition raises MINOR, a rename, removal or new meaning MAJOR. A test fails on any unannounced change; the types come from Supabase's own generator, not by hand. |
| **Listing titles and descriptions live in the settings**, per language (`names` of a content base or collection), not in notes. | A listing is not a note; the settings already hold the bases, collections and languages. Fallback: the language's, then the main language's, then the name. |
| **No page roles**: the footer is a second default menu with seeded legal pages (`Contact`, `Imprint`, `Privacy policy`, drafts); each menu is a folder `pages/<key>/`; the home page of each language is a setting. | Where a page sits in the vault says which menu it is in, as Obsidian shows it; no special slug (`index`) or property marks a role. A language without its own home page falls back to the main one's (302). |
| **Media resizing and caching are the website's job**: a build step for a static site, the server for a dynamic Next.js site (Edge Functions maybe later). The CMS gives `cms_media.version` and the entry's `media` in `cms_resolve`. | Image transformations are not on every Supabase stack; the website knows the sizes it needs. `version` changes with the file, so caches can key on it. |
| **No change signal for publishing yet**. | How a website learns of changes (rebuild hooks, revalidation) is settled with publishing later. |
| Processing **never fails**. Every problem is a row in `cms.issues`. | The trigger runs inside the write of the note. An error would reject the sync of that note. |
| SupaBase Jump is used through **one adapter** (`src/jump.ts`) that reads three settings fields with guards. | It has no public API; this keeps the unsupported surface small and in one file. |
| Dashboards are `.base` files, not an own view. | Obsidian Bases and the Bases CMS plugin already provide the views. |
| The settings tab uses Obsidian's **declarative settings** (`getSettingDefinitions`), one sub-page per list entry. | The settings search finds every value; no hand-built UI. |

## Parts

### Plugin (`src/`)

- `config.ts`: the settings (types, `DEFAULT_SETTINGS`, `isDefault`, `normalizeSettings`), `locate` (which area, base or collection a path belongs to, and for content the post folder), `isFolderNote`, folders, `valueFits`, `nameProblem`.
- `schema/properties.ts`: the built-in properties by note kind (`page`, `content`, `entry`, `media`), the media types.
- `schema/validate.ts`: slug, conflict-copy and link rules, and `validateNote` (the problems of one note). The same rules exist in SQL; `tests/schema.test.ts` and `supabase/tests/010_rules.sql` check the same examples on both sides.
- `settings.ts`: the settings tab: Website (with languages), Pages (with menus), Content bases, Collections (each entry on its own page, with a Delete button unless it is a default), Vault actions, optional plugins, the SQL buttons, SupaBase Jump status.
- `manage.ts`: changes that also touch the vault: the first run (and **Create missing folders**) creates the folders, the menus' folders, each language's default home page and, in a new `pages/footer/`, the footer pages; adding a language creates its home page, adding a base, collection or menu its folder; a changed folder (also a renamed menu key) is moved (Obsidian updates the links).
- `commands.ts`, `templates.ts`: **New note in…**, **New multipage post in…**, **New page below this one**, **New chapter after this one**, **Describe this attachment (media note)**, **Create content base / collection**, **Create missing folders**, checks, dashboard, property types.
- `check.ts`: **Check this note / all content**: `validateNote` plus link, media, `unknown-entry` and `missing-start-page` checks with Obsidian's own resolver.
- `dashboard.ts`: the `CMS.base` file at the vault root (Bases, or Bases CMS cards when enabled), one row per post.
- `jump.ts`, `internal.ts`: the only places that touch unofficial APIs (SupaBase Jump's settings: vault id, URL, "Sync settings"; Obsidian's plugin list and property type manager; Folder notes' settings), each guarded.
- `register.ts`: the registration SQL line. `sql.ts`: `supabase/cms.sql` and `cms.down.sql`, bundled as text by esbuild. There is no second copy of the SQL.

### Database (`supabase/cms.sql`)

Settings: `cms.read_config` reads the synced `data.json` into `cms.sites.config`; `cms.normalize_config` completes it; `cms.locate` places a path.

Two stages, both inside SupaBase Jump's write:

1. **Per file** (`cms_vault_files_sync`, a row trigger → `cms.process_file`): the settings file updates `cms.sites.config` and marks the site for a full reprocess. Any other file goes into `cms.files` (with MIME type and kind from its extension; SupaBase Jump stores every object as `text/plain`); a note that `cms.locate` places becomes a row in `cms.entries` (area, base, built-in properties, typed collection properties in `data`, body, excerpt, word count); its links (body wikilinks, markdown links outside code, built-in link properties, registered link properties as `relation`) go to `cms.refs`; note problems to `cms.issues`.
2. **Per site** (`cms_vault_files_rebuild`, a statement trigger → `cms.reprocess` for changed settings, else `cms.rebuild`, once per statement): writes the site per language (`cms.site_info`), the listings with their names (`cms.listings`), the menus (`cms.menus`) and their extra items, icon, cover and home pages (`cms.config_links`) from the settings; resolves every link against `cms.files`; computes each page's menu (the folder it is in) and parents (pages: `up`, else folder notes; content: the start page and sections of a multipage post; nested collections: `up`), implied `prev`/`next`, languages and translation groups, addresses (recursive along the parents within a base), who wins a taken address, sibling positions, the address history and the site problems.

Visibility is decided by row level security on the tables, with the time checks (`date`, `expires`) in `cms.entry_is_published` and the reader in `cms.entry_is_readable` (public, or members only for `cms.is_member`), so it changes without a job. Editors (`cms.can_edit`) read everything. The storage policy asks `cms.is_readable_object(name)`, a `security definer` function that finds readable entries (or the settings) referring to the file.

The views in `public` (`cms_entries`, `cms_collections`, `cms_links`, `cms_media`, `cms_menus`, `cms_site`, `cms_redirects`, `cms_tags`, `cms_relations`, `cms_paths`, `cms_issues`) are `security_invoker` and only join and rename; `cms_menus` also builds each menu per language from the readable page tree of its folder and the extra items. `public.cms_resolve(site, path)` (`security invoker`) answers what is at an address in one call; `public.cms_api_version()` gives the API's version. See [schema.md](schema.md).

`cms.down.sql` removes the triggers, the storage policy, the views, `cms_resolve`, `cms_api_version` and the schema; SupaBase Jump's tables and files are untouched.

## Not built yet

- Building blocks (heroes, cards, callouts) as fenced code blocks, and a renderer for Obsidian markdown.
- The website starter (obase-cms-starter, Next.js) reads `cms_paths` and `cms_resolve`; its content layer and sign-in are built there.
- Members, roles and teams beyond "owner, signed-in readers and the public" (through `cms.can_edit` / `cms.is_member`); revisions (SupaBase Jump keeps its own version history).
- Reading Breadcrumbs' body-based list notes and `down` fields.
- A change signal for publishing (how a website learns that content changed).
- Open: the time zone of date-only values (`date: 2026-12-19`, and times without a zone); today they are read in the database's time zone (UTC on Supabase).
