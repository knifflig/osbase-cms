# osbase-cms: instructions for coding agents

An Obsidian plugin (id `osbase-cms`) plus one SQL script that turn a vault synced by SupaBase Jump into a CMS. Read the Architecture docs first (an arc42 spec written with the write-docs skill; the docs are not in this repository: they will be published at https://knifflig.github.io/osbase-cms/, until then read them in the local synced vault, `vault/pages/Docs/Architecture/Architecture.md`): `Deployment view.md` has the environment, `Quality requirements.md` the tests, `Crosscutting concepts.md` the logging levels.

## Rules

- **Never commit or push without the owner's explicit OK.** Work on a feature branch, never on `main`.
- **One setup SQL, one removal SQL.** `supabase/cms.sql` and `supabase/cms.down.sql`. Never stack a second migration on top: change `cms.sql`, roll the old version back with the removal SQL, apply the corrected one.
- **Use what exists before writing code**: the upstream component first (the official sample plugin, `obsidian-launcher`, Obsidian's own APIs and Bases, Supabase's image and pgTAP), pinned to a version; own code only for what none covers, with a header comment saying what was checked.
- **Every fix gets a test that fails without it** (vitest unit or integration with the fixtures in `tests/fixtures.ts`, e2e in `tests/e2e`, pgTAP in `supabase/tests`, or a script test in `scripts/tests`). Coverage below the thresholds in `vitest.config.ts` fails `npm test`.
- **No secrets in the repository or in output.** Credentials come from `.env` (gitignored) or the environment; scripts never print them.
- **Layers** (Architecture → Building block view): `src/core` is pure (no `obsidian`, nothing from the other folders); Obsidian's vault calls and unofficial APIs only in `src/adapters`; use cases in `src/features`; UI in `src/ui`. ESLint enforces the core rule.
- **Errors**: a known source gets a type in `src/core/errors.ts` (code, context, cause, a user message that says what to do); adapters throw them; commands, modals and settings buttons run through `runAction` (`src/ui/action.ts`), the only place that reports errors. No bare `catch {}`, no floating promises.
- **Logging**: `logger(area)` from `src/log/logger.ts` with the levels in Architecture → Crosscutting concepts; never `console`, never a secret in a message or property.
- SupaBase Jump has no public API: touch it only in `src/adapters/jump.ts` (plugin) and through `public.vault_files` (SQL). Never alter its tables.
- The slug, conflict-copy, link and value rules exist twice, in `src/core/rules` / `src/core/schema/validate.ts` and in `supabase/cms.sql`; so do `locate` (`src/core/location/locate.ts`: which folder makes a note a page, content or collection entry) and the settings defaults and normalising (`src/core/settings`, `supabase/fixtures/settings.json`, `supabase/fixtures/logging-cases.json`). Change both together.
- The CMS settings are the plugin's `data.json`. The database reads them from `public.vault_files` (SupaBase Jump's "Sync settings, themes and plugins"); no settings live in notes.
- Only registered folders, properties and collection entries are processed: anything else is ignored (the plugin hints `not-processed` / `not-registered`, the database reports `unknown-entry` and `bad-value`).
- `cms.process_file` and `cms.rebuild` must never raise; problems become rows in `cms.issues`.
- Links are resolved in SQL (`cms.rebuild`) and, in the plugin, only through Obsidian's `metadataCache`. No second resolver.
- The read policy `"CMS: media of published content"` on `storage.objects` is ours: `cms.sql` creates it, `cms.down.sql` drops it. Never touch SupaBase Jump's own storage policy.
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
bash scripts/tests/test-setup.sh
```

## Project website

- `docs/` is the project website: this site's own copy of the obase-cms-starter template, kept as a git subtree, with its own `AGENTS.md`, `PRODUCT.md` and `DESIGN.md` (the oBase CMS brand). Change it here freely; take template updates with `git subtree pull --prefix=docs https://github.com/knifflig/obase-cms-starter.git main --squash` (a three-way merge that keeps this site's changes). Keep the brand in the tokens of `docs/app/globals.css` first, so pulls conflict little. Never change the template's own repository for this site. `.github/workflows/docs.yml` builds it from Supabase and publishes it on GitHub Pages; the job `docs` in `checks.yml` runs its checks.

## Development vault and database

- `./vault` is the CMS of osBase CMS's own website: the docs are its pages (`pages/home.md`, `pages/Start/`, `pages/Docs/<Section>/`), the updates its posts (`content/posts`, at `/updates`). It is gitignored: a local copy that SupaBase Jump syncs from the development Supabase, where the docs live. Never commit it.
- `./mockups` is a second vault, also gitignored and synced: Crumb & Co, a complete example bakery site that shows every feature, for the user tour, the README and every docs screenshot (take screenshots there, never in `./vault`). No CSS snippets in it: it shows what users get. Its photos are free-licensed, with photographer and licence in each media note. It syncs as Jump vault `crumb-and-co`, registered as site `crumb`. Its seed is the orphan branch `mockups` (used only to create that Jump vault from scratch); scripts and helpers on this branch never read it, they work on the synced copy.
- `scripts/setup.sh` sets up `./vault` (real Obsidian with SupaBase Jump and this plugin, filled and synced from the development Supabase). Control it with `node scripts/dev-vault.mjs status|sync|eval` and `scripts/obsidian`; prefix `DEV_VAULT=mockups` for `./mockups` (its own Obsidian instance, DevTools port 9334).
- The development Supabase is the `obsidian` Coder workspace of the owner's cluster, reached through the ZeheGBR MCP connector (`supabase_*` tools; check `supabase_get_project_url` first: it must be the `obsidian` workspace). It is for development only: data there may be created and deleted freely.
