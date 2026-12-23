# Checks and issue codes

Source: `src/core/schema/validate.ts` (`validateNote`, rules of one note), `src/features/check/check.ts` (links with
Obsidian's resolver), the setup SQL (`supabase/versions/cms.vN.sql`, `cms.process_file`: issues of one note, scope `note`;
`cms.rebuild`: issues across notes and settings, scope `site`).

## Where problems show

- **Check this note** (command): the open note. **Check all content**: every note in the pages, content
  and collections folders (attachments folders excluded, also those of multipage posts), sorted by path. Both open a window listing
  `path — message (code)`; a click opens the note. "No problems found." when clean. The window reminds
  that some problems only the database finds.
- **`cms_issues`** (view, only for editors: the signed-in owner of the vault, not the anon key): `site, path, scope, code,
  message` for every synced note, refreshed on every sync. The database never rejects a note; every
  problem becomes a row here.

A problem never stops other notes from publishing. Most leave something out (a link, a value) and say so.

## Issue codes

| Code | Found by | Cause | Fix |
|---|---|---|---|
| `not-processed` | plugin | The note is not in the pages folder, a registered content base or a collection (e.g. an unregistered folder under `content/`, or the vault root). | Move it, or register its folder in the settings. |
| `not-registered` | plugin | A property that is neither built in for this kind of note nor registered for its area (e.g. `up` on a content note: content nests by folder). | Register it (link property or collection property), or remove it. |
| `no-settings` | database | The settings file is not synced or not valid JSON; nothing is processed. | Turn on SupaBase Jump's **Sync settings, themes and plugins**; change any setting to save the file again. |
| `missing-title` | both | No `title` (media notes need none). The file name is used. | Add `title`. |
| `title-length` | both | Page or content `metaTitle`, else `title`, else the file name, over 60 characters. | Shorten it, or set a shorter `metaTitle`. |
| `missing-description` | both | Page or content note without `description`. | Add one. |
| `description-length` | both | `description` not 50–160 characters. | Rewrite to that length. |
| `missing-date` | both | Content note without `date`; it is never public. | Add `date`. |
| `bad-date` | both | `date` or `expires` not `YYYY-MM-DD[THH:MM[:SS]]`. | Use that form. |
| `bad-slug` | both / database | `slug` with other characters than `a-z`, `0-9`, single hyphens (both; the database normalises it); or no slug can be made from the file name (database only; the note is dropped). | Fix `slug` or set one. |
| `bad-value` | both | A collection's typed property with a value of the wrong type (left out), or `access` other than `public`/`members` (read as `members`). | Use the property's type; write `access: public` or `access: members`. |
| `missing-alt` | both | An embedded image, `cover` or `banner` without alt text, and no media note with `alt` for the file. | `![[file|alt]]`, `coverAlt`/`bannerAlt`, or a media note. |
| `broken-link` | both | A link (text, `up`, `next`, `prev`, `same`, `translationOf`, a menu item or sub-item, a language's **Home page**) to a note that does not exist. | Fix the link or create the note. |
| `missing-media` | both | An embed, `cover`, `banner`, `ogImage`, image `icon`, media note `file`, or the site's favicon, logo or cover pointing to a missing file; or one of these properties (not an embed) pointing to a note instead of an attachment. | Fix the link or add the file. |
| `unknown-entry` | both | A link property's value that is not a note of its collection; left out. | Link an entry of that collection (create it first), or register the property for the right collection. |
| `missing-home` | database | The main language has no **Home page** set. | Set Website → Home page to a page's vault path, e.g. `pages/home.md`. |
| `bad-home` | database | A language's **Home page** names a note that is not a page in that language; the main language's home page is used. | Link a page in the pages folder with that `lang` (e.g. `pages/home.de.md`, `lang: de`). |
| `ambiguous-link` | database | Several files have the linked name and none is the exact path or in the note's folder. | Rename one, or write the path. |
| `path-taken` | database | Another note has the same address; this one gets none. | Change `slug` or the file name. |
| `up-cycle` | database | `up` leads in a circle; those notes get no address. | Fix `up`. |
| `multipage-off` | both | `next`, `prev` or `same` is set while the feature Multipage content is off; it is ignored. | Turn on Multipage content (Settings → Features; needs Folder notes enabled), or remove the property. |
| `missing-start-page` | both | With Multipage content on, a note in a subfolder of a content base whose folder has no start page (`<folder>/<folder>.md`); it gets no address. | Add the start page named exactly like the folder (**New multipage post in…** creates both), or move the note into the base folder. |
| `bad-log` | database | Lines of a plugin log file (`.obsidian/plugins/osbase-cms/logs/…`) that are not log records; they are left out of `cms_logs`. The `path` is the log file. | None needed; it goes away when the file is deleted after **Keep log files** days. Report it if it repeats. |
| `error` | database | An unexpected error while processing; message is the database error. | Report it as a bug. |

The plugin checks notes only; links in the settings (menu items and sub-items, the home pages, the
site's favicon, logo and cover) are checked by the database alone. Their issues have the settings
file as `path` (`.obsidian/plugins/osbase-cms/data.json`) and messages like
`Menu header, item 4.3: "pages/Nope.md" does not exist.` (item 4, sub-item 3),
`Home page (de): "pages/home.de.md" does not exist.` or `Site logo: "pages/Logo.md" is a note, not an attachment.`

## The gate after changing notes

1. **Check all content** shows no problem in the notes you changed.
2. Sync (SupaBase Jump **Sync now**; in the dev vault `node scripts/dev-vault.mjs sync`).
3. `select * from public.cms_issues where path like '<folder>/%';` returns nothing for those notes.
   (Run it as the owner or with the SQL editor; the anon key cannot read `cms_issues`.)
4. `cms_entries` lists the notes with the expected `path`, `parent`, `position`, `prev`, `next`.
