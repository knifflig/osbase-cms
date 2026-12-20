---
title: Publish your first post
description: Write one post in Obsidian, untick draft, sync it, and find it in your Supabase project as published content.
draft: false
order: 2
---
In this tutorial you write the first post of Crumb & Co, publish it, and find it in your Supabase project. You need the setup from [[Set up SupaBase CMS]].

## Write the post

1. Open the command palette (Ctrl+P, or Cmd+P on a Mac) and run **SupaBase CMS: New note in…**. A list asks where the new note should go. Choose **Content: posts**, type the title `Feed your starter` and click **Create**.

![[post-new-note-command.png|The list of SupaBase CMS: New note in… with Content: posts selected]]

The plugin creates the note in the folder `content/posts` and opens it. The note already has the properties a post starts with. You fill in only a few of them now and leave the others empty. **date** holds the moment you created the post, and **draft** is ticked. A draft stays private until you untick it.

2. Fill in **description** with one or two sentences, for example `How to feed a sourdough starter so it is bubbly and ready on baking day.` Your website shows this text in lists of posts and in search results. Below the properties, write the post itself. A few lines are enough.

## Publish it

3. Untick **draft**. Leave **date** as it is: it tells the website when the post was published.

![[post-properties-draft-off.png|The properties of the post Feed your starter with a description filled in and draft unticked]]

If you switch to source mode, you see the note as plain text. Without the empty properties, `content/posts/Feed your starter.md` now reads like this:

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
---
Feed your starter once a day with equal parts flour and water. When it has doubled after a few hours, it is ready for baking.
```

4. Run **SupaBase CMS: Check this note**. A window opens and says `No problems found.` If it lists a problem instead, it tells you what to change in the note.

## Find it in Supabase

5. Run **SupaBase Jump: Sync now**. SupaBase Jump copies the note into your Supabase project, and the database turns it into website content.
6. In your Supabase project, open the **Table Editor** and select `cms_entries`. You see a row with the title `Feed your starter`, the path `/en/posts/feed-your-starter` and draft `false`.

The path is the post's address. It starts with the language, `en` for English, and ends with the note's name in lower case, with hyphens instead of spaces. The Table Editor shows your drafts too: a row with draft `false` is published.

If there is no row, check that the note is in the folder `content/posts` and run **SupaBase Jump: Sync now** again. If the row says draft `true`, untick **draft** in the note and sync again.

You have published your first post. Next: [[Add pages and a menu]].
