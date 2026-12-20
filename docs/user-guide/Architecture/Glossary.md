---
title: Glossary
description: The terms the architecture pages of SupaBase CMS use, each with a short definition and where it lives in the code.
draft: false
order: 12
---
This page defines the terms used across the architecture pages. Where a term has a home in the code, the file or SQL object is named.

| Term | Meaning |
|---|---|
| Adapter | Code in `src/adapters` that touches the vault or an unofficial API and turns its exceptions into `CmsError`s. |
| Address | The path of a published entry or listing on the website, such as `/en/posts/hello`. Called `path` in the views. |
| Alert | An Obsidian notice shown to the user: a failed action's `userMessage` or a confirmation. Not a log record. |
| Anon key | Supabase's anon (publishable) key. A website reads the API with it; signed out, it reads as anyone. |
| Area | One of the three kinds of folders: pages, content, collections. |
| Attachments folder | The folder inside the pages folder, a content base, a collection or (optionally) a multipage post where its notes' new attachments go, default `_attachments`. Notes in it are not processed (`src/core/location/folders.ts`). |
| Autodiscover | The button on a menu item that fills its sub-items from the folder of its target note (`src/core/menus.ts`, `src/features/structure/menus.ts`). |
| Autosetup | Creates what the settings name and the vault lacks: folders, attachments folders, home pages, the footer pages (`autosetup` in `src/features/structure/manage.ts`). On a complementary plugin's row: that plugin's script in `src/features/setup/plugins.ts`. |
| Collection | A registered folder `collections/<collection>/` of entries that pages and content link to, such as `authors`. |
| Complementary plugin | A community plugin that adds to a feature: Pretty Properties, Front Matter Title, Bases CMS, Folder notes (`src/core/features.ts`). |
| configurePlugin | Changes another plugin's settings through its own `loadData`/`saveData` and reloads it (`src/adapters/internals.ts`). |
| Conflict copy | A file SupaBase Jump names `<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md`. Never processed. |
| Content base | A registered folder `content/<base>/` with its own address prefix, such as `posts`. |
| Contract test | `supabase/tests/050_contract.sql`: pins the website API to its version. |
| Core | `src/core`: pure TypeScript, the mirror of `cms.sql`, without `obsidian`. |
| Dashboard | `CMS.base` at the vault root, an Obsidian Bases file. |
| Database owner | The Postgres role that runs `cms.sql` and the functions `cms.register_site` and `cms.reprocess` in the SQL editor. |
| Debug mode | The setting `logging.debug`. Off: only warnings and errors reach the log file and the Log tab, nothing to the console. On: `logging.levels` and `logging.areas` apply. |
| Default | A language, menu, base, collection or property every vault has, which cannot be deleted or renamed. |
| Editor | A reader for whom `cms.can_edit(site)` is true. Today: the vault owner. |
| Entry | One processed note: a row in `cms.entries`. In the plugin, "entry" also means a note of a collection. |
| Error boundary | `runAction` in `src/ui/action.ts`, the one place that reports errors. |
| Feature | A unit of what the CMS does, mandatory or optional (`src/core/features.ts`). |
| Folder note | A note named exactly like its folder, such as `pages/Guide/Guide.md`. |
| Issue | A problem found while processing: a row in `cms.issues`, shown to editors in `cms_issues`. The user pages call it a problem ([[Problem codes]]). |
| Link property | A registered property of pages or a content base that links to entries of one collection. |
| Listing | The list page of a content base or public collection, per language. |
| Log tab | The plugin's view in Obsidian's right sidebar that shows log records, with a status bar counter. |
| Media note | An entry of the `media` collection that describes one attachment: alternative text, caption, credit, size. |
| Member | A reader for whom `cms.is_member(site)` is true. Today: every signed-in user who is not an anonymous sign-in, and the editors. |
| Menu item | An entry of a menu in the settings (`menus[].items[]`): a target (a note's vault path or link, a listing or a URL), a label, a language and its sub-items. Its place in the list is its order. In `cms_menus`, `depth` 0. |
| Multipage post | With Multipage content on, a folder in a content base with a folder note: one post of several pages. |
| Note kind | `page`, `content`, `entry` or `media`: which built-in properties a note has (`NoteKind` in `src/core/schema/properties.ts`). |
| Public | Published with `access: public`. |
| Published | Not a draft, `date` passed, `expires` not passed, and an address for notes with their own page. |
| Registered | Named in the settings: a content base, collection, link property or typed property. Only registered things are processed. |
| Route | In `cms.entries` and `cms.route_history`, the column `route` holds an entry's whole address. In the settings, the `route` of a content base or collection is only the first address segment, such as `posts`. |
| Section | In a multipage post, a subfolder with its own folder note. |
| Sink | A LogTape target: file, view (the Log tab), console, memory. |
| Site | A synced vault registered with `cms.register_site`: a row in `cms.sites`. Its key is the `site` column of every view. |
| Slug | The last segment of an address, made from the file name or the `slug` property. |
| Start page | The folder note of a multipage post. Its address is the post's address, given as `post` in `cms_entries`. |
| Status | The dashboard's formula `status`: Draft, Scheduled, Expired or Published, from the note's own properties (`src/core/dashboard/base.ts`). |
| Sub-item | An entry below a menu item (`items[].items[]`), one level deep, with a target and a label. In `cms_menus`, `depth` 1 and `parent` = its item's `position`. |
| Tombstone | The row SupaBase Jump marks `deleted` for the old path when a file is renamed or deleted. |
| Typed property | A registered property of a collection with an Obsidian property type. |
| Vault owner | The Supabase user who owns the synced vault's rows in `public.vault_files`. Today the only editor. |
| Website API | The `public.cms_*` views and the functions `cms_resolve` and `cms_api_version`, versioned as `MAJOR.MINOR`. |
| Writer | A person who writes notes in the vault. Usually the vault owner. |
