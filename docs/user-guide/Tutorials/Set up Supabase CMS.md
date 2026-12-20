---
title: Set up SupaBase CMS
description: Install SupaBase Jump and SupaBase CMS, prepare your Supabase project in two copy-and-paste steps, and give your site a title.
draft: false
audience: "[[beginner]]"
order: 1
next: "[[Publish your first post]]"
date: 2026-12-19
---
In this tutorial you install SupaBase CMS, connect it to your Supabase project and give Crumb & Co its title. At the end, your database is ready to turn your notes into a website.

You need Obsidian 1.13.2 or newer, a vault and a Supabase project. Supabase is an online database, and your website will read its content from there. You can create a project for free at [supabase.com](https://supabase.com).

## Install SupaBase Jump

1. Install SupaBase Jump and set it up as [its guide on GitHub](https://github.com/brianstm/obsidian-supabase-jump) describes, including its database setup. It copies your vault into your Supabase project, and SupaBase CMS works with that copy. Then, in its settings, turn on **Sync settings, themes and plugins**.

![[setup-jump-sync-settings.png|SupaBase Jump's settings with the option Sync settings, themes and plugins turned on]]

SupaBase CMS keeps its settings in your vault, and your database reads them from there. If this option is off, nothing gets published.

## Install SupaBase CMS

2. Install SupaBase CMS with BRAT, a community plugin that installs other plugins from GitHub. SupaBase CMS is not in Obsidian's list of community plugins yet.
   1. Open **Settings → Community plugins → Browse**, search for BRAT, install it and enable it.
   2. In BRAT's settings, click **Add beta plugin**.
   3. Paste `https://github.com/knifflig/obsidian-supabase-cms` and confirm.
   4. Turn on SupaBase CMS under **Settings → Community plugins**.

The first time it starts, SupaBase CMS creates the folders of your site, a home page and three pages for the footer, the menu at the bottom of your website. Obsidian's file list now shows them:

```text
pages/                 your pages
  home.md              your home page, still a draft
  main/                the pages of the main menu
  footer/              the pages of the footer menu
    Contact.md         drafts, ready for you to fill in
    Imprint.md
    Privacy policy.md
  _attachments/        images for your pages
content/
  posts/               your posts
  _attachments/        images for your posts
collections/           for later: authors, categories, image descriptions
  authors/
  categories/
  media/
  _attachments/
```

You fill in `home.md` in the third tutorial.

3. Open **Settings → SupaBase CMS**. The first line, **Sync plugin**, says `Connected vault:` followed by your vault's ID, which SupaBase Jump gave it.

![[setup-settings-tab.png|The SupaBase CMS settings: the line Sync plugin shows Connected vault and a short code, followed by Website, Pages, Content bases, Collections, Features and Logging]]

If the line also says `Turn on "Sync settings, themes and plugins"`, that option is still off. Go back to step 1. If it says `Not found` or `not set up yet`, SupaBase Jump is not set up completely. Go back to step 1 and finish its setup.

## Set up the database

The plugin gives you two pieces of SQL, which are commands for your database. You only copy and run them; you don't need to read them. Both buttons are in the group **Database** at the bottom of the plugin's settings.

4. Click **Copy setup SQL**. In your Supabase project, open the **SQL Editor**, start a new query, paste and click **Run**. When it is done, Supabase shows a success message below the query.

Supabase may warn that the query contains destructive operations. Confirm that you want to run the query. The script only removes and rebuilds its own parts, and your notes stay as they are.

If Supabase shows `public.vault_files does not exist` instead of the success message, the database setup of SupaBase Jump is missing. Run it as its guide describes, then repeat step 4.

5. In Obsidian, open the command palette (Ctrl+P, or Cmd+P on a Mac) and run **SupaBase Jump: Sync now**. Then click **Copy registration SQL** in the plugin's settings, paste it into a new query in the SQL Editor and run it. This tells the database which vault holds your website. The result is the number of notes the database found. Any number is fine at this point.

If it shows `No synced files with vault id`, SupaBase Jump has not synced yet: run **SupaBase Jump: Sync now**, wait a moment and repeat this step.

## Give your site a title

Each language of your site has its own title. For now there is only English.

6. In **Settings → SupaBase CMS**, click **Website**. Under **Languages**, click **English** and type `Crumb & Co` into **Title**. The plugin saves the change at once. Run **SupaBase Jump: Sync now**.

![[website-language-en.png|The settings of the language English with the name English, the code en, the title Crumb & Co, an empty description, the home page home, the list Names and the line Main language]]

In your Supabase project, open the **Table Editor** and select `cms_site`, the list your website reads its title from. You see one row with the language `en` and the title `Crumb & Co`.

Your vault and your database are now connected. Next: [[Publish your first post]].
