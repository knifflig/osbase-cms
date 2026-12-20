# Supabase CMS for Obsidian

Use an Obsidian vault as a CMS. You decide in the plugin settings what your site has (the website and its languages, pages, content bases such as posts, collections such as authors and categories, menus) and write notes in the matching folders; [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs the vault into your own Supabase project; one SQL script turns the synced notes into a content model that a (static) website reads with the public key.

```
Obsidian vault ──SupaBase Jump──▶ public.vault_files ──trigger──▶ cms.* ──▶ public.cms_* views ──▶ your site
 notes + plugin settings      └──▶ storage (attachments) ──────────── only what public notes use ──▶ your site
```

**Status: version 1, in development.** What works:

- **Content model from the settings**: `pages/` (nested with `up` or folder notes, a home page per language set in the settings, a folder per menu), content bases in `content/` (default `posts`; a folder with a start page of the same name is one multipage post, such as a book or a series), collections in `collections/` (default `authors` and `categories` with their own pages, and `media` notes). Add bases and collections, link properties from content to a collection, typed properties on collections; the defaults can't be deleted. The website (address, languages with title, description and home page, links, icon, cover), the titles of the listings per language and the menus are settings too; each menu (default `main` and `footer`) is generated from the pages in its folder `pages/<key>/` plus extra items.
- **Publishing**: drafts, scheduled and expiring notes, addresses per language (`/en/…`) with translations, redirects from old addresses and aliases, SEO fields, tags, reading time, excerpts.
- **Readers**: members-only notes (`access: members`) and a draft preview for the owner, for a website that signs readers in; one SQL function (`cms_resolve`) says what is at an address. The website API is versioned (`cms_api_version()`), pinned by a contract test, with generated TypeScript types in `supabase/types.ts`.
- **Media**: attachments stay in SupaBase Jump's private bucket; the files used by public notes can be downloaded (and resized, where image transformations run) with the public key. Alternative text, captions and credits from media notes.
- **Links**: wikilinks, embeds and markdown links resolved as Obsidian does, backlinks, prev/next and parent navigation, menus.
- **Problems** in one view (`cms_issues`) and in the plugin (**Check all content**). Only registered folders and properties are published; the rest stays private.
- **Troubleshooting**: a failed action shows one alert that says what to do; everything else goes to a Log tab in the right sidebar, with a status bar counter of new warnings; a debug mode (off by default) with log levels per target and area; log files per device in the plugin folder, synced and read into `cms_logs`; **Copy debug report** for bug reports.
- **Obsidian side**: a searchable settings tab, **New note in…**, **New multipage post in…** and chapter commands, property types, a Bases dashboard (`CMS.base`); the property names work with Pretty Properties, Front Matter Title, Breadcrumbs and Bases CMS, and multipage posts with Folder notes (all optional).

Not yet: a website starter, building blocks, roles. See [docs/architecture.md](docs/architecture.md).

## Requirements

- Obsidian 1.13.2 or newer.
- SupaBase Jump installed and set up (its database setup has been run and the vault syncs), with **Sync settings, themes and plugins** on: the database reads this plugin's settings from the synced `data.json`.

## Use

1. Install and enable this plugin (not yet in the community list; build it from this repository). On first start it creates `pages/`, `content/posts/`, `collections/authors/`, `collections/categories/`, `collections/media/`, the `_attachments` folders, the menu folders `pages/main/` and `pages/footer/` (with the draft pages Contact, Imprint and Privacy policy) and the home page `pages/home.md` (a draft).
2. Settings → Supabase CMS: fill in the website (address, home page, title per language), add content bases, collections, menus and menu items as you need them.
3. **Copy setup SQL**, paste it into the SQL editor of your Supabase project and run it. It is safe to run again after an update.
4. **Copy registration SQL** (`select cms.register_site('<vault id>');`) and run it too. It makes the vault a site; from then on a synced change of the settings reprocesses it.
5. Write notes with **New note in…** (or by hand, with the properties in [docs/schema.md](docs/schema.md)). A page or content note is public once it has `draft: false` and, for content, a `date` that has passed. **Create dashboard** adds a Bases overview.
6. Read the `public.cms_*` views from your site with the anon (publishable) key, and download media from storage with the same key.

**Copy removal SQL** gives you the script that deletes the content model again. Your synced notes are not touched by either script.

## Documentation

- [docs/architecture.md](docs/architecture.md): how it is built and why.
- [docs/schema.md](docs/schema.md): areas, settings, properties, issue codes and the database surface.
- [docs/user-guide](docs/user-guide): the user guide (a copy of the book in the development vault).
- [docs/development.md](docs/development.md): development environment, tests, rules.

## License

MIT. `supabase/fixtures/jump-setup.sql` is SupaBase Jump's setup SQL (MIT, © Brians Tjipto), used as a test fixture.
