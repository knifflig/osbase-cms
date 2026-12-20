---
title: Translate your site
description: "Publish your site in a second language: add the language, translate the home page and your notes with lang and translationOf, and fill its menus."
draft: false
audience: "[[intermediate]]"
order: 13
prev: "[[Rename a note without breaking links]]"
next: "[[Use the dashboard and complementary plugins]]"
date: 2026-12-19
---
This guide adds German to the English Crumb & Co site. Every translation is a note of its own, linked to the original with **translationOf**. Every address starts with its language code, so the English About page is at `/en/about` and the German one at `/de/ueber-uns`.

## Add the language

1. Open **Settings → SupaBase CMS → Website**. Under **Languages**, click **+**, type `de` into **Code** and click **Create**.

   The list now shows **Deutsch** below **English**, which is marked `main language`. The plugin filled in the name from the code. It also created the German home page `pages/home.de.md`, a draft (see below).

![[setup-site-settings.png|The Website settings with the address, the home page, icon, cover, links and the dropdown Language prefix, and the list Languages with English, marked en, main language, and Deutsch, marked de]]

2. Click **Deutsch** and check **Name**: the name your website shows in its list of languages (a language switcher). Then fill in **Title** and **Description**: the site's name and description in German.

![[website-language-de.png|The settings of the language Deutsch with the name Deutsch, the code de, the title Crumb & Co, a German description, the home page set to home.de, the list Names, Make main language and Delete the language de]]

If you leave **Title** or **Description** empty, the German site uses the main language's.

To remove a language, use **Delete** on its page; [[Folders and settings]] says what happens to its notes.

## Leave the main language without a prefix

If your English addresses should have no `/en`, for example because your old site had `/about`, set **Settings → SupaBase CMS → Website → Language prefix** to **All but the main language**. About is then at `/about` and the home page at `/`, German keeps `/de`, and the old addresses redirect to the new ones ([[Folders and settings#What changes do|Folders and settings]]). Tell whoever builds your website to expect English addresses without `/en` (in next-intl, `localePrefix: "as-needed"`).

## Change the main language

The first language in **Languages** is the main language: notes without **lang** are in it.

Before you switch, add **lang** to every note in the current main language, such as `lang: en`, including `pages/home.md`; otherwise those notes move to the new main language, addresses and all. Then drag the new language to the top of **Languages**, or open it and click **Make main language**. [[Folders and settings#What changes do|Folders and settings]] says how the addresses change; old ones redirect to the new ones.

Drag the other languages into the order a language switcher on your website should show.

## Translate the home page

When you added German, the plugin created `pages/home.de.md` with `lang: de` and `translationOf: "[[home]]"`, and set the language's **Home page** to `[[home.de]]`. Fill it in and untick **draft**:

`pages/home.de.md`:

```markdown
---
title: Startseite
description: Crumb & Co ist ein kleiner Backblog mit einfachen Brotrezepten für Anfänger, vom Sauerteig bis zum fertigen Laib.
lang: de
translationOf: "[[home]]"
draft: false
---
Willkommen bei Crumb & Co.
```

Its address is `/de`. Until it is published, `/de` sends visitors to the English home page, `/en`, with a temporary redirect.

To use another page as the German home page, set **Home page** on the language's page to a link to it, such as `[[Willkommen]]` (the note `pages/Willkommen.md`). It must be a page with `lang: de`; any other note gives the problem `bad-home`, and German uses the English home page. If you clear **Home page**, German uses the English home page too.

## Translate a page or post

1. Create the German note as usual, with **New note in…**. Give it a German file name, because the file name makes the address: `Über uns.md` becomes `ueber-uns`. A page that belongs in a menu goes into that menu's folder, like the original: `pages/main/Über uns.md`.
2. Add **lang** and point **translationOf** at the original:

`pages/main/Über uns.md`:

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
- For a page below another, let **up** point at the parent in the same language, or put it in the folder of a German folder note, so the German page sits below `/de/...`.
- Authors, categories and other entries translate the same way, with **lang** and **translationOf**.
- File names must stay unique across the vault, so the German note always needs a name of its own.

## Name the lists in German

The list of all posts, `/de/posts`, gets its title and description from the settings. Open **Settings → SupaBase CMS → Website → Languages → Deutsch**, and under **Names** click **posts**. Fill in **Title**, such as `Blog`, and **Description**. Do the same for each content base and collection whose list your website shows.

If you leave **Title** empty, the German list uses the English title from **Content bases → posts**, or the name `posts` if that is empty too. If you leave **Description** empty, it uses the English description.

## Fill the German menus

Every menu exists in every language of your site. You don't make a second menu: the German main menu is the menu `main` with the German pages.

- **Pages**: the German main menu lists the published pages with `lang: de` in `pages/main`, and the German footer those in `pages/footer`. Order them and leave pages out with **order** and **menu**, as in the main language.
- **Extra items**: each item has a **Language**. With **Every language**, it appears in this menu in every language. An item for a content base or a public collection leads to its German list there, such as `/de/posts`, and with an empty **Label** shows the list's German title from **Names**. An item for a note leads to the note's German translation when there is one, and to the note itself otherwise.

For example, the main menu has an item with the target `[[Feed your starter]]` and **Every language**. Once `Den Starter füttern.md` has `translationOf: "[[Feed your starter]]"` and is published, the German menu leads to `/de/posts/den-starter-fuettern`. Leave the item's **Label** empty, so each menu shows the title of the note it leads to; a label is the same in every language. To show an item in one language only, set its **Language**.

## Check the result

After a sync, open these views in the Supabase Table Editor:

- `cms_entries`: the German notes have `lang` `de` and addresses that start with `/de`. The `translations` column of each note lists the addresses of its other languages, for example `{"de": "/de/ueber-uns"}` on the English About page.
- `cms_site`: one row per language, with its name, title and description. `position` is the language's place in the list, and `main` is true for the first. `home_path` is the German home page, `/de`, or `/en` while the German one is not published.
- `cms_menus`: the rows of the German menus, with `lang` `de`.

A website uses them for a language switcher; see [[Read your content from a website]].
