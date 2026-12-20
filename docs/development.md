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
| `npm run lint` | ESLint with the Obsidian rules and the layer rules (no `obsidian` in `src/core`, no `console`, no floating promises), then the types of the tests (`tests/tsconfig.json`, `tests/e2e/tsconfig.json`). |
| `npm run build` | Types and the bundle. |
| `npm test` | vitest with coverage; fails below 95 % of lines, functions and statements or 90 % of branches (`vitest.config.ts`). |
| `npm run test:e2e` | The plugin in real Obsidian (see below). Not part of `npm test`: it downloads Obsidian. |
| `npm run test:db` | `cms.sql` and `cms.down.sql` in a throwaway Supabase Postgres (see below). |
| `scripts/tests/test-setup.sh` | `setup.sh` offline, with stand-ins for npm and node. |
| `scripts/tests/test-sync-docs.sh` | `sync-docs.mjs` in a throwaway copy of the layout. |
| `scripts/tests/test-linux.sh` | `setup.sh` as root in a fresh Ubuntu 24.04 container without a display: Obsidian starts, both plugins load, the secret storage and the CLI work. |

CI (`.github/workflows/checks.yml`) runs all of them.

**vitest** has two projects, as pytest has test levels:

- `tests/unit/**` mirrors `src/core`, `src/log` and the pure parts of `src/ui`: settings and normalising (`unit/core/config.test.ts`, with the logging cases shared with SQL in `supabase/fixtures/logging-cases.json`), rules and schema, templates, the log sinks and records, the settings key paths, the API types against the contract test.
- `tests/integration/**` runs features, adapters, the settings tab and the plugin's lifecycle against `tests/mocks/obsidian.ts`, an in-memory stand-in for the Obsidian API (vault, metadata cache, file manager, workspace, modals, notices, `Setting`, `DataAdapter`), which vitest puts in place of `obsidian`. `tests/setup.ts` provides the window globals (clipboard, image decoder) and resets them per test.

Fixtures, the counterpart of pytest's, are in `tests/fixtures.ts` (`test.extend`): `app` (a fresh vault), `stored` (the `data.json` before load), `plugin` (loaded as Obsidian does and unloaded after the test), `run(id)` (a command as the palette runs it), `fileLog()` (the log file's records), `lastModal(cls)`. Write `test('…', async ({ plugin, run }) => …)`.

**e2e** (`tests/e2e`, `wdio.conf.mts`): wdio-obsidian-service runs the specs in a sandboxed Obsidian with this plugin's build and a copy of `tests/e2e/vault`: first run, a command through its modals, an error alert, the Log tab and its status bar counter, the settings window, debug mode and the log file, retention, the debug report. Versions: 1.13.4 (the oldest public release at or above `minAppVersion`; 1.13.2 was a beta) and the latest; `E2E_VERSIONS=latest npm run test:e2e` runs one. Obsidian is cached in `.obsidian-cache/`.

**Database**: after SupaBase Jump's real setup SQL and a stand-in for the storage schema, `cms.sql` twice in a row, then the pgTAP tests in `supabase/tests` (`010_rules`: rules and settings, `020_entries`: entries, link and typed properties, issues, `030_media`: media and storage access, `040_structure`: addresses, nesting, multipage posts, home pages, menus, site, redirects, `050_contract`: the website API's views, columns, functions and version, which `supabase/types.ts` must match (`tests/unit/api-types.test.ts`), `060_logs`: log files into `cms.logs` and `cms_logs`; settings from `supabase/fixtures/settings.json`), the per-site lock, then the removal, which must leave nothing.

Every fix gets a test that fails without it, at the lowest level that can show the bug.

## Logging

Use `logger(area)` from `src/log/logger.ts` (areas in `LOG_AREAS`), never `console`. Messages are templates with named properties: `log.info('Created {path}.', { path })`. Levels:

| Level | For |
|---|---|
| `trace` | Per-file loops (check all, folder scans). |
| `debug` | Decisions and inputs: where a note goes, a setting changed, a folder created. |
| `info` | A user action completed (note created, base added, folders created). |
| `warning` | Degraded but working: SupaBase Jump missing or not syncing the settings, an image without size, a log file that can't be written. |
| `error` | An action failed: `runAction` logs it. Don't log and rethrow. |
| `fatal` | The plugin could not start. |

Properties whose name has a secret word (`key`, `token`, `secret`, `password`, `passwd`, `email`, `auth`, `authorization`, `cookie`; the name split at camelCase, `_`, `-` and `.`, so `apiKey` is redacted and `authors` is not) are redacted in every record, also inside the message. To see everything while developing, turn on debug mode in the settings (Logging) and run **Open log**, or set the console to Trace and open the developer tools; `node scripts/dev-vault.mjs eval` can read `app.plugins.plugins['supabase-cms'].logs.recent()`.

## The SQL

- **One setup script (`supabase/cms.sql`) and one removal script (`supabase/cms.down.sql`). Never add a second migration that changes the first.** To change the model, edit `cms.sql`. On a database that has an older version: run the removal, then the corrected setup (during development), or just the setup again (it rebuilds everything derived).
- `cms.sql` never changes SupaBase Jump's objects, apart from adding the triggers `cms_vault_files_sync` and `cms_vault_files_rebuild` to `public.vault_files` and one read policy of its own on `storage.objects`.
- Nothing in `cms.process_file` or `cms.rebuild` may raise: they run inside the sync of a note. Problems go to `cms.issues`.
- The rules in `src/core` and in `cms.sql` are the same rules: `slugify` / `cms.slugify`, `isConflictCopy` / `cms.is_conflict_copy`, `parseLink` / `cms.parse_link`, `normalizeSettings` / `cms.normalize_config` (and `DEFAULT_SETTINGS` / `cms.default_config`, `supabase/fixtures/settings.json`; `normalizeLogging` / `cms.normalize_logging`, `supabase/fixtures/logging-cases.json`), `locate` / `cms.locate`, `isFolderNote` / `cms.is_folder_note`, `valueFits` / `cms.value_fits`, `MEDIA_TYPES` / `cms.media_types`, the note issues in `validateNote` / `cms.process_file`. Change both, and the examples in both test files.
- `cms.sites` (with the settings read last), `cms.route_history` and `cms.logs` survive a rerun of the setup (the history feeds redirects); everything else is rebuilt from the synced files and settings.
- `supabase/fixtures/jump-setup.sql` is SupaBase Jump's setup SQL, verbatim. Refresh it when SupaBase Jump changes its schema; do not edit it.

## Release

`npm version patch|minor|major` updates `manifest.json` and `versions.json`; pushing the tag (no `v` prefix) builds and drafts a GitHub release with `main.js`, `manifest.json` and `styles.css`.
