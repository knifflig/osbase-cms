---
title: Set up SupaBase CMS
description: Install SupaBase CMS, give your site a title, then connect your Supabase project so your notes can become a website.
draft: false
order: 1
---
In this tutorial you install SupaBase CMS and give Crumb & Co its title. Then you connect your Supabase project, so your notes can become a website.

You need Obsidian 1.13.2 or newer and a vault. For the second part you also need a Supabase project. Supabase is an online database, and your website will read its content from there. You can create a project for free at [supabase.com](https://supabase.com).

## Install SupaBase CMS

1. Install SupaBase CMS with BRAT, a community plugin that installs other plugins from GitHub. SupaBase CMS is not in Obsidian's list of community plugins yet.
   1. Open **Settings → Community plugins → Browse**, search for BRAT, install it and enable it.
   2. In BRAT's settings, click **Add beta plugin**.
   3. Paste `https://github.com/knifflig/obsidian-supabase-cms` and confirm.
   4. Turn on SupaBase CMS under **Settings → Community plugins**.

The first time it starts, SupaBase CMS creates the folders of your site, a home page and three pages for the footer, the menu at the bottom of your website. Obsidian's file list now shows them:

```text
pages/                 your pages
  home.md              your home page, still a draft
  Contact.md           footer pages, drafts ready for you to fill in
  Imprint.md
  Privacy policy.md
  _attachments/        images for your pages
content/
  posts/               your posts
    _attachments/      images for your posts
collections/           for later: authors, categories, image descriptions
  authors/
  categories/
  media/
```

If a folder is missing, open **Settings → SupaBase CMS → Pages** and click **Autosetup**. It creates whatever is missing, or says `Everything is set up.`

## Give your site a title

Each language of your site has its own title. For now there is only English.

2. Open **Settings → SupaBase CMS → Website**. Under **Languages**, click **English** and type `Crumb & Co` into **Title**. The plugin saves the change at once.

![[website-language-en.png|The settings of the language English with the name English, the code en, the title Crumb & Co, an empty description and the home page pages/home.md]]

You can now write posts and pages. So far, everything stays in this vault.

## Connect your database

To put a website on top of your notes and to sync them with your other devices, you connect a Supabase project. The next tutorials show their results there.

3. Open **Settings → SupaBase CMS**. The first entry, **Sync plugin**, starts with a badge without a check mark: no database is connected yet. Click it. **Status** says `You can use the CMS in this vault right away…`. The page also lists SupaBase Jump, the plugin that copies your vault into your Supabase project.

![[setup-settings-tab.png|The SupaBase CMS settings: Sync plugin with a badge without a check mark before its description, followed by Website, Pages, Content bases, Collections, Features and Logging]]

4. Install SupaBase Jump and set it up as [its guide on GitHub](https://github.com/brianstm/obsidian-supabase-jump) describes, including its database setup. Then, in its settings, turn on **Sync settings, themes and plugins**. Your database reads the CMS settings from there.

![[setup-jump-sync-settings.png|SupaBase Jump's settings with the option Sync settings, themes and plugins turned on]]

Back in **Settings → SupaBase CMS**, **Sync plugin** now starts with a green badge with a check. On its page, **Status** shows `Connected vault:` followed by your vault's ID. If the badge has no check mark, **Status** says what is missing: turn on **Sync settings, themes and plugins**, or finish the setup of SupaBase Jump.

![[sync-plugin-settings.png|The Sync plugin page: Status Connected vault followed by an ID, the rows Signed in as, This device and Last sync, SupaBase Jump under Plugin, and the three buttons under Database]]

5. Under **Database** on the same page, click **Copy setup SQL**. SQL is a set of commands for your database. You only copy and run it. In your Supabase project, open the **SQL Editor**, start a new query, paste and click **Run**. Supabase shows a success message below the query.

Supabase may warn that the query contains destructive operations. Confirm that you want to run it. The script only removes and rebuilds its own parts, and your notes stay as they are. If Supabase shows `public.vault_files does not exist`, the database setup of SupaBase Jump is missing. Run it as its guide describes, then repeat this step.

6. Open the command palette (Ctrl+P, or Cmd+P on a Mac) and run **SupaBase Jump: Sync now**. Then go back to the **Sync plugin** page and click **Copy registration SQL** under **Database**. Paste it into a new query in the SQL Editor and run it. This tells the database which vault holds your website. The result is the number of notes the database found. Any number is fine.

If it shows `No synced files with vault id`, SupaBase Jump has not synced yet. Run **SupaBase Jump: Sync now**, wait a moment and repeat this step.

7. In your Supabase project, open the **Table Editor** and select `cms_site`, the list your website reads its title from. You see one row with the language `en` and the title `Crumb & Co`.

Your vault and your database are now connected. Next: [[Publish your first post]].
