---
title: Add an image to a note
description: Put an image in the text of a note, or give a post a cover image, with a short description for readers who cannot see it.
draft: false
audience: "[[beginner]]"
order: 1
next: "[[Unpublish or delete a note]]"
date: 2026-12-19
---
Show an image on your website, in the text of a note or as its cover. Every image needs a short description, called alternative text (alt text). People who cannot see the image hear or read it instead.

## Put the image in the attachments folder

Keep your images in a folder called `_attachments`. Images for posts go into `content/_attachments`, images for pages into `pages/_attachments`.

1. Drag the image file from your computer onto the `_attachments` folder in Obsidian's file list on the left. For the post `Feed your starter`, that is `content/_attachments`.

If you don't see an `_attachments` folder, open the command palette (Ctrl+P, or Cmd+P on a Mac) and run **Supabase CMS: Create missing folders**.

## Show it in the text

2. In the note, type `![[` where the image should appear and pick the image from the list.
3. Before the closing `]]`, type `|` and a short description:

```markdown
![[loaf.jpg|A round sourdough loaf on a wooden board]]
```

![[image-embed-alt-text.png|A note in Obsidian with an image line that ends in a short description]]

## Or use it as the cover

The cover is the picture next to the post in lists and when someone shares the link. New posts already have the two properties for it.

1. In the note's properties, click the value of **cover**, type `[[` and pick the image.
2. In **coverAlt**, type its description.

![[cover-properties-crumb.png|The properties of the post Feed your starter with cover set to loaf.jpg and coverAlt filled in]]

## When the image goes online

The image becomes public together with the note, after the next sync. While the note is a draft, the image stays private. [[Images and privacy]] explains why.

If you forget the description, the command **Check this note** shows the problem `missing-alt` ([[Check your notes for problems]]). If you use the same image in several notes, you can describe it once instead: [[Describe images with media notes]].
