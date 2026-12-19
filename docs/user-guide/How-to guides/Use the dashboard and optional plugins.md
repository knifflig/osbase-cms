---
title: Use the dashboard and optional plugins
description: See all your posts, pages, drafts and scheduled notes in one dashboard, get date pickers for properties, and add plugins that show covers and chapters.
draft: false
audience: "[[intermediate]]"
order: 13
prev: "[[Translate your site]]"
next: "[[Read your content from a website]]"
date: 2026-12-19
---
Once your site has more than a few notes, a dashboard shows them all in one place. Some community plugins also make the CMS properties easier to see and edit in Obsidian. You don't need any of them to publish.

## Create the dashboard

The dashboard is a file for Obsidian's core plugin Bases, which shows notes as a table. It has nothing to do with content bases. Make sure **Bases** is on under Settings → Core plugins.

1. Run **Supabase CMS: Create dashboard**. The same button is in Settings → Supabase CMS under Vault.
2. The plugin writes `CMS.base` at the top of your vault and opens it.

![[dashboard-posts-view.png|The CMS dashboard with the Posts view open, listing Crumb & Co posts with title, date, draft, tags, authors, category and audience]]

The views follow your settings:

| View | Shows |
|---|---|
| One per content base, such as **Posts** and **Recipes** | One row per post, newest first: single posts and the start pages of multipage posts, with title, date, draft, tags and the base's link properties |
| **Pages** | Pages, with **up**, **order** and **draft** |
| **Drafts** | Every page and content note that is still a draft, the pages of multipage posts included, last changed first |
| **Scheduled** | Pages and content notes that are not drafts but have a **date** in the future |
| One per collection, such as **Authors**, **Categories** and **Audience** | Its entries with title, description, **up** if the collection nests, and the collection's own properties |
| **Media** | Media notes with their file, alt text, caption and size |

You can edit the dashboard as you like. **Create dashboard** never overwrites it: if `CMS.base` exists, the command only opens it. After you add a content base or a collection, delete or rename `CMS.base` and run the command again to get its view.

## Set the property types

Obsidian shows each property with an editor that fits its type. **Supabase CMS: Set property types** tells Obsidian the type of every CMS property. Run it once, and again after you add properties in the settings; the button is also under Vault in the settings. Afterwards Obsidian shows a date picker for **date**, a checkbox for **draft**, a list for **authors**, a number field for **order**, and the right editor for the properties you added yourself.

If Obsidian shows "This Obsidian version does not let plugins set property types.", set the types by hand in the properties view. [[Properties]] lists the type of each property.

## Add optional plugins

These community plugins read the same properties as the CMS, so there is nothing to set up in the CMS for them. Install the ones you want under Settings → Community plugins. Settings → Supabase CMS shows under Optional plugins whether each one is installed and enabled.

![[optional-plugins-settings.png|The Optional plugins group in the Supabase CMS settings: Pretty Properties, Front Matter Title, Breadcrumbs, Bases CMS and Folder notes, each enabled]]

| Plugin | What it adds |
|---|---|
| [Pretty Properties](https://github.com/anareaty/pretty-properties) | Shows **cover**, **banner** and **icon** in the note |
| [Front Matter Title](https://github.com/snezhig/obsidian-front-matter-title) | Shows **title** instead of the file name |
| [Breadcrumbs](https://github.com/michaelpporter/breadcrumbs) | Shows **up**, **next** and **prev** as a trail and chapter navigation |
| [Bases CMS](https://github.com/davidvkimball/obsidian-bases-cms) | Shows the dashboard as cards with covers, dates and draft badges, and lets you publish several notes at once |
| [Folder notes](https://github.com/LostPaul/obsidian-folder-notes) | Opens the start page of a multipage post, or a section's page, when you click its folder |

If you want the card view, install and enable Bases CMS before you run **Create dashboard**. If you already have a table dashboard, delete `CMS.base` and run the command again.

With Breadcrumbs you can check a series or a book in Obsidian: it shows the **prev** and **next** chain that the website gets. See [[Write a series of posts]] and [[Write a multipage book]].

Folder notes needs two settings of its own to match the CMS: **Folder note name template** set to `{{folder_name}}`, and **Storage location** set to **Inside the folder**. If Folder notes is enabled with different settings, Settings → Supabase CMS shows a warning next to it under Optional plugins and says what to change.
