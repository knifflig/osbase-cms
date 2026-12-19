---
title: Add pages and a menu
description: Finish the home page with a photo, add an About page, and see your pages become the main menu, with a link to the blog added in the settings.
draft: false
audience: "[[beginner]]"
order: 3
prev: "[[Publish your first post]]"
date: 2026-12-19
---
In this tutorial you finish the home page of Crumb & Co, add an About page, and get a main menu with both pages and a link to your posts. You need the post from [[Publish your first post]].

## Finish the home page

1. In Obsidian's file list, open `pages/Home.md`. The plugin made this page when you installed it. Fill in **description**, for example `Crumb & Co is a small baking blog with simple bread recipes for beginners, from starter to loaf.` Below the properties, write the line `Welcome to Crumb & Co. Start with [[Feed your starter]].` and untick **draft**.

![[pages-home-properties.png|The properties of the Home page: title Home, a description, slug index and draft unticked]]

Notice the property **slug** with the value `index`. A page's slug is the last part of its address, and `index` makes this page the home page, at `/en`.

2. Now add a photo. Use any photo and name it `loaf.jpg`, so the line below works. Drag it from your computer onto the folder `pages/_attachments` in Obsidian's file list. Files in this folder are images for your pages, not pages. Then type this line into the Home note, below the welcome line:

   `![[loaf.jpg|A round sourdough loaf on a wooden board]]`

   The text after `|` is the alt text. It describes the photo to people who cannot see it. Always add it: without it, the plugin reports a problem in the note.

![[pages-image-alt-text.png|The Home note in source mode with the photo line and its alt text after the file name]]

In source mode, `pages/Home.md` now reads like this:

```markdown
---
title: Home
description: Crumb & Co is a small baking blog with simple bread recipes for beginners, from starter to loaf.
slug: index
draft: false
---
Welcome to Crumb & Co. Start with [[Feed your starter]].

![[loaf.jpg|A round sourdough loaf on a wooden board]]
```

## Add the About page

3. Run **Supabase CMS: New note in…**, choose **Pages** and type the title `About`. Fill in **description**, for example `Who bakes at Crumb & Co, and why this blog shares simple bread recipes.` Write a few lines about the blog and untick **draft**.

The plugin puts the note in the folder `pages`. Notes in this folder are the fixed pages of your site, separate from your posts. This one gets the address `/en/about`.

You don't add the pages to a menu yourself. Every published page in the folder `pages` is in the main menu, with the home page first. So the menu already has Home and About.

## Add a link to your posts

The menu can also have extra items that are not pages, such as a link to all your posts.

4. Open **Settings → Supabase CMS → Pages**. Under **Menus**, click **main**.

![[pages-settings.png|The Pages settings with the folder pages, an empty Properties list and the menu main under Menus]]

5. Next to **Extra items**, click **+**, then click the new item, **New item**. Fill it in:
   - **Target**: type `posts` and pick it from the list. `posts` is where your posts live, so the item leads to the list of all posts.
   - **Label**: type `Blog`. This is the text the menu shows.
   - Leave **Order** at `10` and **Language** at **Every language**.

![[menu-extra-item-blog.png|The extra item Blog of the menu main with the target posts, the label Blog, the order 10 and the language Every language]]

## See the result

6. Run **SupaBase Jump: Sync now**. In your Supabase project, open the **Table Editor**:
   - `cms_entries` now also lists `Home` with the path `/en` and `About` with the path `/en/about`.
   - `cms_menus` lists three rows for the menu `main`: Home with the path `/en`, About with `/en/about` and Blog with `/en/posts`.

If Home or About is missing, check that you unticked **draft** in it and sync again.

[[Properties]] shows how to sort the menu with **order**, leave a page out with **menu** and put a page below another. [[Folders and settings]] describes the menu settings.

Crumb & Co now has a home page with a photo, an About page, a post and a main menu. From here, the [[How-to guides]] show you what else you can do, starting with [[Add an image to a note]] and [[Check your notes for problems]].
