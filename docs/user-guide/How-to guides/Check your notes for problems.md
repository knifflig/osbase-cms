---
title: Check your notes for problems
description: Find notes that will not publish as you expect, such as a missing description or image text or a broken link, and fix them.
draft: false
audience: "[[beginner]]"
order: 3
prev: "[[Unpublish or delete a note]]"
next: "[[Schedule a post]]"
date: 2026-12-19
---
Find and fix what keeps a note from publishing as you expect.

## Check in Obsidian

1. Open the command palette (Ctrl+P, or Cmd+P on a Mac).
2. Run **SupaBase CMS: Check this note** for the note you have open, or **SupaBase CMS: Check all content** for every note of your site.
3. Click a file name in the list to open that note, and fix it.

![[check-all-content-crumb.png|The Check: all content window listing two notes, each with a problem and its code in brackets]]

When everything is fine, the window says "No problems found."

## Fix the common problems

The code in brackets at the end of each line tells you what to do:

| Code | What to do |
|---|---|
| `missing-description` | Write a **description** of one or two sentences. |
| `description-length` | Make the description 50 to 160 characters long. |
| `missing-alt` | Describe the image. See [[Add an image to a note]]. |
| `missing-date` | Give the post a **date**. |
| `broken-link` | Fix the link's spelling, or remove the link. |
| `not-processed` | Move the note into `pages` or `content/posts`. Notes in other folders are not part of your site. |

Every other code is in [[Problem codes]].

## Check in Supabase

Some problems only appear in Supabase, for example two notes that want the same address. After a sync, `cms_issues` lists the problems Supabase finds, including these:

1. Run **SupaBase Jump: Sync now**.
2. Open your project in Supabase and go to the **Table Editor**.
3. In the list on the left, open `cms_issues`.

Each row names a note (`path`), a `code` and a `message`. Fix the note in Obsidian; the row disappears after the next sync.
