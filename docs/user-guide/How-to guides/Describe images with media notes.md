---
title: Describe images with media notes
description: Write the alt text, caption and credit of an image once, in a media note, and use them on every page that shows the image.
draft: false
audience: "[[intermediate]]"
order: 11
prev: "[[Write a multipage book]]"
next: "[[Rename a note without breaking links]]"
date: 2026-12-19
---
If one photo appears in several notes, describe it once in a media note. Its alt text, caption and credit then go with the image wherever you embed it. Media notes are the entries of the built-in collection `media`, in `collections/media`.

## Create the media note

1. In the file list, right-click the image, for example `loaf.jpg` in `pages/_attachments`, the photo on your home page.
2. Choose **Describe in a media note**.

![[media-note-file-menu.png|The file menu of the image loaf.jpg with Describe in a media note selected]]

If the image is open in a tab, you can run **SupaBase CMS: Describe this attachment (media note)** instead.

The plugin creates `collections/media/loaf.md`, links it to the image and opens it. For images it fills in `width` and `height` in pixels. For some formats, such as HEIC, it cannot read the size, so these two stay empty.

## Fill it in

Write the alt text, and a caption and credit if you want them:

`collections/media/loaf.md`:

```markdown
---
file: "[[loaf.jpg]]"
alt: A round sourdough loaf with a dark, cracked crust on a wooden board
caption: The loaf from the last part of Sourdough basics.
credit: Mia Baker
width: 1600
height: 1067
---
```

A media note needs no title, date or **draft**. It has no page of its own, and the website sees it only while a public note uses its image.

## Embed the image without alt text

In your posts and pages, you can now leave the alt text out:

```markdown
![[loaf.jpg]]
```

The same goes for **coverAlt** and **bannerAlt** when **cover** or **banner** is this image. **Check all content** no longer reports `missing-alt` for it.

If a note gives its own alt text, for example `![[loaf.jpg|The loaf, cut open]]`, that note uses its own text, and every other note uses the media note's.

Write one media note per image. If there are two, the website uses the one whose path comes first in alphabetical order.

## Where the website finds it

Your website gets the media note's alt text wherever a note gives none, in the same places as a note's own alt text. The caption, credit and size are in `cms_media`, and `cms_resolve` returns these rows together with the note that uses the image. [[Read your content from a website]] shows how to use them, and [[Database views]] lists the columns.
