---
title: Build your menus
description: Fill the header and footer menus with items and sub-items, let Autodiscover list the pages of a section, and keep the menus current.
draft: false
order: 12
---
Your site has two menus, `header` and `footer`. A menu shows exactly the items you list in the settings, in that order, and each item can have sub-items. This guide gives the Crumb & Co header a Baking guide with its pages as sub-items. [[Add pages and a menu]] shows how to add a first item.

The Baking guide is a section: a folder in `pages` with a note of its own name inside it, called a folder note. The other pages in the folder sit below it.

```text
pages/Baking guide/
├── Baking guide.md     /en/baking-guide
├── Tools.md            /en/baking-guide/tools
├── Flours.md           /en/baking-guide/flours
└── Ovens.md            /en/baking-guide/ovens
```

## Add an item

1. Open **Settings → SupaBase CMS → Pages**. Under **Menus**, click **header**.
2. Click **+** next to **Items** (its tooltip says **Add item**), then click the new item, **New item**.
3. In **Target**, start typing and pick the note `Baking guide`. The plugin writes its vault path, `pages/Baking guide/Baking guide.md`.
4. Leave **Label** empty, so the menu shows the page's title. Leave **Language** at **Every language**.

A target can also be a content base such as `posts`, which leads to the list of all posts, a collection whose entries have their own pages, such as `authors`, or a web address. Drag the items into the order the menu should show.

## Fill the sub-items

5. On the item's page, click **Autodiscover**. Its icon turns while it works.

![[menu-item-autodiscover.png|The menu item Baking guide with Target, Label, Language, the Autodiscover button and the sub-items Tools, Flours and Ovens]]

Autodiscover lists the other notes in the target's folder, and the folder note of each subfolder, as sub-items. It sorts them by **order**, then by title. Notes deeper in the section are not added: a menu has only items and sub-items.

![[menu-header-crumb.png|The settings of the header menu with its key and the items About, Baking guide with 3 sub-items, and Blog]]

Use Autodiscover on a section's folder note. On a page that sits directly in `pages`, it would list every page there. If the target is not a note in a folder, such as `posts` or a web address, an alert says that Autodiscover needs a note in a folder.

To add a sub-item by hand, click **+** next to **Sub-items** (its tooltip says **Add sub-item**) and fill in **Target** and **Label**. Drag sub-items to reorder them.

## Keep the sub-items current

When you add or remove pages in the section, click **Autodiscover** again. A page you rename or move in Obsidian keeps its sub-item, because the plugin updates the path.

- New pages are always added, at the end of the list. Drag them into place.
- If nothing changed, a notice says "The sub-items are up to date."
- If sub-items would be removed or changed, a window asks first. Tick **Remove entries that no longer exist** to drop sub-items whose note is no longer in the folder. Tick **Overwrite changed entries** to clear the labels you typed, so those sub-items show their note's title. Then click **Apply**.

Sub-items you added by hand that lead somewhere outside the folder are never removed.

## Fill the footer

While the footer has no items, **Autosetup** on the **Pages** page creates the draft pages `pages/Contact.md`, `pages/Imprint.md` and `pages/Privacy policy.md` and lists them in the footer. Fill them in and untick **draft** to show them.

For a menu of your own, such as a sidebar, click **+** next to **Menus** and type its key. Your website asks for a menu by its key. You can't delete `header` and `footer`.

## Check the menus

After a sync, open `cms_menus` in the Supabase Table Editor. Items have `depth` 0, sub-items `depth` 1.

- An item that leads to a draft, a scheduled or expired note, or a members-only note is left out for readers who can't see that note, together with its sub-items. A sub-item is left out the same way. Both appear once the reader may see the note.
- A target that does not exist, for example after you deleted the note or renamed it outside Obsidian, is left out too. `cms_issues` names it as `broken-link`, for example `Menu header, item 4.3: "pages/Nope.md" does not exist.` Here 4.3 is the third sub-item of the fourth item. Set the item's **Target** to the note's current path, or delete the item ([[Rename a note without breaking links]]).

[[Translate your site]] shows how the menus work in other languages, and [[Read your content from a website]] how a website reads them.
