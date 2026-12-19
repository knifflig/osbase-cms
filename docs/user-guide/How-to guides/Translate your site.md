---
title: Translate your site
description: "Publish your site in a second language: add the language in the settings, translate notes with lang and translationOf, and fill its menu."
draft: false
audience: "[[intermediate]]"
order: 13
prev: "[[Rename a note without breaking links]]"
next: "[[Use the dashboard and optional plugins]]"
date: 2026-12-19
---
This guide adds German to the English Crumb & Co site. Every translation is a note of its own, linked to the original with **translationOf**. Every address starts with its language code, so the English About page is at `/en/about` and the German one at `/de/ueber-uns`.

## Add the language

1. Open **Settings → Supabase CMS → Website**. Under **Languages**, click **+**, type `de` into **Code** and click **Create**.

   The list now shows **Deutsch** below **English**, which is marked `main language`. The plugin filled in the name from the code.

![[setup-site-settings.png|The Website settings with the address, icon, cover, links and the dropdown Language prefix, and the list Languages with English, marked en, main language, and Deutsch, marked de]]

2. Click **Deutsch** and check **Name**: the name your website shows in its list of languages (a language switcher). Then fill in **Title** and **Description**: the site's name and description in German.

![[website-language-de.png|The settings of the language Deutsch with the name Deutsch, the code de, the title Crumb & Co, a German description, Make main language and Delete the language de]]

If you leave **Title** or **Description** empty, the German site uses the main language's.

To remove a language, use **Delete** on its page; [[Folders and settings]] says what happens to its notes.

## Leave the main language without a prefix

By default every language has its prefix, the main language too. If your English addresses should have none, for example because your old site had `/about`, open **Settings → Supabase CMS → Website** and set **Language prefix** to **All but the main language**. English addresses then lose `/en`: About is at `/about` and the home page at `/`. German keeps `/de`. After the next sync, the old addresses redirect to the new ones. Tell whoever builds your website: it has to expect English addresses without `/en` (in next-intl, `localePrefix: "as-needed"` instead of `"always"`).

## Change the main language

The first language in **Languages** is the main language: notes without **lang** are in it.

Before you switch, add **lang** to every note in the current main language, such as `lang: en`. Otherwise those notes move to the new main language, and their addresses with them: with the default **Language prefix**, `/en/about` becomes `/de/about`. Then drag the new language to the top of **Languages**, or open it and click **Make main language**. The settings go back to the list, which now shows that language first, marked `main language`. Old addresses of published notes redirect to the new ones.

Drag the other languages into the order a language switcher on your website should show.

## Translate a page or post

1. Create the German note as usual, with **New note in…**. Give it a German file name, because the file name makes the address: `Über uns.md` becomes `ueber-uns`.
2. Add **lang** and point **translationOf** at the original:

`pages/Über uns.md`:

```markdown
---
title: Über uns
description: Wer hinter Crumb & Co steht und warum Mia Baker jeden Samstag Sauerteigbrot backt.
draft: false
lang: de
translationOf: "[[About]]"
---
Wir backen seit 2019 jeden Samstag Brot.
```

This page gets the address `/de/ueber-uns`. A German post `Den Starter füttern.md` gets `/de/posts/den-starter-fuettern`.

- Point every translation at the original note, never at another translation. A French note that points at the German one is not grouped with the English original.
- For a German home page, create a page such as `Startseite.md` with `slug: index` and `lang: de`. Its address is `/de`.
- For a page below another, let **up** point at the parent in the same language, or put it in the folder of a German folder note, so the German page sits below `/de/...`.
- Authors, categories and other entries translate the same way, with **lang** and **translationOf**.
- File names must stay unique across the vault, so the German note always needs a name of its own.

## Fill the German menu

Every menu exists in every language of your site. You don't make a second menu: the German main menu is the menu `main` with the German pages.

- **Pages**: with **Include the pages** on, the German menu lists the published pages with `lang: de`, with the German home page first. Order them and leave pages out with **order** and **menu**, as in the main language.
- **Extra items**: each item has a **Language**. With **Every language**, it is in every menu. An item for a content base or a public collection leads to its German list there, such as `/de/posts`. An item for a note always leads to that note, so give a note item the note's language, and add a second item for the translation.

For example, if the menu has an item for the post `Feed your starter`, set its **Language** to `en`. Then add an item with the target `[[Den Starter füttern]]`, an empty **Label** so the menu shows the German title, **Order** `20` and the **Language** `de`.

![[menu-extra-item-de.png|The extra item Den Starter füttern of the menu main with the target Den Starter füttern, an empty label, the order 20 and the language de]]

## Check the result

After a sync, open these views in the Supabase Table Editor:

- `cms_entries`: the German notes have `lang` `de` and addresses that start with `/de`. The `translations` column of each note lists the addresses of its other languages, for example `{"de": "/de/ueber-uns"}` on the English About page.
- `cms_site`: one row per language, with its name, title and description. `position` is the language's place in the list, and `main` is true for the first.
- `cms_menus`: the rows of the German menu, with `lang` `de`.

A website uses them for a language switcher; see [[Read your content from a website]].
