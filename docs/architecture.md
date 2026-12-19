# Architecture

## Idea

A fusion of two kinds of projects:

- **Obsidian CMS builds** (vault-cms, vaultcms-presets, bases-cms, nextjs-obsidian-blog): notes with frontmatter are the content; the vault is the editor.
- **Supabase CMS builds** (supabase-cms-kit, supasheet, CMSaasStarter, supawald): content lives in Postgres and is read through the Data API with row level security.

The bridge between them already exists: [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs every file of a vault into `public.vault_files` (raw markdown in `content`, parsed frontmatter in `frontmatter jsonb`, tags in `tags text[]`) and attachments into the private bucket `vault-attachments`. This project adds the two missing parts: a fixed schema on the Obsidian side and a content model on the Supabase side.

```
Obsidian vault ──SupaBase Jump──▶ public.vault_files ──trigger──▶ cms.* tables ──▶ public.cms_* views ──▶ site (anon key)
      ▲
 Supabase CMS plugin: fixed property schema, "Copy setup SQL"
```

## Decisions

| Decision | Why |
|---|---|
| The content model is derived **in SQL**, by a trigger on `public.vault_files`. The plugin makes no network calls. | Notes edited on any device are processed, also where this plugin is not installed. No second sync, no credentials in this plugin. |
| **One setup script, one removal script**, never a chain of migrations. | It is pasted by hand, as SupaBase Jump's is. Everything derived from notes is dropped and rebuilt on every run, so an update is "run it again". Only `cms.sites` is kept. |
| Tables in a private schema **`cms`**, read access through **`public.cms_*` views**. | No dashboard step ("exposed schemas") for the user; the prefix keeps the views apart from the user's own objects. |
| Views are `security_invoker`; row level security on the tables decides. | The Supabase advisors flag owner-rights views; the rule "published or yours" lives in one place. |
| A **fixed** property schema (see [schema.md](schema.md)), flat scalars and simple lists only. | The reference Obsidian CMS projects map "roles" to arbitrary property names with heuristics; a fixed schema needs none. Flat, because SupaBase Jump's frontmatter parser keeps nothing else intact. |
| Identity of an entry is **site + type + slug**, not the file. | SupaBase Jump has no stable file id: a rename is a new row plus a tombstone of the old one. |
| Processing **never fails**. Every problem is a row in `cms.issues`. | The trigger runs inside the write of the note. An error would reject the sync of that note. |
| SupaBase Jump is used through **one adapter** (`src/jump.ts`) that reads two settings fields with guards. | It has no public API; this keeps the unsupported surface small and in one file. |
| Dashboards will be `.base` files, not an own view. | Obsidian Bases and the Bases CMS plugin already provide the views. |

## Parts

### Plugin (`src/`)

- `schema/properties.ts`: the fixed schema, single source.
- `schema/validate.ts`: slug, type and validation rules. The same rules exist in SQL; `tests/schema.test.ts` and `supabase/tests/010_rules.sql` check the same examples on both sides.
- `jump.ts`: the adapter to SupaBase Jump.
- `sql.ts`: `supabase/cms.sql` and `cms.down.sql`, bundled as text by esbuild. There is no second copy of the SQL.
- `settings.ts`, `main.ts`: content folder setting, the copy commands.

### Database (`supabase/`)

- `cms.sql`: schema `cms` with `sites`, `entries`, `issues`, `meta`; the rules as functions; `cms.process_file` (one synced file in, at most one entry out); `cms.reprocess` and `cms.register_site`; the trigger `cms_vault_files_sync`; policies; the views `public.cms_entries` and `public.cms_issues`.
- `cms.down.sql`: removes all of it.
- A file becomes an entry if it is a `.md` file below the site's content folder, not deleted, not a conflict copy, on platform `all`, and owned by the site's user.
- A rename arrives as "new row, then tombstone": the new note is first reported as `slug-taken`, and takes over the slug when the old row goes.

## Not built yet

In this order:

1. Links and embeds: `cms.links` with wikilinks and embeds resolved in SQL (exact path, then shortest path, as Obsidian does), `cms.assets`, and an anon read policy on the storage objects of published entries. The body stays Obsidian markdown; rendering it is the site's job.
2. Plugin: property types in `types.json`, commands for new posts and pages, validation in the editor, a `.base` dashboard.
3. Building blocks (heroes, cards) as fenced code blocks.
4. A website starter (Next.js).
