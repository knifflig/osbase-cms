---
title: Add a content base
description: Add a second kind of content, such as news or recipes, with its own folder and addresses.
date: 2026-12-19
draft: false
audience: "[[intermediate]]"
order: 8
prev: "[[Create your own collection]]"
next: "[[Write a series of posts]]"
---
A content base is a kind of content with its own folder and its own addresses. Every vault starts with one, `posts`. This guide adds `recipes` to Crumb & Co, so recipes live apart from the blog posts and get addresses such as `/en/recipes/overnight-white-loaf`.

## Add the base

1. Open **Settings → Supabase CMS → Content bases** and click **+** next to **Content bases** (its tooltip says **Add content base**).
2. Type `recipes` and click **Create**. The plugin creates the folder `content/recipes`.
3. Click **recipes** to open its settings.

![[content-base-recipes-settings.png|The settings of the content base recipes with its name, folder, address prefix, title, description, the properties authors, category and audience, and a Delete button]]

**Address prefix** sets the part of each address after the language: `recipes` gives `/en/recipes/<slug>`. Changing **Folder** moves the folder with its notes.

**Title** and **Description** are the heading and introduction of the list of all recipes, `/en/recipes`, such as `Recipes` and `Tried and tested bakes from the Crumb & Co kitchen.` Without a title, the list is called `recipes`. For other languages, fill them in under **Names** on the language's page in **Website → Languages** ([[Translate your site]]).

## Give it link properties

A link property is a property whose values link to the entries of a collection. Like posts, every new base already has **authors** and **category** ([[Add authors, categories and tags]]).

Add the others the base needs. Crumb & Co's posts have **audience** ([[Create your own collection]]), so recipes get it too:

4. Click **+** next to **Properties**, type `audience` and click **Create**.
5. Open `audience`, check that **Collection** says `audience` and leave **Several entries** off. When a collection has the same name as the property, the plugin picks it for you.

## Write the first recipe

6. Run **Supabase CMS: New note in…** and choose **Content: recipes**. The new note has the same starting properties as a post, including **authors**, **category** and **audience**.

`content/recipes/Overnight white loaf.md`:

```markdown
---
title: Overnight white loaf
description: A simple white loaf with commercial yeast that rises in the fridge overnight and bakes before breakfast.
date: 2026-12-19T09:00
draft: false
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
audience: "[[beginner]]"
---
Mix 500 g flour, 350 g water, 10 g salt and 2 g dry yeast.
```

Recipes follow the same rules as posts: they need a **date** and stay private while **draft** is ticked. The address is `/en/recipes/overnight-white-loaf`. A folder in `content/recipes` with a note of its own name is a recipe of several pages, as for posts ([[Write a multipage book]]).

If you have already created the dashboard ([[Use the dashboard and optional plugins]]), it has no Recipes view yet. Delete `CMS.base` and run **Create dashboard** again. Your website also has to ask for the new base, with `base` = `recipes` ([[Read your content from a website]]). To link the list of recipes from your menu, add an extra item with the target `recipes` ([[Add pages and a menu]]).

## Remove a base

Open the base's settings and click **Delete** at the bottom, then confirm. This only removes the base from the settings. The folder and its notes stay in your vault, but they are no longer published, and their addresses stop working. If you add the base again, they come back.

You can't delete `posts`. Its page says **Default** instead of showing a **Delete** button.

If you only want another address, change **Address prefix** instead. The old addresses then redirect to the new ones ([[Rename a note without breaking links]]).
