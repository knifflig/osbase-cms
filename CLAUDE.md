# obsidian-supabase-cms: instructions for coding agents

An Obsidian plugin (id `supabase-cms`) plus one SQL script that turn a vault synced by SupaBase Jump into a CMS. Read `docs/architecture.md` first; `docs/development.md` has the environment and the tests.

## Rules

- **Never commit or push without the owner's explicit OK.** Work on a feature branch, never on `main`.
- **One setup SQL, one removal SQL.** `supabase/cms.sql` and `supabase/cms.down.sql`. Never stack a second migration on top: change `cms.sql`, roll the old version back with the removal SQL, apply the corrected one.
- **Use what exists before writing code**: the upstream component first (the official sample plugin, `obsidian-launcher`, Obsidian's own APIs and Bases, Supabase's image and pgTAP), pinned to a version; own code only for what none covers, with a header comment saying what was checked.
- **Every fix gets a test that fails without it** (vitest, pgTAP in `supabase/tests`, or a script test in `scripts/tests`).
- **No secrets in the repository or in output.** Credentials come from `.env` (gitignored) or the environment; scripts never print them.
- SupaBase Jump has no public API: touch it only in `src/jump.ts` (plugin) and through `public.vault_files` (SQL). Never alter its tables.
- The slug, type and conflict-copy rules exist twice, in `src/schema/validate.ts` and in `supabase/cms.sql`. Change both together.
- `cms.process_file` must never raise; problems become rows in `cms.issues`.

## Checks before you say it works

```bash
npm run lint && npm run build && npm test
```

```bash
npm run test:db
```

```bash
bash scripts/tests/test-setup.sh
```

## Development vault and database

- `scripts/setup.sh` sets up `./vault` (real Obsidian with SupaBase Jump and this plugin, synced with the development Supabase). Control it with `node scripts/dev-vault.mjs status|sync|eval` and `scripts/obsidian`.
- The development Supabase is the `obsidian` Coder workspace of the owner's cluster, reached through the ZeheGBR MCP connector (`supabase_*` tools; check `supabase_get_project_url` first: it must be the `obsidian` workspace). It is for development only: data there may be created and deleted freely.
