---
title: Use the dashboard and complementary plugins
description: See all your posts, pages, drafts and scheduled notes in one dashboard, get date pickers for properties, and add plugins that show titles and covers.
draft: false
order: 15
---
Once your site has more than a few notes, a dashboard shows them all in one place. Some community plugins also make the CMS properties easier to see and edit in Obsidian. You don't need any of them to publish.

## Create the dashboard

The dashboard is a file for Obsidian's core plugin Bases, which shows notes as a table. It has nothing to do with content bases. Make sure **Bases** is on under Settings → Core plugins.

1. Run **SupaBase CMS: Create dashboard**. You also find it as a button under Settings → SupaBase CMS → **Features** → **Dashboard**.
2. The plugin writes `CMS.base` at the top of your vault and opens it.

![[dashboard-posts-view.png|The CMS dashboard as a table with the Posts view open: four posts with the columns file name, status, title and date. Bake a rye bread is Scheduled, Introducing SupaBase CMS and Feed your starter are Published, Shape a loaf is a Draft]]

Each view shows its notes as a table. If the community plugin Bases CMS is enabled, it shows them as cards with covers instead (see below). The views follow your settings:

| View | Shows |
|---|---|
| One per content base, such as **Posts** and **Recipes** | One row per post, newest first, with its status, title, date, tags and the base's link properties. With **Multipage content** on, these are the single posts and the start pages of multipage posts. With it off, every note in the base's folder. |
| **Pages** | Pages, with their status, **up** and **order** |
| **Drafts** | Every page and content note that is still a draft, the pages of multipage posts included, last changed first |
| **Scheduled** | Pages and content notes that are not drafts but have a **date** in the future |
| One per collection, such as **Authors**, **Categories** and **Audience** | Its entries with title, description, **up** if the collection nests, and the collection's own properties |
| **Media** | Media notes with their file, alt text, caption and size |

The status is **Draft** while **draft** is ticked or missing, **Scheduled** when the note is not a draft but its **date** is still to come, **Expired** once its **expires** date has passed, and **Published** otherwise. It reads only the note's own properties. An address that another note has taken, or a content note without a date, shows only in **Check all content** ([[Check your notes for problems]]).

You can edit the dashboard as you like. **Create dashboard** never overwrites it: if `CMS.base` exists, the command only opens it. After you add a content base or a collection, or turn **Multipage content** on or off, delete or rename `CMS.base` and run the command again to get the new views.

## Repair the dashboard

Run **SupaBase CMS: Repair dashboard**, or click **Autosetup** under **Features** → **Dashboard**, after you enable or disable Bases CMS. It switches the views to cards or tables to match, adds the status, replaces an older status formula that had no Expired, gives table columns to views that have none, and keeps your own changes. If `CMS.base` is missing, it creates it.

The **Dashboard** page shows a warning when `CMS.base` has card views while Bases CMS is off, or tables while it is on.

## Set the property types

Run **SupaBase CMS: Set property types** (also a button under **Features** → **Properties**) once, and again after you add properties, so Obsidian shows each CMS property with the editor for its type ([[Properties]]). If Obsidian shows "This Obsidian version does not let plugins set property types.", set the types by hand in the properties view.

## Add complementary plugins

Settings → SupaBase CMS → **Features** lists what the CMS does. The features under **Always on** work without any other plugin. Some of them do more when a community plugin is installed; the settings call these complementary plugins.

![[features-settings.png|The Features page of the SupaBase CMS settings: Publishing, Properties, Templates, Media, Dashboard, Checks and Commands under Always on, with a badge on Properties and Dashboard, and Multipage content under Optional, set to Off]]

| Feature | Plugin | What it adds | Autosetup |
|---|---|---|---|
| Properties | [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) | Shows the **title** instead of the file name in Obsidian | Shows each note's **title** in the file explorer, tabs, search, link suggestions, graph and the other places Front Matter Title supports |
| Properties | [Pretty Properties](https://github.com/anareaty/pretty-properties) | Shows **cover**, **banner** and **icon** at the top of the note | None yet |
| Dashboard | [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) | Shows the dashboard as cards and lets you publish several notes at once | Repairs the dashboard so its views are cards |

To add one:

1. Open Settings → SupaBase CMS → **Features** and click the feature, for example **Properties**.
2. At the bottom of its page, under **Complementary plugins**, find the plugin and click its button. The button says **Install** if the plugin is missing, **Enable** if it is installed but turned off, and **Open** once it is enabled. It opens the plugin's page in Obsidian.
3. Once the plugin is enabled, click **Autosetup** on its row. This changes the other plugin's settings for the CMS and reloads it. For Front Matter Title, a notice says "Front Matter Title now shows the title property of your notes."

**Autosetup** is greyed out while the plugin is not enabled, or when the CMS has no setup for it. The icon in front of a plugin shows whether it is installed and enabled; [[Commands]] explains the icons.

**Multipage content**, under **Optional**, is off by default. It needs the plugin Folder notes, which its page marks as Required. [[Write a multipage book]] shows how to turn it on.
