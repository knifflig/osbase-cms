---
title: Write a series of posts
description: Link posts that are meant to be read in order, either as separate posts with previous and next links or as one post with several pages.
draft: false
audience: "[[intermediate]]"
order: 9
prev: "[[Add a content base]]"
next: "[[Write a multipage book]]"
date: 2026-12-19
---
A series is a few posts that readers should follow in order, such as a course in three parts. This guide turns three Crumb & Co posts into the series `Sourdough basics`: `Feed your starter`, `Mix the dough` and `Bake the loaf`.

You can build a series in two ways:

| | Separate posts | One multipage post |
|---|---|---|
| In lists of posts | Each part has its own row. | The series has one row, its start page. |
| Addresses | `/en/posts/mix-the-dough` | `/en/posts/sourdough-basics/mix-the-dough` |
| Good for | Parts that also make sense alone, published one by one | Parts that only make sense together, with an introduction |

Each part keeps its own **date** in both cases, so you can publish one part a week ([[Schedule a post]]).

Both ways need the feature **Multipage content**, which is off by default. While it is off, the CMS ignores **prev** and **next**, and **Check this note** reports them as `multipage-off`. Turn it on as [[Write a multipage book]] shows.

## Separate posts with previous and next links

Link each part to its neighbours with **prev** and **next**. Your website can show them as "Previous" and "Next" links ([[Read your content from a website]]).

1. Open the first part, `Feed your starter`, and run **SupaBase CMS: New chapter after this one**. Type `Mix the dough`. The plugin creates the new post next to it in `content/posts`, sets its **prev** to `Feed your starter` and sets the **next** of `Feed your starter` to the new post.
2. Open `Mix the dough` and run the command again for `Bake the loaf`.

If the parts exist already, add **prev** and **next** to them by hand with **Add property**. The first part has only **next**, the last only **prev**.

`content/posts/Mix the dough.md`:

```markdown
---
title: Mix the dough
description: Part two of Sourdough basics. Mix flour, water, salt and your active starter, then fold the dough every half hour.
date: 2026-12-26T09:00
draft: false
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
prev: "[[Feed your starter]]"
next: "[[Bake the loaf]]"
---
Mix the dough in the morning so it can rise during the day.
```

The website needs only one side of each pair, because **next** on one post implies **prev** on the other. Set both anyway, so each note shows its neighbours when you read it in Obsidian.

New posts start as drafts dated the moment you create them. Set the date of each part and untick **draft** when it is ready.

To let readers find all parts at once, give them the same tag, for example `sourdough-basics`. A website can then list the posts with that tag ([[Read your content from a website]]).

## One post with several pages

1. Run **SupaBase CMS: New multipage post in…**, choose **Content: posts** and type `Sourdough basics`. The plugin creates the folder `content/posts/Sourdough basics` with the start page `Sourdough basics.md`. Write an introduction on it.
2. Drag the three parts from `content/posts` into the folder `Sourdough basics`.
3. If the parts don't have **prev** and **next** yet, set them as above. Add **order** `1`, `2` and `3` if you want.

The parts now hang below the start page:

| Note | Address |
|---|---|
| `Sourdough basics/Sourdough basics.md` | `/en/posts/sourdough-basics` |
| `Sourdough basics/Feed your starter.md` | `/en/posts/sourdough-basics/feed-your-starter` |
| `Sourdough basics/Mix the dough.md` | `/en/posts/sourdough-basics/mix-the-dough` |
| `Sourdough basics/Bake the loaf.md` | `/en/posts/sourdough-basics/bake-the-loaf` |

`Feed your starter` was already online at `/en/posts/feed-your-starter`. That address now redirects to the new one ([[Rename a note without breaking links]]).

For a longer work with sections, see [[Write a multipage book]].
