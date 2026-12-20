---
title: Unpublish or delete a note
description: Take a post or page off your website for a while by making it a draft again, or remove it for good by deleting the note.
draft: false
order: 2
---
Take a post or page off your website. Make it a draft if you might want it back, or delete it if you are done with it.

## Take a note offline for now

1. Open the note.
2. In its properties, tick **draft**.

![[draft-ticked-crumb.png|The properties of the post Mix the dough with the draft checkbox ticked]]

After the next sync (or **SupaBase Jump: Sync now**), the note is gone from your website. Its images are private again, unless another public note uses them. Your text stays in Obsidian. When you want the note back, untick **draft**.

## Remove a note for good

1. In Obsidian's file list, right-click the note.
2. Choose **Delete**.

SupaBase Jump syncs the deletion, and the note leaves your website.

## After the note is gone

- The note's address no longer leads anywhere, and the note is removed from lists and menus. If a menu item leads to it, the item and its sub-items disappear from the menu, and come back when you untick **draft**. If you deleted the note, remove the item under **Settings → SupaBase CMS → Pages → Menus**.
- Links to it from other notes stay in your text. If you deleted the note, run **Check all content** to find them: they show up as `broken-link`. See [[Check your notes for problems]].
- To send visitors of the old address to another note, add the old address to that note's **aliases**, for example `/en/posts/mix-the-dough`. [[Rename a note without breaking links]] shows how.
