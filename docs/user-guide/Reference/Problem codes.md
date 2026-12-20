---
title: Problem codes
description: "Every problem code that the Check commands and the database report: its cause, what happens to the note, and how to fix it."
draft: false
order: 5
---
Every problem SupaBase CMS finds has a code. This page lists each code with its cause, its effect on the site and its fix.

## Where problems appear

| Where | Shows | Codes |
|---|---|---|
| **Check this note** and **Check all content** in Obsidian, before a sync | `<path> — <message> (<code>)` in a window | Codes marked "Check" or "both" below. |
| The view `cms_issues` in the database, after a sync | `path`, `scope`, `code`, `message` | Codes marked "database" or "both" below. Only the signed-in owner of the site can read it; see [[Database views]]. |

`scope` in `cms_issues` says where a problem comes from:

- `note`: from the note alone. Updated each time the note syncs.
- `site`: from the note together with the other notes and the settings (links, addresses). Updated after every sync.

The database never rejects a note. A problem leaves something out (a value, a link, an address) and the rest of the site publishes as usual.

## Problems in one note

| Code | Found by | Cause | Effect | Fix |
|---|---|---|---|---|
| `not-processed` | Check | The note is not in the pages folder, the folder of a registered content base or the folder of a registered collection, or it is in an attachments folder (of the pages, a content base, a collection or a multipage post). | Not part of the site. | Move the note, or register its folder in the settings. See [[Folders and settings]]. |
| `not-registered` | Check | A property that is neither built in for this kind of note nor registered for its area or collection. This includes `up` on a content note: content nests by folder. | The property is not published. | Register it as a link property or collection property, or remove it. Content nests by folder, not with `up` ([[Write a multipage book]]). See [[Properties]]. |
| `missing-title` | both | No `title`. Not reported on media notes. | The file name is the title. | Add a `title`. |
| `title-length` | both | On a page or content note, `metaTitle`, else `title`, else the file name, is longer than 60 characters. | None; the note is published. | Shorten the title, or set a shorter `metaTitle`. |
| `missing-description` | both | A page or content note has no `description`. | None; the note is published. | Add a `description` of 50 to 160 characters. |
| `description-length` | both | The `description` of a page or content note is shorter than 50 or longer than 160 characters. | None; the note is published. | Shorten or extend it. |
| `missing-date` | both | A content note has no `date`. | The note is never public. | Add a `date`. |
| `bad-date` | both | `date`, `updated` or `expires` is not `YYYY-MM-DD`, optionally with a time. The message names the property. | The value counts as empty. A content note with a bad `date` is not public. | Write e.g. `2026-12-19` or `2026-12-19T09:00`. |
| `bad-slug` | both | `slug` has characters other than `a-z`, `0-9` and single hyphens. | The database turns it into a valid slug and uses that. | Write the slug in lower case with hyphens, e.g. `feed-your-starter`. |
| `bad-slug` | database | No `slug`, and no slug can be made from the file name (it has no letters or digits). | The note is left out. | Set `slug`, or rename the file. |
| `bad-value` | both | A typed property of a collection has a value of the wrong type. | The value is left out of the entry's `data`. | Use the property's type; see [[Properties]]. |
| `bad-value` | both | `access` is neither `public` nor `members`. The message is `access must be public or members; the note is treated as members only.` | Only members can read the note: readers signed in with an account of their own. | Write `access: public` or `access: members`, or remove the property. |
| `multipage-off` | both | `next`, `prev` or `same` is set on a page, content note or entry while the feature **Multipage content** is off. The message names the property, e.g. `next needs the feature Multipage content (Settings → Features); it is ignored.` | The property is ignored. | Turn on Multipage content (Settings → SupaBase CMS → **Features**; it needs the plugin Folder notes enabled), or remove the property. See [[Folders and settings]]. |
| `error` | database | The database could not process the note. The message is the database error. | The note may be missing or out of date. | Sync the note again. If the problem stays, report the message as a bug on [GitHub](https://github.com/knifflig/obsidian-supabase-cms/issues). |

## Problems across notes

| Code | Found by | Cause | Effect | Fix |
|---|---|---|---|---|
| `missing-alt` | both | An embedded image, `cover` or `banner` has no alternative text: no text after a pipe in the embed or link, no `coverAlt` or `bannerAlt`, and no media note with an `alt` for the file. | The image is published without alternative text. | Add the text in one of those places (example below). |
| `broken-link` | both | A link leads to no note: in the text, or in `up`, `next`, `prev`, `same` or `translationOf`. A plain link to a missing file counts here too. | The link has no target. In `cms_links` its `path` is empty. | Correct the link, or create the note. |
| `missing-media` | both | An embedded file, `cover`, `banner`, `ogImage`, an image `icon` or a media note's `file` leads to no file; or one of these properties leads to a note instead of an attachment. | The image or file is missing on the site. | Correct the link, or add the file to the vault. |
| `unknown-entry` | both | A value of a link property is not a note in the folder of its collection: plain text, a note elsewhere, or a missing note. | The value is left out. | Link an entry of that collection (create it first), or point the property to the right collection in the settings. |
| `ambiguous-link` | database | A link names a file that exists several times, and none of them is at the exact path or in the note's own folder. | The file with the shortest path is used. | Write the path in the link, e.g. `[[categories/Bread]]`, or give the files different names. |
| `path-taken` | database | Another note has the same address. A published note wins over a draft. If both are published, or both are drafts, the file created earlier wins. | This note has no address and is not public. | Change `slug`, the file name, or the parent. |
| `up-cycle` | database | `up` links lead in a circle. | Every note in the circle, and every note below it, has no address and is not public. | Remove or correct one `up` link in the circle. |
| `missing-start-page` | both | With **Multipage content** on, a note is in a subfolder of a content base, and that post folder has no start page: no note named exactly like the folder, such as `content/posts/Sourdough basics/Sourdough basics.md`. | The note has no address and is not public. | Add the start page, named exactly like the folder (**New multipage post in…** creates folder and start page together), or move the note into the base folder. See [[Folders and settings]]. |

An image embed with alternative text:

```markdown
![[starter-jar.png|A glass jar of bubbly sourdough starter]]
```

## Problems in the settings

The database also checks the settings file. These problems have `scope` `site` and, unless the table says otherwise, the path of the settings file, `.obsidian/plugins/supabase-cms/data.json`. The Check commands do not look at the settings.

| Code | Cause | Effect | Fix |
|---|---|---|---|
| `no-settings` | The settings file is not in the database, or it is not valid JSON. If it is missing, the path is empty. | No note is processed. | In SupaBase Jump, switch on **Sync settings, themes and plugins** and let it sync. If the file is not valid JSON, change any setting of the plugin to save it again. |
| `broken-link` | A menu item's or sub-item's target does not exist, for example after the note was deleted or renamed outside Obsidian. The message names the menu and the item's number in **Items**, with the sub-item's number after a dot, e.g. `Menu header, item 4.3: "pages/Nope.md" does not exist.` | The item or sub-item is left out of the menu; an item takes its sub-items with it. | Correct the **Target** under **Pages → Menus**. |
| `broken-link` | A language's **Home page** names a note that does not exist, e.g. `Home page (de): "pages/home.de.md" does not exist.` | The language has no home page of its own and uses the main language's. For the main language: the site has no home page at all. | Create the note, or correct **Home page** under **Website → Languages**. |
| `missing-home` | The main language's **Home page** is empty. | The main language has no home page, and the other languages have none to fall back on. | Set **Website → Home page**, e.g. to `pages/home.md`. |
| `bad-home` | A language's **Home page** names a note that is not a page in that language: a post, an entry, or a page with another `lang`. | The language uses the main language's home page; its own address, such as `/de`, redirects there (302). For the main language: the site has no home page at all. | Link a page in the pages folder with that `lang`, such as `pages/home.de.md` with `lang: de`. |
| `missing-media` | The site's **Favicon**, the logo's **Path** or the **Cover** leads to no file, or to a note. The message names it, e.g. `Site logo: "pages/_attachments/logo.svg" does not exist.` or `Site cover: "pages/About.md" is a note, not an attachment.` | The site has no favicon, logo or cover image. | Correct the field on the **Website** page of the settings, or the **Path** on its **Logo** sub-page. |
| `ambiguous-link` | A menu target, home page, favicon, logo or cover names a file that exists several times, and none is at the exact path. Paths in the settings are read from the vault root. The message ends with `matches several files; write its path.` | The file with the shortest path is used. | Write the full vault path, e.g. `pages/About.md`. |
| `error` | Processing the whole site failed. The path is empty. | The site may be out of date. | Sync again. If the problem stays, report the message as a bug on [GitHub](https://github.com/knifflig/obsidian-supabase-cms/issues). |

## Problems in log files

The database also reads the plugin's log files, `.obsidian/plugins/supabase-cms/logs/<day>-<device>.jsonl` ([[Folders and settings]]). This problem has `scope` `note` and the log file as its path.

| Code | Cause | Effect | Fix |
|---|---|---|---|
| `bad-log` | Lines of the log file are not log records. The message gives their number, e.g. `2 lines of this log file are not log records and were left out.` | Those lines are not in `cms_logs`; the other lines of the file are. | None needed. The problem goes away when the plugin deletes the file after **Keep log files** days. If it keeps coming back, report it as a bug on [GitHub](https://github.com/knifflig/obsidian-supabase-cms/issues). |

For a walk-through of fixing problems, see [[Check your notes for problems]].
