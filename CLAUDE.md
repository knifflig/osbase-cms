# osbase-cms: instructions for coding agents

An Obsidian plugin (id `osbase-cms`) plus one SQL script that turn a vault synced by SupaBase Jump into a CMS. Read the Architecture docs first (an arc42 spec written with the write-docs skill; the docs are not in this repository: they will be published at https://knifflig.github.io/osbase-cms/, until then read them in the website's content vault, `vault/pages/Docs/Architecture/Architecture.md`, when you have a copy): `Deployment view.md` has the environment, `Quality requirements.md` the tests, `Crosscutting concepts.md` the logging levels.

## Rules

- **Never commit or push without the owner's explicit OK.** Work on a feature branch, never on `main`.
- **One full setup SQL per schema version, one removal SQL.** `supabase/versions/cms.vN.sql` and `supabase/cms.down.sql`. A released version never changes (`supabase/versions/SHA256SUMS`, checked by `npm test`); the next one starts as a full copy of the last and is edited until its release. The latest is the only one the plugin ships (`src/core/sql/bundle.ts`): it sets up a new database and updates every released version (4 and later) in place, and may run again. Derived objects are dropped and rebuilt; kept tables (`cms.sites`, `cms.route_history`, `cms.logs`, `cms.notes`, `cms.revisions`, `cms.shares`) change only through statements that may run again. `cms.down.sql` removes any version. `npm run test:db` updates each released version to the latest.
- **Use what exists before writing code**: the upstream component first (the official sample plugin, `obsidian-launcher`, Obsidian's own APIs and Bases, Supabase's image and pgTAP), pinned to a version; own code only for what none covers, with a header comment saying what was checked.
- **Every fix gets a test that fails without it** (vitest unit or integration with the fixtures in `tests/fixtures.ts`, e2e in `tests/e2e`, pgTAP in `supabase/tests`, or a script test in `scripts/tests`). Coverage below the thresholds in `vitest.config.ts` fails `npm test`.
- **No secrets in the repository or in output.** Credentials come from `.env` (gitignored) or the environment; scripts never print them.
- **Layers** (Architecture → Building block view): `src/core` is pure (no `obsidian`, nothing from the other folders); Obsidian's vault calls and unofficial APIs only in `src/adapters`; use cases in `src/features`; UI in `src/ui`. ESLint enforces the core rule.
- **Errors**: a known source gets a type in `src/core/errors.ts` (code, context, cause, a user message that says what to do); adapters throw them; commands, modals and settings buttons run through `runAction` (`src/ui/action.ts`), the only place that reports errors. No bare `catch {}`, no floating promises.
- **Logging**: `logger(area)` from `src/log/logger.ts` with the levels in Architecture → Crosscutting concepts; never `console`, never a secret in a message or property.
- SupaBase Jump has no public API: touch it only in `src/adapters/jump.ts` (plugin) and through `public.vault_files` (SQL). Never alter its tables.
- The slug, conflict-copy, link and value rules exist twice, in `src/core/rules` / `src/core/schema/validate.ts` and in the latest `supabase/versions/cms.vN.sql`; so do `locate` (`src/core/location/locate.ts`: which folder makes a note a page, content or collection entry) and the settings defaults and normalising (`src/core/settings`, `supabase/fixtures/settings.json`, `supabase/fixtures/logging-cases.json`). Change both together.
- The CMS settings are the plugin's `data.json`. The database reads them from `public.vault_files` (SupaBase Jump's "Sync settings, themes and plugins"); no settings live in notes.
- Only registered folders, properties and collection entries are processed: anything else is ignored (the plugin hints `not-processed` / `not-registered`, the database reports `unknown-entry` and `bad-value`).
- `cms.process_file` and `cms.rebuild` must never raise; problems become rows in `cms.issues`.
- Links are resolved in SQL (`cms.rebuild`) and, in the plugin, only through Obsidian's `metadataCache`. No second resolver.
- The read policy `"CMS: media of published content"` on `storage.objects` is ours: the setup SQL creates it, `cms.down.sql` drops it. Never touch SupaBase Jump's own storage policy.
- Property names shared with Pretty Properties and Front Matter Title keep those plugins' meaning (Architecture → Crosscutting concepts). Features and their complementary plugins are listed once, in `src/core/features.ts`; a mandatory feature never requires a plugin.

## Checks before you say it works

```bash
npm run lint && npm run build && npm test
```

```bash
npm run test:e2e
```

```bash
npm run test:db
```

```bash
bash scripts/tests/test-env.sh && bash scripts/tests/test-setup.sh && bash scripts/tests/test-session.sh && bash scripts/tests/test-dev-vault.sh
```

```bash
bash scripts/release-check.sh
```

## Development environment

- **Three scripts, one session per checkout.** `scripts/setup.sh` sets up the machine (a Claude Code cloud sandbox, a developer's machine or a Coder workspace: dependencies, build, Obsidian's libraries, the pinned Coder CLI that `scripts/coder` runs, the stack's database once) and ends with `scripts/session.sh`. `session.sh` sets up one branch's session in one checkout (several per machine, one per worktree: `scripts/session.sh --dir ../wt --branch feature/x`). `scripts/cleanup.sh` removes exactly that session again (the SessionEnd hook runs it). All three are idempotent; options and state are in the head of each script and in `.setup-state/session.json`.
- **A session** has its own Crumb & Co vault in `./mockups`, seeded from the pinned commit `MOCKUPS_REF` of the orphan branch `mockups` (change the pin in `scripts/devstack.conf` on purpose to take a new seed), with SupaBase Jump, BRAT and this plugin built from source; its own Jump vault id and CMS site `crumb-<session id>`; its own Obsidian on its own DevTools port; and its own web app: its Crumb & Co site in the web app (`./webapp`, the build `webapp/dist` with a `config.json` for site `crumb-<session id>`), served in the stack's Coder workspace on its own port (`https://<port>--main--<workspace>--<owner>.coder.zehe-gbr.de`; `scripts/lib/webapp.sh`, none on a production stack). It is the place for tests and reviews. A rerun keeps a running web app whose build is unchanged; `scripts/session.sh --redeploy` deploys it again. Control the vault with `node scripts/dev-vault.mjs status|sync|eval` and `scripts/obsidian` (both default to this checkout's session). Crumb & Co shows every feature for the user tour, the README and every docs screenshot; no CSS snippets in it; its photos are free-licensed, with photographer and licence in each media note. Bring changes back to the `mockups` branch only when they should become the new seed.
- **Stacks.** A stack is a Coder workspace plus the names of the variables that hold its credentials (`scripts/devstack.conf`). The default is `osbase-cms-dev`; a session picks another with `--stack NAME` (e.g. to run another version of the setup SQL) and keeps it for its life. Credentials are read from the environment first, then from Coder account secrets, then from `.env.local` (`.env.example` lists the names). `session.sh --apply-sql --yes` applies this checkout's latest setup SQL to its stack, for every session on it.
- **The stack `obsidian` is PRODUCTION.** It is a production environment where several vaults are stored. Unless the owner explicitly states otherwise, the only vault of interest there is the docs (SupaBase Jump vault `758ee6a051e2`). The docs are the live environment of the osBase CMS documentation, never a testing ground or anything like it. The docs vault therefore always gets its plugin from the Obsidian community plugin registry, or a version draft through BRAT for previews, never directly from this source code. `scripts/devstack.conf` says the same, and loading the stack prints it.
- **The web app** (the website the plugin shows and users host) lives on the orphan branch `webapp`, with its own version, `CHANGELOG.md`, `CLAUDE.md`, checks and workflows. `main` holds only the pinned web app: `pkg/webapp/webapp.json` (`{ "version", "sha256" }`) and `pkg/webapp/status.css`, both written by `npm run webapp:pin <version>` (`--zip FILE` for a local zip), never by hand. A checkout's `./webapp` (gitignored) is a worktree of origin's `webapp` (or the local branch, or a link to `WEBAPP_DIR`), made by `scripts/setup.sh` / `session.sh` (`scripts/lib/deps.sh`); edit the web app there and commit it to its branch. A development build (`npm run build:dev`) serves `webapp/dist`; the release build (`npm run build`) downloads the pinned `website-<v>.zip` from the release `webapp-<version>`.
- **Which plugin uses which web app** (`webappAllowed`, `src/core/website/webapp.ts`): a released plugin `x.y.z` only released web apps `webapp-<v>`; a plugin prerelease `x.y.z-pre.n` also web app prereleases `webapp-<v>-pre.<n>` (the web app has its own version line); a development build the local `./webapp`. A custom app keeps 1.1.0's contract: `website-<plugin version>.zip` of its repository's release `<plugin version>`.
- **Releases.** Development loads the plugin from source. A push to `main` publishes the prerelease `<version>-pre.<n>` (`.github/workflows/release.yml`; the version is `manifest.json`'s, the run fails once it is released). **Promote plugin** (`promote-plugin.yml`, by hand) makes the release `<version>` from a prerelease: it needs a dated `## [<version>] - YYYY-MM-DD` in `CHANGELOG.md`, a released pinned web app and a byte-identical rebuild of `main.js`. A push to `webapp` publishes `webapp-<v>-pre.<n>`; **Promote web app** (`promote-webapp.yml`, on `main`) makes `webapp-<v>`. Tags start no build. `scripts/release-check.sh` simulates a prerelease (`--release`: the release) locally and installs it through BRAT in a throwaway vault, with the pinned web app's download (`WEBAPP_ZIP=<file>` before its release exists). Never push, tag or run a release workflow without the owner's OK.
- The default stack's Supabase (`osbase-cms-dev`) is reached through the ZeheGBR MCP connector (`supabase_*` tools; check `supabase_get_project_url` first: it must be the stack's workspace). It is for development only: data there may be created and deleted freely. This never holds for the production stack `obsidian`.
- The published docs at https://knifflig.github.io/osbase-cms are published from the web app (branch `webapp`, or the ref the run names) by the workflow **Website** (`.github/workflows/pages.yml`, on `main`, run by hand) into the orphan branch `gh-pages`, which GitHub Pages serves. Until its first run there, the last static build of the old website app (the former `docs/`, removed) stays online. Publishing reads the docs anonymously and writes nothing to the stack.
- `./vault` (the project website's own content) is not part of the development environment; no script touches it. Never commit it.
