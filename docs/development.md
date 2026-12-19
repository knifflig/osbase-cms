# Development

## Setup

```bash
scripts/setup.sh
```

The same script runs on a developer's machine and in Claude Code cloud sessions (`.claude/settings.json` starts it with every session). It is repeatable and asks nothing. It:

1. loads `.env` if there is one,
2. runs `npm ci` when `package-lock.json` changed, and builds the plugin,
3. on Linux installs Obsidian's system libraries and Xvfb (apt),
4. sets up the **development vault** `./vault`: a real Obsidian 1.15.1, downloaded into `.obsidian-cache/` (nothing is installed on the machine), with SupaBase Jump and this plugin's build, started in the background and synced with the development Supabase.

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
| `scripts/setup.sh` | After a change to the plugin: rebuilds, copies the build into the vault and reloads it. |

Files written directly into `./vault` are picked up by Obsidian and synced. Do not delete 25 or more notes at once: SupaBase Jump then holds the deletions and waits for a confirmation in its window.

Two things to know:

- The Obsidian CLI talks to the Obsidian that was started last with the CLI switched on. If your own Obsidian has the CLI on as well, use `dev-vault.mjs eval`, which always reaches the development vault (through the DevTools port 9333 on localhost).
- The development vault's `.obsidian` folder is not synced, so this plugin's build stays local.

## Tests

| Command | What it checks |
|---|---|
| `npm run lint`, `npm run build` | ESLint with the Obsidian rules, types, bundle. |
| `npm test` | The schema rules (vitest). |
| `npm run test:db` | `cms.sql` and `cms.down.sql` in a throwaway Supabase Postgres (Docker): after SupaBase Jump's real setup SQL, twice in a row, pgTAP tests in `supabase/tests`, then the removal, which must leave nothing. |
| `scripts/tests/test-setup.sh` | `setup.sh` offline, with stand-ins for npm and node. |
| `scripts/tests/test-linux.sh` | `setup.sh` as root in a fresh Ubuntu 24.04 container without a display: Obsidian starts, both plugins load, the secret storage and the CLI work. |

CI (`.github/workflows/checks.yml`) runs all of them.

## The SQL

- **One setup script (`supabase/cms.sql`) and one removal script (`supabase/cms.down.sql`). Never add a second migration that changes the first.** To change the model, edit `cms.sql`. On a database that has an older version: run the removal, then the corrected setup (during development), or just the setup again (it rebuilds everything derived).
- `cms.sql` never changes SupaBase Jump's objects, apart from adding the trigger `cms_vault_files_sync` to `public.vault_files`.
- Nothing in `cms.process_file` may raise: it runs inside the sync of a note. Problems go to `cms.issues`.
- The rules in `src/schema/validate.ts` and in `cms.sql` (`cms.slugify`, `cms.resolve_type`, `cms.is_conflict_copy`) are the same rules. Change both, and the examples in both test files.
- `supabase/fixtures/jump-setup.sql` is SupaBase Jump's setup SQL, verbatim. Refresh it when SupaBase Jump changes its schema; do not edit it.

## Release

`npm version patch|minor|major` updates `manifest.json` and `versions.json`; pushing the tag (no `v` prefix) builds and drafts a GitHub release with `main.js`, `manifest.json` and `styles.css`.
