---
title: Commands
description: Every SupaBase CMS command in the command palette, the properties new notes start with, and the actions in the plugin's settings tab.
draft: false
audience: "[[intermediate]]"
order: 3
prev: "[[Properties]]"
next: "[[Database views]]"
date: 2026-12-19
---
This page lists every command of the plugin by the name you see in Obsidian, the properties a new note starts with, and the status lines and buttons of the settings tab. In the command palette each command starts with `SupaBase CMS: `. The settings themselves are listed in [[Folders and settings]].

## Commands that create notes

| Command | Available when | What it does |
|---|---|---|
| **New note in…** | always | Asks where the note goes: a content base (e.g. **Content: posts**), **Pages (in no menu)**, a menu (e.g. **Menu: main**, the folder `pages/main`), or a collection other than media (e.g. **Collection: authors**). Then asks for the title, creates the note in that folder and opens it. |
| **New multipage post in…** | **Multipage content** is on. | Asks for the content base (e.g. **Content: posts**), then the title. Creates the folder `<base folder>/<title>/` with the start page `<title>.md` inside it, and opens the start page. If the folder exists, the plugin adds ` 1`, ` 2` and so on to both names; the `title` stays as you typed it. |
| **New page below this one** | The open note is a page, an entry of a collection whose entries can nest, or, with **Multipage content** on, the start page or a section note of a multipage post. | Asks for the title. Where the new note goes depends on the open note (table below). |
| **New chapter after this one** | **Multipage content** is on, and the open note is a page or a content note. | Asks for the title. Creates a note in the same folder with `prev` linking to the open note and `next` linking to the open note's old `next`; a page also gets the open note's `up`. Then the open note's `next` and the following chapter's `prev` point to the new note. |
| **Describe this attachment (media note)** | The open file is an attachment, not a note, a `.base` file or a canvas. | Creates a media note in the media collection's folder, named after the file, with `file` linking to it. For images it fills in `width` and `height`. Also in every attachment's file menu as **Describe in a media note**. |

Where **New page below this one** puts the new note:

| Open note | New note | Example |
|---|---|---|
| A page that is not a folder note | In a folder named after the open note, next to it, with `up` linking to the open note. | Below `pages/main/About.md`: `pages/main/About/Team.md` with `up: "[[About]]"` |
| A page that is a folder note | In the open note's folder, without `up`. | Below `pages/main/Guide/Guide.md`: `pages/main/Guide/Install.md` |
| The start page or a section note of a multipage post | In the open note's folder, without `up`. | Below `content/posts/Sourdough basics/Sourdough basics.md`: `content/posts/Sourdough basics/Mix the dough.md` |
| An entry of a nested collection | As for a page that is not a folder note. | Below `collections/categories/Bread.md`: `collections/categories/Bread/Rye.md` with `up: "[[Bread]]"` |

The title becomes the note's `title` and its file name. Characters a file name cannot hold (`\ / : * ? " < > | # ^ [ ]`) become spaces. If the name is taken, the plugin adds ` 1`, ` 2` and so on. A missing folder is created.

### Properties of new notes

A new note starts with these properties, in this order. Empty ones stay empty until you fill them in.

| Kind | Built-in properties | Then |
|---|---|---|
| page | `title`, `description`, `draft: true`, `up`, `cover`, `coverAlt` | the link properties of pages |
| content note, including the start page and pages of a multipage post | `title`, `description`, `date` (now, e.g. `2026-12-19T09:00`), `draft: true`, `tags`, `cover`, `coverAlt` | the link properties of its content base |
| entry | `title`, `description` | the typed properties of its collection; checkboxes start as `false` |
| media note | `file`, `alt`, `caption`, `credit`, `width`, `height` | nothing; a media note starts without `title` |

Every property is described in [[Properties]].

## Other commands

| Command | Available when | What it does |
|---|---|---|
| **Check this note** | The open file is a note. | Lists the open note's problems in a window titled `Check: <note name>`. |
| **Check all content** | always | In a window titled `Check: all content`, lists the problems of every note in the pages, content and collections folders, except attachments folders, sorted by path. Notes in a folder of the content or collections folder that no base or collection is registered for are listed as `not-processed`. |
| **Create content base** | always | Asks for a name and adds a content base, as **Add content base** in the settings. Its folder is the name and is created; its address prefix is the name in lower case. |
| **Create collection** | always | Asks for a name and adds a collection, as **Add collection** in the settings. Its folder is the name and is created. The entries get no pages of their own and cannot nest until you change that in the settings. |
| **Create missing folders** | always | Also a button on the settings pages **Pages**, **Content bases** and **Collections**. Creates every folder the settings name: the pages, content and collections folders, their attachments folders, the folder of each content base and collection, and each menu's folder in the pages folder, such as `pages/main`. Also creates each language's home page as a draft, `pages/home.md` for the main language and `pages/home.<code>.md` for the others, while the language's **Home page** is still the default link and leads nowhere. If it has just created `pages/footer`, it puts the draft pages `Contact`, `Imprint` and `Privacy policy` into it. Says what it made, e.g. `Created 2 folders and the page pages/home.md.`, or `All folders exist.` |
| **Create dashboard** | always | Also a button on the settings page **Features** → **Dashboard**. Creates `CMS.base` at the vault root and opens it. An existing `CMS.base` is opened, not changed. |
| **Set property types** | always | Also a button on the settings page **Features** → **Properties**. Sets Obsidian's property type of every built-in and registered property, so the properties view shows the right editor (date, checkbox, list, number). `tags` and `aliases` keep Obsidian's own types. |
| **Copy database setup SQL** | always | Copies the setup SQL to the clipboard. |
| **Copy database removal SQL** | always | Copies the removal SQL to the clipboard. |
| **Open log** | always | Opens the Log tab in the right sidebar (below), or shows it if it is already open. Also a button on the **Logging** page of the settings. |
| **Copy debug report** | always | Copies a plain-text report for a bug report to the clipboard (contents below). Also a button on the **Logging** page of the settings. |

The plugin also runs **Create missing folders** once by itself, the first time it starts in a vault, so a new vault starts with the folders, the home page and the footer's pages.

### The check window

Each problem is one line: `<path> — <message> (<code>)`. Click the path to open the note. A clean result says `No problems found.` The window ends with a reminder that some problems are found only by the database, in the view `cms_issues`. Every code is listed in [[Problem codes]].

### The dashboard

`CMS.base` is a file of Bases, a core plugin of Obsidian. If the Bases CMS plugin is enabled when the file is created, the views are cards; otherwise they are tables.

| View | Shows | Sorted by |
|---|---|---|
| one per content base, e.g. **Posts** | one row per post. With **Multipage content** on: the single posts and the start pages of multipage posts. Off: every note in the base's folder. | `date`, newest first |
| **Pages** | pages, with their `up`, `order` and `draft` | path |
| **Drafts** | pages and content notes without `draft: false` | last change, newest first |
| **Scheduled** | pages and content notes with `draft: false` and a future `date` | `date` |
| one per collection, e.g. **Authors**, **Media** | the entries or media notes of that collection | title; media notes by file name |

A content base or collection you add later gets no view in an existing `CMS.base`, and turning **Multipage content** on or off does not change the views of an existing file. Delete the file and run **Create dashboard** again, or change the views in Bases yourself.

### The Log tab

**Open log** opens a tab titled `SupaBase CMS log` in the right sidebar. It lists the plugin's log records since the plugin started, up to the latest 500, newest first. New records appear as they come. Which records reach the tab is set by **Log tab** on the **Logging** page ([[Folders and settings]]): with debug mode off, warnings and errors.

| Part | What it does |
|---|---|
| Level filter | Shows records of one level and above: **Trace and up** (all) to **Fatal and up**. |
| Area filter | **Every area**, or one area by its key, such as `check`. |
| Copy button (copy icon) | Copies the records shown, one JSON object per line, and confirms with `Log copied.` |
| Clear button (trash icon) | Empties the tab and resets the status bar counter. The log file stays as it is. |
| A record | Time (UTC), level, area and message. A note path in the record is a link that opens the note. **Details** shows the record's properties. |

On desktop, a counter in the status bar, such as `CMS: 2 ⚠`, counts the warnings and errors that reached the tab while it was not shown. Click it to open the tab. It disappears once you look at the tab. The mobile apps have no status bar; use the command there.

Two kinds of message show as alerts that pop up in Obsidian:

- When an action fails, an alert says what to do. The error also goes to the log with its cause and shows in the tab, but the counter does not count it.
- A successful action confirms with an alert, such as `Debug report copied. It has no keys or passwords; check it before you share it.`

### The debug report

**Copy debug report** copies these lines:

| Line | Content |
|---|---|
| `plugin`, `obsidian` | The version of SupaBase CMS and of Obsidian. |
| `jump` | SupaBase Jump's version (or `not installed`), whether it is enabled, whether it has a vault ID (`set` or `none`, never the ID itself) and whether **Sync settings, themes and plugins** is on. |
| `languages` | The language codes and the **Language prefix**. |
| `folders` | The pages, content and collections folders. |
| `bases` | The names of the content bases, collections and menus. |
| `logging` | Debug mode, the level of each target and the levels of the areas. |
| `Last <n> log records` | The latest log records since the plugin started, up to 500, each with time, level, category (such as `supabase-cms.check`), message and properties. With debug mode on these are records of every level; with it off, **Info** and above. |

The report holds no keys, tokens or passwords: the log replaces them with `[redacted]`. It can hold the names and paths of your notes. Logging and the log files: [[Folders and settings]].

## The settings tab

**Settings → SupaBase CMS** starts with the status line **Sync plugin**, then the pages **Website**, **Pages**, **Content bases**, **Collections** ([[Folders and settings]]), **Features** and **Logging**, and ends with the group **Database**.

### Sync plugin

Shows the state of SupaBase Jump:

| Message | Meaning |
|---|---|
| `Not found. Install and set up SupaBase Jump first.` | SupaBase Jump is not installed or not enabled. |
| `Turned on, but not set up yet. Finish its setup first.` | SupaBase Jump has not finished its setup. |
| `Connected vault: <vault id>. Turn on "Sync settings, themes and plugins" in SupaBase Jump so your website gets these settings.` | The settings are not synced, so the database cannot read them. |
| `Connected vault: <vault id>` | Ready. |

### Features

The page **Features** lists what the CMS does, one sub-page per feature, in two groups. Its status line counts the features that are on, such as `7 of 8 on`. Each feature's line shows `Always on`, `On` or `Off`.

![[features-settings.png|The Features page: Publishing, Properties, Templates, Media, Dashboard, Checks and Commands under Always on, and Multipage content under Optional, set to On]]

| Feature | Group | Rows on its page | Complementary plugins |
|---|---|---|---|
| Publishing | Always on | | |
| Properties | Always on | **Set property types** | Front Matter Title, Pretty Properties |
| Templates | Always on | | |
| Media | Always on | | |
| Dashboard | Always on | **Create dashboard** | Bases CMS |
| Checks | Always on | | |
| Commands | Always on | **In the command palette**: the names of the plugin's commands | |
| Multipage content | Optional, off by default | **Use multipage content** (toggle), **Folder notes settings** (while it is on) | Folder notes, required |

The features under **Always on** need no other plugin. The page of each of them starts with a line **Always on** and its description. **Use multipage content** and what it changes are described in [[Folders and settings]].

![[multipage-content-settings.png|The Multipage content page: Use multipage content switched on, the line Folder notes settings, and Folder notes under Complementary plugins, marked Required, with an Open button]]

A feature's page ends with the group **Complementary plugins**, one line per plugin:

| Part | Meaning |
|---|---|
| Icon before the name | A badge with a plus: not installed. A plain badge: installed, not enabled. A badge with a check: enabled. |
| Description | What the plugin adds. `Required.` in front marks a plugin the feature needs. |
| Button | **Install**, **Enable** or **Open**. Each opens the plugin's page in Obsidian's community plugins. |

On the **Features** page, a feature's line shows one icon for its plugins that are not required: the icon they all share, or a badge with a minus when their states differ. A feature without such plugins shows no icon.

| Plugin | Feature | What it adds |
|---|---|---|
| Front Matter Title | Properties | Shows the title instead of the file name in Obsidian. |
| Pretty Properties | Properties | Shows `cover`, `banner` and `icon` in the note. |
| Bases CMS | Dashboard | Shows the dashboard as cards with bulk publish. |
| Folder notes | Multipage content (required) | Opens a multipage post's start page when you click its folder. |

**Folder notes settings** reads `Folder notes is set up the way the CMS needs it.` when Folder notes' **Folder note name template** is `{{folder_name}}` and its **Storage location** is **Inside the folder**. Otherwise it reads `Change its settings: ` followed by what differs, `Folder note name template must be {{folder_name}}` and `Storage location must be Inside the folder`, joined by `; `, and the page shows a warning. While Folder notes is not enabled it reads `Folder notes is not running.`

### Database

Each button copies SQL to the clipboard, for the SQL editor of your Supabase project.

| Button | Copies |
|---|---|
| **Copy setup SQL** | Step 1: the setup SQL. It creates the tables and views the CMS needs in your database. You can run it again after an update. |
| **Copy registration SQL** | Step 2: one line that makes this vault a site, `select cms.register_site('<vault id>');`. Disabled until SupaBase Jump has a vault ID. |
| **Copy removal SQL** | The removal SQL. It deletes the CMS tables and views from the database. Your synced notes stay. |

When and how to run them: [[Set up SupaBase CMS]] and [[Update or remove the database setup]].
