---
title: Add pages and a menu
description: Finish the home page with a photo, add an About page, and put it and a link to your posts in the header menu.
draft: false
order: 3
---
In this tutorial you finish the home page of Crumb & Co, add an About page, and build the header menu, the menu at the top of your website, with that page and a link to your posts. You need the post from [[Publish your first post]].

## Finish the home page

1. In Obsidian's file list, open `pages/home.md`. The plugin made this page when you installed it. Fill in **description**, for example `Crumb & Co is a small baking blog with simple bread recipes for beginners, from starter to loaf.`

2. Below the properties, write the line `Welcome to Crumb & Co. Start with [[Feed your starter]].` and untick **draft**.

![[pages-home-properties.png|The properties of the home page: title Home, a description and draft unticked]]

This note is the home page because the settings say so: **Settings → SupaBase CMS → Website → Home page** is `pages/home.md`. So it gets the address of your whole site in English, `/en`.

3. Now add a photo. Use any photo and name it `loaf.jpg`. Drag it from your computer into the home note, below the welcome line. Obsidian saves the photo in `pages/_attachments`, the folder for your pages' images, and adds the line `![[loaf.jpg]]`. Change that line to:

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

4. Run **SupaBase CMS: New note in…**, choose **Pages** and type the title `About`. The note goes into the folder `pages`. Fill in **description**, for example `Who bakes at Crumb & Co, and why this blog shares simple bread recipes.` Write a few lines about the blog and untick **draft**.

Notes in the folder `pages` are the fixed pages of your site, separate from your posts. About gets the address `/en/about`. A page is in a menu only when the menu lists it, so About is in no menu yet.

## Build the header menu

5. Open **Settings → SupaBase CMS → Pages**. Under **Menus**, click **header**. Click **+** next to **Items** (its tooltip says **Add item**), then click the new item, **New item**. In **Target**, type `pages/About.md` and pick it from the list. Leave **Label** empty: the menu then shows the page's title, About.

![[menu-item-about.png|The menu item About in the header menu with the target pages/About.md, an empty label, Language set to Every language, the Autodiscover button and an empty list of sub-items]]

6. Go back to **header** and click **+** next to **Items** again. In **Target**, type `posts` and pick it from the list. `posts` is where your posts live, so the item leads to the list of all your posts. Type `Blog` into **Label**.

![[menu-header-items.png|The header menu with the items About and Blog under Items]]

The menu shows its items in the order of this list. To change the order, drag an item.

The footer menu works the same way. The plugin already listed Contact, Imprint and Privacy policy there. They appear once you fill them in and untick **draft**.

## See the result

7. Run **SupaBase Jump: Sync now**. In your Supabase project, open the **Table Editor**:
   - `cms_entries` now also lists `Home` with the path `/en` and `About` with the path `/en/about`.
   - `cms_menus` lists two rows for the menu `header`: About with the path `/en/about` and Blog with `/en/posts`.

If Home or About is missing, check that you unticked **draft** in it and sync again. If About is missing only from `cms_menus`, check its **Target** in the header menu.

[[Build your menus]] shows sub-items and Autodiscover step by step.

Crumb & Co now has a home page with a photo, an About page, a post and a header menu. From here, the [[How-to guides]] show you what else you can do, starting with [[Add an image to a note]] and [[Check your notes for problems]].
