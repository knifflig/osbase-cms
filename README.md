# Supabase CMS for Obsidian

Use an Obsidian vault as a CMS. You write notes with a small, fixed set of properties; [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs the vault into your own Supabase project; one SQL script turns the synced notes into a content model that a (static) website reads with the public key.

```
Obsidian vault ──SupaBase Jump──▶ public.vault_files ──trigger──▶ cms.entries ──▶ public.cms_entries ──▶ your site
```

**Status: early development.** What works today: the property schema, the database setup and removal SQL (entries for posts and pages, drafts, publish dates, slugs, problem reports), and the settings to copy that SQL. Not yet: resolved links and embeds, published attachments, note templates, a dashboard, a website starter. See [docs/architecture.md](docs/architecture.md).

## Requirements

- Obsidian 1.13.2 or newer.
- SupaBase Jump installed and set up (its database setup has been run and the vault syncs).

## Use

1. Install and enable this plugin (not yet in the community list; build it from this repository).
2. Settings → Supabase CMS → **Copy setup SQL**, paste it into the SQL editor of your Supabase project and run it. It is safe to run again after an update.
3. **Copy registration SQL** and run it too. It makes the vault a site, with the content folder from the settings (default `content`).
4. Write notes in `content/posts` and `content/pages` with the properties in [docs/schema.md](docs/schema.md). A note is public once it has `draft: false` and a `date` that has passed.
5. Read `public.cms_entries` from your site with the anon (publishable) key.

**Copy removal SQL** gives you the script that deletes the content model again. Your synced notes are not touched by either script.

## Documentation

- [docs/architecture.md](docs/architecture.md): how it is built and why.
- [docs/schema.md](docs/schema.md): the note properties and the database surface.
- [docs/development.md](docs/development.md): development environment, tests, rules.

## License

MIT. `supabase/fixtures/jump-setup.sql` is SupaBase Jump's setup SQL (MIT, © Brians Tjipto), used as a test fixture.
