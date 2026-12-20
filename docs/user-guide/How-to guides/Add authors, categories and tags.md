---
title: Add authors, categories and tags
description: Give posts an author page, sort them into nested categories and label them with tags, so visitors can browse your site.
draft: false
audience: "[[intermediate]]"
order: 6
prev: "[[Keep a note for signed-in readers]]"
next: "[[Create your own collection]]"
date: 2026-12-19
---
Show who wrote a post, sort posts into categories and label them with tags. Authors and categories are collections: folders of notes that your posts link to. Each note in a collection is called an entry, and authors and categories get a page of their own on your site.

Both collections come with the plugin, and so do the properties that link to them. Every content base, `posts` included, has **authors** (several entries of `authors`) and **category** (one entry of `categories`). You find them under **Settings → SupaBase CMS → Content bases → posts → Properties**. They are defaults: you can't delete or rename them, and their collection is fixed.

![[posts-base-settings.png|The settings of the content base posts with Name, Folder, Address prefix, Title and Description, the properties authors, category and audience, and the line Default saying that posts can't be deleted or renamed]]

## Add an author

1. Run **SupaBase CMS: New note in…**, choose **Collection: authors** and type `Mia Baker`. The note goes into `collections/authors`.
2. Fill in **description**. For a photo, put the image into `collections/_attachments` and link it in **cover**, with its alt text in **coverAlt**. List the author's profiles on other sites in **links**, one address per item.

`collections/authors/Mia Baker.md`:

```markdown
---
title: Mia Baker
description: Mia bakes bread at home in Leeds and writes about sourdough for beginners.
cover: "[[mia-baker.jpg]]"
coverAlt: Mia Baker smiling in her kitchen, with flour on her hands
links:
  - https://example.com/mia
---
I started baking during a long winter and never stopped.
```

Entries have no **draft** box: they are online as soon as they sync. To hide one, add the property `draft` and tick it.

Mia's page is at `/en/authors/mia-baker`.

## Add categories

A category can sit below another one, such as `Bread` below `Recipes`.

1. Run **New note in…**, choose **Collection: categories** and type `Recipes`.
2. With `Recipes` open, run **New page below this one** and type `Bread`. The new category gets `up: "[[Recipes]]"`, which puts it below `Recipes`.

`collections/categories/Recipes/Bread.md`:

```markdown
---
title: Bread
description: Recipes for bread, from a simple white loaf to a slow sourdough.
up: "[[Recipes]]"
---
```

The address follows **up**: `Bread` is at `/en/categories/recipes/bread`. You can nest as deep as you need.

## Link a post to them

In the post, fill in **authors**, **category** and **tags**:

`content/posts/Feed your starter.md`:

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
tags:
  - sourdough
  - starter
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
---
Feed your starter once a day with equal parts flour and water.
```

- **authors** is a list, so a post can have several.
- **category** takes one category. Pick the most specific one, here `Bread`; it already sits below `Recipes`.
- **tags** are plain words without `#`. They need no note of their own.

Each value of **authors** and **category** must link to a note in that collection's folder. Anything else, such as plain text or a link to a post, is left out and reported as `unknown-entry`. See [[Check your notes for problems]].

To link posts to a list of your own, such as reader levels, see [[Create your own collection]].
