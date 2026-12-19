# Development

## Setup

```bash
scripts/setup.sh
```

The same script runs on a developer's machine and in Claude Code cloud sessions (`.claude/settings.json` starts it with every session). It is repeatable and asks nothing. It:

1. loads `.env` if there is one,
2. runs `npm ci` when `package-lock.json` changed, and builds the plugin,
3. on Linux installs Obsidian's system libraries and Xvfb (apt),
4. sets up the **development vault** `./vault`: a real Obsidian 1.15.1, downloaded into `.obsidian-cache/` (nothing is installed on the machine), with SupaBase Jump, this plugin's build and the optional plugins the schema is compatible with (Pretty Properties, Front Matter Title, Breadcrumbs, Bases CMS, pinned in `scripts/dev-vault.mjs`; `DEV_OPTIONAL_PLUGINS=0` leaves them out), started in the background and synced with the development Supabase.

`./vault`, `.obsidian-cache/`, `.obsidian-userdata/`, `.setup-state/` and `.env` are gitignored. `SETUP_SKIP_VAULT=1 scripts/setup.sh` stops after the build.

### Credentials

Copy `.env.example` to `.env` and fill in the five values of SupaBase Jump in the vault that `./vault` should mirror. `./vault` then signs in as the same Supabase user, which it must: SupaBase Jump's rows are readable by their owner only. In a cloud environment set the same names as environment variables and allow the Supabase host in the network settings. Without credentials everything works except the sync.

The password is written once into SupaBase Jump's `data.json` in `./vault`; SupaBase Jump moves it into Obsidian's secret storage on its first start and deletes it from the file. On Linux without a keyring that storage is not encrypted. Use a development project only.

## Working with the vault

| | |
|---|---|
| `node scripts/dev-vault.mjs status` | Is Obsidian running, which plugins are enabled, is SupaBase Jump online. |
| `node scripts/dev-vault.mjs sync` | Run SupaBase Jump's "Sync now" and wait for it. |
| `node scripts/dev-vault.mjs eval '<js>'` | Evaluate JavaScript in the vault window (`app` is Obsidian's app object). |
| `node scripts/dev-vault.mjs restart` / `stop` | |
| `scripts/obsidian <command>` | The [Obsidian CLI](https://obsidian.md/help/cli) on the development vault, for example `scripts/obsidian create path=content/posts/a.md content="..."`. |
| `node scripts/sync-docs.mjs [--check]` | Copy the user guide from the vault to `docs/user-guide` (see below); `--check` only compares. |
| `scripts/setup.sh` | After a change to the plugin: rebuilds, copies the build into the vault and reloads it. |

Files written directly into `./vault` are picked up by Obsidian and synced. Do not delete 25 or more notes at once: SupaBase Jump then holds the deletions and waits for a confirmation in its window.

Two things to know:

- The Obsidian CLI talks to the Obsidian that was started last with the CLI switched on. If your own Obsidian has the CLI on as well, use `dev-vault.mjs eval`, which always reaches the development vault (through the DevTools port 9333 on localhost).
- SupaBase Jump's "Sync settings, themes and plugins" is on in the development vault: `.obsidian` (this plugin's build, the other plugins and their settings) is synced too. The CMS needs it: the database reads its settings from the synced `.obsidian/plugins/supabase-cms/data.json` (else `cms_issues` shows `no-settings`). A change in the settings tab reprocesses the site after the next sync. Jump never uploads its own `data.json` or sync state; apart from the settings file the CMS ignores `.obsidian/`.

## User guide

The user documentation is a book of CMS notes in the development vault, `vault/content/posts/obsidian-supabase-cms` (images in `vault/content/_attachments/obsidian-supabase-cms`). That is the copy the doc writer edits (`.claude/skills/write-docs`, `.claude/agents/doc-*`); `node scripts/sync-docs.mjs` replaces `docs/user-guide` with it, files gone from the vault included. The obase-cms skill reads `docs/user-guide`. Do not edit `docs/user-guide` by hand.

## Tests

| Command | What it checks |
|---|---|
| `npm run lint`, `npm run build` | ESLint with the Obsidian rules, types, bundle. |
| `npm test` | vitest: `tests/config.test.ts` (settings defaults and normalising, `locate`, `isFolderNote`, `valueFits`, names), `tests/schema.test.ts` (slug, link and note rules, media types, every built-in property documented in `docs/schema.md`), `tests/templates.test.ts` (new notes, chapters, the dashboard). |
| `npm run test:db` | `cms.sql` and `cms.down.sql` in a throwaway Supabase Postgres (Docker): after SupaBase Jump's real setup SQL and a stand-in for the storage schema, twice in a row, pgTAP tests in `supabase/tests` (`010_rules`: rules and settings, `020_entries`: entries, link and typed properties, issues, `030_media`: media and storage access, `040_structure`: addresses, nesting, multipage posts, home pages, menus, site, redirects, `050_contract`: the website API's views, columns, functions and version, which `supabase/types.ts` must match (`tests/api-types.test.ts`); settings from `supabase/fixtures/settings.json`), the per-site lock, then the removal, which must leave nothing. |
| `scripts/tests/test-setup.sh` | `setup.sh` offline, with stand-ins for npm and node. |
| `scripts/tests/test-sync-docs.sh` | `sync-docs.mjs` in a throwaway copy of the layout. |
| `scripts/tests/test-linux.sh` | `setup.sh` as root in a fresh Ubuntu 24.04 container without a display: Obsidian starts, both plugins load, the secret storage and the CLI work. |

CI (`.github/workflows/checks.yml`) runs all of them.

## The SQL

- **One setup script (`supabase/cms.sql`) and one removal script (`supabase/cms.down.sql`). Never add a second migration that changes the first.** To change the model, edit `cms.sql`. On a database that has an older version: run the removal, then the corrected setup (during development), or just the setup again (it rebuilds everything derived).
- `cms.sql` never changes SupaBase Jump's objects, apart from adding the triggers `cms_vault_files_sync` and `cms_vault_files_rebuild` to `public.vault_files` and one read policy of its own on `storage.objects`.
- Nothing in `cms.process_file` or `cms.rebuild` may raise: they run inside the sync of a note. Problems go to `cms.issues`.
- The rules in `src/schema/validate.ts` / `src/config.ts` and in `cms.sql` are the same rules: `slugify` / `cms.slugify`, `isConflictCopy` / `cms.is_conflict_copy`, `parseLink` / `cms.parse_link`, `normalizeSettings` / `cms.normalize_config` (and `DEFAULT_SETTINGS` / `cms.default_config`, `supabase/fixtures/settings.json`), `locate` / `cms.locate`, `isFolderNote` / `cms.is_folder_note`, `valueFits` / `cms.value_fits`, `MEDIA_TYPES` / `cms.media_types`, the note issues in `validateNote` / `cms.process_file`. Change both, and the examples in both test files.
- `cms.sites` (with the settings read last) and `cms.route_history` survive a rerun of the setup (the history feeds redirects); everything else is rebuilt from the synced files and settings.
- `supabase/fixtures/jump-setup.sql` is SupaBase Jump's setup SQL, verbatim. Refresh it when SupaBase Jump changes its schema; do not edit it.

## Release

`npm version patch|minor|major` updates `manifest.json` and `versions.json`; pushing the tag (no `v` prefix) builds and drafts a GitHub release with `main.js`, `manifest.json` and `styles.css`.
