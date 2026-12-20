---
title: Introduction and goals
description: What SupaBase CMS adds to a vault synced by SupaBase Jump, who works with it, and the quality goals that shape the design.
draft: false
order: 1
---
This page says what SupaBase CMS is for, who has a stake in it, and which quality goals decide its design.

## The idea

SupaBase CMS joins two kinds of projects:

- Obsidian CMS projects such as vault-cms, vaultcms-presets, bases-cms and nextjs-obsidian-blog. Notes with frontmatter are the content, and the vault is the editor.
- Supabase CMS projects such as supabase-cms-kit, supasheet, CMSaasStarter and supawald. Content lives in Postgres, and websites read it through the Data API with row level security.

[SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) already connects the two: it syncs every file of a vault into the table `public.vault_files` and every attachment into the private bucket `vault-attachments`. With its option "Sync settings, themes and plugins" it also syncs the `.obsidian` folder, and with it this plugin's `data.json`.

SupaBase CMS adds the two missing parts:

- a content model driven by settings, on the Obsidian side (the plugin, id `supabase-cms`);
- the same model in SQL, on the Supabase side (one setup script, `supabase/cms.sql`).

The data flow is drawn in [[Context and scope]].

## What it does

- Turns notes in three registered areas into website content: **pages** (`pages/`), notes of **content bases** (`content/<base>/`, such as `posts`) and entries of **collections** (`collections/<collection>/`, such as `authors`, `categories` and the media notes in `media`).
- Keeps the website, its favicon, logo and menus in the plugin's settings, not in notes. A menu lists exactly the items and sub-items the settings give it.
- Gives every published note an address, with the language first (`/en/posts/hello`), and keeps old addresses as redirects.
- Decides who reads what in the database: the public, signed-in members, and the editor (the vault owner).
- Lets a website read everything through `public.cms_*` views and two functions, with the anon key.
- Checks notes in Obsidian before they sync, and reports problems in the database as rows in `cms.issues`.
- Works in the vault alone until a database is connected: settings, commands, checks and the dashboard need no SupaBase Jump.

The user-facing description is in [[How notes become a website]].

## Stakeholders

| Who | Wants |
|---|---|
| Writers (vault owners) | Write in Obsidian as usual and see notes go online without a second tool or a deploy step. |
| Website builders | A stable, versioned API in Supabase that a static build or a Next.js server can read with the anon key. |
| Readers and members | Pages that load, links that keep working after a rename, members-only notes kept from the public. |
| Contributors and coding agents | Code that is small, layered and tested, with one place for each rule. |

## Quality goals

| Priority | Goal | What it means here |
|---|---|---|
| 1 | Correctness of what is public | Drafts, scheduled notes, expired notes and members-only notes, and their images, never reach a reader who may not see them. |
| 2 | Reliable sync | Processing a note never fails the sync of that note. Problems become rows in `cms.issues`. |
| 3 | One model on both sides | The plugin and the database apply the same rules to the same settings, and tests keep them equal. |
| 4 | Easy to install and remove | One setup SQL, one removal SQL, pasted into the SQL editor. No Edge Functions, no dashboard steps. |
| 5 | Stable website API | Every change to the views and functions is versioned and caught by a test. |
| 6 | Maintainability | Few dependencies on unofficial APIs, a pure core, high test coverage. |

[[Quality requirements]] turns these goals into tests.
