---
title: Context and scope
description: The systems around SupaBase CMS, what the plugin and the setup SQL exchange with them, and what lies outside the project.
draft: false
order: 3
---
This page shows what SupaBase CMS talks to and what it leaves to others. Use it to see where a change belongs: in the plugin, in the SQL, or outside the project.

## Business context

```text
                 writes notes                       reads pages
   Writer ───────────────────▶ Obsidian vault        Reader ◀───────── Website
                                  │                                      ▲
                                  │ SupaBase Jump syncs                  │ anon key,
                                  ▼ files, attachments, .obsidian        │ or a signed-in member
                          Supabase project ──────────────────────────────┘
                          (Postgres + Storage + Data API)
```

| Partner | Gives the CMS | Gets from the CMS |
|---|---|---|
| Writer | Notes, attachments and settings, edited in Obsidian. | Commands, templates, checks, a dashboard, the setup SQL to copy. |
| SupaBase Jump (Obsidian plugin) | Sync of every vault file into `public.vault_files` and of attachments into the bucket `vault-attachments`. | Nothing. The CMS only reads its settings and its table. |
| Supabase (Postgres, Storage, PostgREST, Auth) | The database, the storage objects, the Data API and signed-in users. | The schema `cms`, two triggers on `public.vault_files`, one storage read policy, the `public.cms_*` views and functions. |
| Website (for example obase-cms-starter, Next.js) | Requests with the anon key, or with a signed-in reader's session. | Entries, listings, menus, the site, redirects, media, tags and relations through the website API, and for editors also issues and logs. |
| Reader | Requests for addresses. | Public notes; members also get members-only notes. |
| Complementary Obsidian plugins | Display in Obsidian: Pretty Properties, Front Matter Title, Bases CMS, Folder notes. | Notes whose property names they understand, and for Front Matter Title and Folder notes, settings set by an Autosetup script when the user asks. |

## Technical context

```text
Obsidian vault ──SupaBase Jump──▶ public.vault_files ──trigger──▶ cms.* tables ──▶ public.cms_* views ──▶ site (anon key)
  │  pages/ content/ collections/   ▲ (incl. .obsidian/plugins/supabase-cms/data.json = the settings)
  │                     └──────▶ storage: vault-attachments ──policy: used by content the reader may read──▶ site (anon key)
  ▲
 SupaBase CMS plugin: settings, note commands, property types, checks, dashboard, "Copy database setup SQL"
```

| Interface | Direction | Format |
|---|---|---|
| `public.vault_files` | SupaBase Jump writes, the CMS triggers read. | One row per file, among others: `id`, `vault_id`, `user_id`, `path`, `content` (raw markdown), `storage_path` (for attachments), `frontmatter jsonb`, `tags text[]`, `deleted`. |
| `.obsidian/plugins/supabase-cms/data.json` in `public.vault_files` | Plugin writes, SupaBase Jump syncs, `cms.read_config` reads. | The plugin settings as JSON, `version: 4`. |
| `<config folder>/plugins/supabase-cms/logs/<YYYY-MM-DD>-<device>.jsonl` | Plugin writes, SupaBase Jump syncs, `cms.ingest_log` reads. | JSON lines, one log record each. |
| Bucket `vault-attachments` on `storage.objects` | SupaBase Jump uploads, the website downloads. | Private bucket. Every object is stored as `text/plain`; the policy `"CMS: media of published content"` decides reads. |
| `public.cms_*` views, `public.cms_resolve`, `public.cms_api_version` | The website reads through PostgREST (supabase-js). | JSON rows with the caller's rights. Listed in [[Database views]]. |
| Obsidian API and `metadataCache` | Plugin. | Vault files, frontmatter, link resolution, commands, settings, views. |
| Obsidian internals (plugin list and reload, property type manager) and the settings of Folder notes and Front Matter Title | Plugin, only in `src/adapters/internals.ts`. | Unofficial objects, read with guards; other plugins' settings are changed only by Autosetup scripts, through those plugins' own `loadData`/`saveData`. |
| `Vault.getAvailablePathForAttachments` | Plugin, wrapped in `src/adapters/attachments.ts`. | Unofficial method; the wrapper returns the attachments folder path of a CMS note. |
| SupaBase Jump's settings (`vaultId`, `supabaseUrl`, `syncConfigFolder`, `email`, `deviceName`, `lastSyncTime`) | Plugin reads, only in `src/adapters/jump.ts`. | Unofficial fields, read with guards; never keys, tokens or the password. |

## Scope

In scope:

- the Obsidian plugin in `src/` (settings, note commands, property types, checks, dashboard, logging, the setup SQL to copy);
- the setup and removal SQL in `supabase/`;
- the website API, its version and its TypeScript types (`supabase/types.ts`);
- the development environment and tests in `scripts/` and `tests/`;
- these docs, as pages of the development vault.

Out of scope:

- the sync itself (SupaBase Jump);
- the website and its rendering, sign-in and image resizing (obase-cms-starter, or your own);
- user accounts and sign-ups (Supabase Auth);
- how a website learns that content changed (not settled yet, see [[Risks and technical debt]]).
