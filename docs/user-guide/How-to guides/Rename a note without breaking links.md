---
title: Rename a note without breaking links
description: Rename a note, change its slug or move it, and let old addresses lead visitors to the new one. Add aliases for addresses from an old site.
draft: false
audience: "[[intermediate]]"
order: 12
prev: "[[Describe images with media notes]]"
next: "[[Translate your site]]"
date: 2026-12-19
---
You can rename a note or change its address at any time. The CMS remembers every address a published note has had, and each old address becomes a redirect to the new one. You write no redirect rules yourself.

## Rename the note

The address of a note comes from its file name, unless the note has a **slug**. For example, if you rename the post `Feed your starter.md` to `Feed your sourdough starter.md`, its address changes from `/en/posts/feed-your-starter` to `/en/posts/feed-your-sourdough-starter`.

1. Rename the file in Obsidian. Obsidian updates the links in your other notes if **Automatically update internal links** is on in its Files and links settings.
2. Wait until SupaBase Jump has synced the rename, then edit the note. The CMS recognises a renamed note by its unchanged content. If you rename and edit before the next sync, the old address may not redirect.

After the sync, `/en/posts/feed-your-starter` redirects to `/en/posts/feed-your-sourdough-starter`.

To give the file a new name but keep the old address, set **slug** to the last part of the old address before you rename:

```yaml
slug: feed-your-starter
```

## Change only the address

Change or add **slug**. The note stays the same file, so the old address redirects to the new one after the next sync. A slug may contain only `a-z`, `0-9` and single hyphens; other characters are changed to fit, and the note is reported as `bad-slug`.

Other changes move the address too, and the old one redirects in the same way:

- a new **up** on a page or on an entry of a nested collection, which puts it below another parent;
- with **Multipage content** on, moving a post into a multipage post, or a page into another section ([[Write a multipage book]]);
- a new **Address prefix** for the content base or collection ([[Add a content base]]);
- moving the file into another content base, such as from `content/posts` to `content/recipes`;
- a new **lang**, another main language, or another **Language prefix** in the settings ([[Translate your site]]).

Moving a note into a folder that has a folder note ([[Write a multipage book]]) puts it below that note and changes its address. This works in the pages folder and, with **Multipage content** on, in content bases.

Moving a page from one menu's folder to another, such as from `pages/main` to `pages/footer`, only changes its menu: the menu folder is not part of the address. Renaming a menu's **Key** in the settings moves its folder and changes no address either. With **Multipage content** on, moving a file into a folder of a content base that has no start page takes its address away (`missing-start-page`).

## Add addresses that never existed in the CMS

If the post had a different address on your old blog, list it in **aliases**. Each alias becomes one more redirect:

`content/posts/Feed your starter.md`:

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
aliases:
  - Feeding the starter
  - /blog/2019/starter
---
Feed your starter once a day with equal parts flour and water.
```

- An alias that starts with `/` is a complete address: `/blog/2019/starter` redirects to `/en/posts/feed-your-starter`.
- Any other alias replaces the last part of the address: `Feeding the starter` becomes `/en/posts/feeding-the-starter`.

## Check the redirects

After a sync, open the `cms_redirects` view in the Supabase Table Editor. Each row has `from_path`, `to_path`, `status` (always 301) and `lang`, the language of the note it leads to.

Some old addresses get no redirect:

- Addresses of notes that were never published. Only addresses a published note actually had are remembered.
- An old address that another published note now uses. The address stays with that other note. If that note moves later, the address redirects to it, not to your note.

Your website has to send visitors from an old address to the new one; [[Read your content from a website]] shows how. [[Addresses, links and redirects]] explains how addresses and their history work.
