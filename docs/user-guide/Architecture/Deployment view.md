---
title: Deployment view
description: "Where each part of SupaBase CMS runs, how it is installed, released and checked in CI, and how to set up the development environment."
draft: false
order: 7
---
This page shows where the parts of SupaBase CMS run in production and in development. It also has the commands to set up the development vault, work with it and release the plugin.

## Production

```text
 Device (desktop or mobile)            Supabase project                         Website host
┌──────────────────────────┐        ┌─────────────────────────────────┐      ┌──────────────────────┐
│ Obsidian                 │        │ Postgres                        │      │ static build or      │
│  ├ SupaBase Jump ────────┼─sync──▶│  public.vault_files ─▶ cms.*    │◀─────┤ Next.js server       │
│  ├ SupaBase CMS (main.js)│        │  public.cms_* views, functions  │ anon │ (obase-cms-starter)  │
│  └ optional plugins      │        │ Storage: vault-attachments      │ key  └──────────────────────┘
└──────────────────────────┘        │ PostgREST (Data API), Auth      │
                                    └─────────────────────────────────┘
```

| Node | Runs | Installed by |
|---|---|---|
| Each device | Obsidian with SupaBase CMS (`main.js`, which bundles LogTape and monkey-around, `manifest.json`, `styles.css` if present), SupaBase Jump to sync with the database, and optionally Pretty Properties, Front Matter Title, Bases CMS and Folder notes. Without SupaBase Jump the CMS works in the vault alone: settings, commands, checks and the dashboard. | The writer, with BRAT from the GitHub release (SupaBase CMS is not in Obsidian's community plugins yet). |
| Supabase project | SupaBase Jump's tables and bucket, then the schema `cms`, the two triggers, the storage policy and the `public.cms_*` API. | The database owner, by pasting SupaBase Jump's setup SQL, then `supabase/cms.sql`, into the SQL editor and running `select cms.register_site('<vault id>');`. The plugin's command **Copy database setup SQL** puts the bundled script on the clipboard, and **Copy database removal SQL** the removal script. Settings → Sync plugin → Database has the same two and the registration line. |
| Website host | Any site that reads the API with supabase-js. | The website builder, outside this project. |

The plugin makes no network calls. Only SupaBase Jump talks to Supabase from the device.

To update the database, run the new `cms.sql` again: it rebuilds everything derived and keeps `cms.sites`, `cms.route_history` and `cms.logs`. To remove it, run `supabase/cms.down.sql`. The user steps are in [[Set up SupaBase CMS]] and [[Update or remove the database setup]].

## Release

```bash
npm version patch   # or minor, major
```

`npm version` updates `manifest.json` and `versions.json` (through `version-bump.mjs`). Pushing the tag, which has no `v` prefix, starts `.github/workflows/release.yml`. It builds the plugin, attests the build provenance and drafts a GitHub release with `main.js`, `manifest.json` and `styles.css` (if present).

## Continuous integration

`.github/workflows/checks.yml` runs on every push and pull request, in three jobs:

| Job | Runs |
|---|---|
| `plugin` | `npm ci`, `npm run lint`, `npm run build`, `npm test`, shellcheck on the shell scripts (pinned image `koalaman/shellcheck:v0.11.0`), `scripts/tests/test-setup.sh`, `scripts/tests/test-sync-docs.sh`. |
| `database` | `scripts/db-test.sh`: the setup and removal SQL against SupaBase Jump's schema. |
| `dev-environment` | `scripts/tests/test-linux.sh`: `scripts/setup.sh` in a fresh Ubuntu container without a display. |

The test levels are described in [[Quality requirements]].

## Development environment

### Setup

```bash
scripts/setup.sh
```

The same script runs on a developer's machine and in Claude Code cloud sessions (`.claude/settings.json` starts it with every session). It is repeatable and asks nothing. It:

1. loads `.env` if there is one;
2. runs `npm ci` when `package-lock.json` changed, and builds the plugin;
3. on Linux, installs Obsidian's system libraries and Xvfb (apt);
4. sets up the **development vault** `./vault`: a real Obsidian 1.15.1, downloaded into `.obsidian-cache/` (nothing is installed on the machine), with SupaBase Jump 1.2.5, this plugin's build and the complementary plugins of the features (Pretty Properties 2.3.8, Front Matter Title 4.5.0, Bases CMS 0.5.15, Folder notes 1.8.29, pinned in `scripts/dev-vault.mjs`; `DEV_OPTIONAL_PLUGINS=0` leaves them out). Obsidian starts in the background and syncs with the development Supabase.

`./vault`, `.obsidian-cache/`, `.obsidian-userdata/`, `.setup-state/` and `.env` are gitignored. `SETUP_SKIP_VAULT=1 scripts/setup.sh` stops after the build.

### Credentials

Copy `.env.example` to `.env` and fill in the five values of SupaBase Jump in the vault that `./vault` should mirror: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `JUMP_EMAIL`, `JUMP_PASSWORD` and `JUMP_VAULT_ID`. `./vault` then signs in as the same Supabase user. It must, because SupaBase Jump's rows are readable only by the vault owner.

In a cloud environment, set the same names as environment variables and allow the Supabase host in the network settings. Without credentials everything works except the sync.

The password is written once into SupaBase Jump's `data.json` in `./vault`. SupaBase Jump moves it into Obsidian's secret storage on its first start and deletes it from the file. On Linux without a keyring that storage is not encrypted. Use a development project only.

### Working with the vault

| Command | Does |
|---|---|
| `node scripts/dev-vault.mjs status` | Shows whether Obsidian is running, which plugins are enabled and whether SupaBase Jump is online. |
| `node scripts/dev-vault.mjs sync` | Runs SupaBase Jump's "Sync now" and waits for it. |
| `node scripts/dev-vault.mjs eval '<js>'` | Evaluates JavaScript in the vault window (`app` is Obsidian's app object). |
| `node scripts/dev-vault.mjs restart`, `stop` | Restarts or stops the development Obsidian. |
| `scripts/obsidian <command>` | The [Obsidian CLI](https://obsidian.md/help/cli) on the development vault, for example `scripts/obsidian create path=content/posts/a.md content="..."`. |
| `node scripts/sync-docs.mjs [--check]` | Copies the docs from the vault to `docs/user-guide`. `--check` only compares. |
| `scripts/setup.sh` | After a change to the plugin: rebuilds, copies the build into the vault and reloads it. |

Files written directly into `./vault` are picked up by Obsidian and synced. Do not delete 25 or more notes at once: SupaBase Jump then holds the deletions and waits for a confirmation in its window.

- The Obsidian CLI talks to the Obsidian that was started last with the CLI switched on. If your own Obsidian has the CLI on as well, use `dev-vault.mjs eval`, which always reaches the development vault through the DevTools port 9333 on localhost (`OBSIDIAN_DEBUG_PORT`).
- SupaBase Jump's "Sync settings, themes and plugins" is on in the development vault, so `.obsidian` (this plugin's build, the other plugins and their settings) syncs too. The CMS needs it: the database reads its settings from the synced `.obsidian/plugins/supabase-cms/data.json`, else `cms_issues` shows `no-settings`. A change in the settings tab reprocesses the site after the next sync. SupaBase Jump never uploads its own `data.json` or sync state. Apart from the settings file and the log files, the CMS ignores `.obsidian/`.

### The docs in the vault

The development vault is the CMS of SupaBase CMS itself. Its pages folder holds these docs: the home page `vault/pages/home.md`, each section as a folder with its folder note (`vault/pages/Architecture/Architecture.md`), the footer pages directly in `vault/pages/` (`Contact.md`, `Imprint.md`, `Privacy policy.md`) and the images in `vault/pages/_attachments/`. The header menu lists the five sections, each with its pages as sub-items (filled by Autodiscover), and Blog (target `posts`); the footer menu lists the three footer pages. The site's favicon and logo are `pages/_attachments/globe-check.svg` (Lucide, ISC). The blog is in `vault/content/posts/`. The doc writer edits the pages in the vault (`.claude/skills/write-docs`, `.claude/agents/doc-*`). `node scripts/sync-docs.mjs` replaces `docs/user-guide` with `vault/pages`, files gone from the vault included, and removes the folders left empty. The obase-cms skill reads `docs/user-guide`. Do not edit `docs/user-guide` by hand.

### Development database

The development Supabase project is for development only: data there may be created and deleted freely. Coding agents find how to reach it in `CLAUDE.md`.

For the SQL tests no project is needed: `npm run test:db` starts a throwaway Supabase Postgres in Docker (`ghcr.io/supabase/postgres:17.6.1.136`, pinned by digest, `CMS_TEST_IMAGE` overrides it) and removes it afterwards.

### Seeing the logs while developing

Turn on debug mode in the settings (Logging). Then run **Open log**, or set the console level to `trace` and open the developer tools. `node scripts/dev-vault.mjs eval` can read `app.plugins.plugins['supabase-cms'].logs.recent()`.
