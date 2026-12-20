---
title: Use the dashboard and complementary plugins
description: See all your posts, pages, drafts and scheduled notes in one dashboard, get date pickers for properties, and add plugins that show titles and covers.
draft: false
audience: "[[intermediate]]"
order: 14
prev: "[[Translate your site]]"
next: "[[Read your content from a website]]"
date: 2026-12-19
aliases:
  - /en/posts/obsidian-supabase-cms/how-to-guides/use-the-dashboard-and-optional-plugins
---
Once your site has more than a few notes, a dashboard shows them all in one place. Some community plugins also make the CMS properties easier to see and edit in Obsidian. You don't need any of them to publish.

## Create the dashboard

The dashboard is a file for Obsidian's core plugin Bases, which shows notes as a table. It has nothing to do with content bases. Make sure **Bases** is on under Settings → Core plugins. For cards instead of a table, enable the plugin Bases CMS first (see below).

1. Run **SupaBase CMS: Create dashboard**. The same button is in Settings → SupaBase CMS → **Features** → **Dashboard**.
2. The plugin writes `CMS.base` at the top of your vault and opens it.

![[dashboard-posts-view.png|The CMS dashboard with the Posts view open, listing Crumb & Co posts with title, date, draft, tags, authors, category and audience]]

The views follow your settings:

| View | Shows |
|---|---|
| One per content base, such as **Posts** and **Recipes** | One row per post, newest first, with title, date, draft, tags and the base's link properties. With **Multipage content** on, these are the single posts and the start pages of multipage posts. With it off, every note in the base's folder. |
| **Pages** | Pages, with **up**, **order** and **draft** |
| **Drafts** | Every page and content note that is still a draft, the pages of multipage posts included, last changed first |
| **Scheduled** | Pages and content notes that are not drafts but have a **date** in the future |
| One per collection, such as **Authors**, **Categories** and **Audience** | Its entries with title, description, **up** if the collection nests, and the collection's own properties |
| **Media** | Media notes with their file, alt text, caption and size |

You can edit the dashboard as you like. **Create dashboard** never overwrites it: if `CMS.base` exists, the command only opens it. After you add a content base or a collection, or turn **Multipage content** on or off, delete or rename `CMS.base` and run the command again to get the new views.

## Set the property types

Run **SupaBase CMS: Set property types** (also a button under **Features** → **Properties**) once, and again after you add properties, so Obsidian shows each CMS property with the editor for its type ([[Properties]]). If Obsidian shows "This Obsidian version does not let plugins set property types.", set the types by hand in the properties view.

## Add complementary plugins

Settings → SupaBase CMS → **Features** lists what the CMS does. The features under **Always on** work without any other plugin. Some of them do more when a community plugin is installed; the settings call these complementary plugins. They read the same properties as the CMS, so you don't need to set anything up in the CMS for them.

![[features-settings.png|The Features page of the SupaBase CMS settings: Publishing, Properties, Templates, Media, Dashboard, Checks and Commands under Always on, with a check badge on Properties and Dashboard, and Multipage content under Optional, set to On]]

| Feature | Plugin | What it adds |
|---|---|---|
| Properties | [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) | Shows the **title** instead of the file name in Obsidian |
| Properties | [Pretty Properties](https://github.com/anareaty/pretty-properties) | Shows **cover**, **banner** and **icon** in the note |
| Dashboard | [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) | Shows the dashboard as cards with covers, dates and draft badges, and lets you publish several notes at once |

To add one:

1. Open Settings → SupaBase CMS → **Features** and click the feature, for example **Properties**.
2. At the bottom of its page, under **Complementary plugins**, find the plugin and click its button. The button says **Install** if the plugin is missing, **Enable** if it is installed but turned off, and **Open** once it is enabled. It opens the plugin's page in Obsidian.

The icon in front of a plugin shows whether it is installed and enabled; [[Commands]] explains the icons.

**Multipage content**, under **Optional**, is off by default. It needs the plugin Folder notes, which its page marks as Required. [[Write a multipage book]] shows how to turn it on.
