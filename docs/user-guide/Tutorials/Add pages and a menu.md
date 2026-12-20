---
title: Add pages and a menu
description: Finish the home page with a photo, put an About page in the main menu, and add a link to your posts in the settings.
draft: false
audience: "[[beginner]]"
order: 3
prev: "[[Publish your first post]]"
date: 2026-12-19
---
In this tutorial you finish the home page of Crumb & Co, add an About page, and get a main menu with that page and a link to your posts. You need the post from [[Publish your first post]].

## Finish the home page

1. In Obsidian's file list, open `pages/home.md`. The plugin made this page when you installed it. Fill in **description**, for example `Crumb & Co is a small baking blog with simple bread recipes for beginners, from starter to loaf.`

2. Below the properties, write the line `Welcome to Crumb & Co. Start with [[Feed your starter]].` and untick **draft**.

![[pages-home-properties.png|The properties of the home page: title Home, a description and draft unticked]]

This note is the home page because the settings say so: **Settings → SupaBase CMS → Website → Home page** links to `[[home]]`. So it gets the address of your whole site in English, `/en`.

3. Now add a photo. Use any photo and name it `loaf.jpg`, so the line below works. Drag it from your computer onto the folder `pages/_attachments` in Obsidian's file list. Files in this folder are images for your pages, not pages. Then type this line into the home note, below the welcome line:

   `![[loaf.jpg|A round sourdough loaf on a wooden board]]`

   The text after `|` is the alt text. It describes the photo to people who cannot see it. Always add it: without it, the plugin reports a problem in the note.

![[pages-image-alt-text.png|The home note in source mode with the photo line and its alt text after the file name]]

In source mode, `pages/home.md` now reads like this:

```markdown
---
title: Home
description: Crumb & Co is a small baking blog with simple bread recipes for beginners, from starter to loaf.
draft: false
---
Welcome to Crumb & Co. Start with [[Feed your starter]].

![[loaf.jpg|A round sourdough loaf on a wooden board]]
```

## Add the About page

4. Run **SupaBase CMS: New note in…**, choose **Menu: main** and type the title `About`. The note goes into `pages/main`, the folder of the main menu. Fill in **description**, for example `Who bakes at Crumb & Co, and why this blog shares simple bread recipes.` Write a few lines about the blog and untick **draft**.

Notes in the folder `pages` are the fixed pages of your site, separate from your posts. Each menu has a folder of its own in `pages`, and every published page in that folder is in the menu. So About, now in `pages/main`, is in the main menu. The folder name is not part of the address: About is at `/en/about`.

The home page sits directly in `pages`, outside the menu folders, so it is in no menu. The folder `pages/footer` works like `pages/main` for the footer menu. Its pages Contact, Imprint and Privacy policy appear there once you fill them in and untick **draft**.

## Add a link to your posts

The menu can also have extra items that are not pages, such as a link to all your posts.

5. Open **Settings → SupaBase CMS → Pages**. Under **Menus**, click **main**.

![[pages-settings.png|The Pages settings with the folder pages, the button Create missing folders, an empty Properties list and the menus footer and main under Menus]]

6. Next to **Extra items**, click **+**, then click the new item, **New item**. Fill it in:
   - **Target**: type `posts` and pick it from the list. `posts` is where your posts live, so the item leads to the list of all posts.
   - **Label**: type `Blog`. This is the text the menu shows.
   - Leave **Order** at `10` and **Language** at **Every language**.

![[menu-extra-item-blog.png|The extra item Blog of the menu main with the target posts, the label Blog, the order 10 and the language Every language]]

## See the result

7. Run **SupaBase Jump: Sync now**. In your Supabase project, open the **Table Editor**:
   - `cms_entries` now also lists `Home` with the path `/en` and `About` with the path `/en/about`.
   - `cms_menus` lists two rows for the menu `main`: About with the path `/en/about` and Blog with `/en/posts`.

If Home or About is missing, check that you unticked **draft** in it and sync again. If About is missing only from `cms_menus`, check that it is in the folder `pages/main`.

[[Properties]] shows how to sort the menu with **order**, leave a page out with **menu** and put a page below another. [[Folders and settings]] describes the menu settings.

Crumb & Co now has a home page with a photo, an About page, a post and a main menu. From here, the [[How-to guides]] show you what else you can do, starting with [[Add an image to a note]] and [[Check your notes for problems]].
