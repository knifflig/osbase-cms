---
title: Create your own collection
description: Make a list of your own, such as reader levels, and link posts to its entries.
draft: false
order: 7
---
Authors and categories are two collections the plugin sets up for you. You can add your own. This guide gives Crumb & Co a collection `audience` with three entries, `beginner`, `intermediate` and `expert`, so each post can say which bakers it is for.

## Add the collection

1. Open **Settings → SupaBase CMS → Collections** and click **+** next to **Collections** (its tooltip says **Add collection**).
2. Type `audience` and click **Create**. The plugin creates the folder `collections/audience`.
3. Click the new collection to open its settings.

A new collection starts with these settings:

- **Entries get their own pages** is off. The website still gets each entry's title and slug wherever a post links to it, and the whole entry from `cms_collections`. Switch it on if every entry should have a page, like an author page; **Address prefix** then sets the start of its address, for example `/en/audience/beginner`.
- **Entries can nest** is off. Switch it on if entries should sit below each other with `up`, like categories.
- **Attachments folder** is `_attachments`. Images you add to an entry go into `collections/audience/_attachments`.

## Give the entries their own fields

Every entry has a **title** and a **description**, and every collection has the property **links**, a list of addresses such as an author's profiles. **links** is a default: you can't delete it or change its type. For more fields, add properties to the collection, each with a type.

4. Click **+** next to **Properties**, type `skills` and click **Create**.
5. Open `skills` and set **Type** to **List**.

![[collection-audience-settings.png|The settings of the collection audience with Entries get their own pages switched off, the Attachments folder _attachments, Entries can nest switched off, an empty title and description, the properties links and skills, both List]]

The types are the ones Obsidian uses: Text, List, Number, Checkbox, Date and Date and time. A value of the wrong type is left out and reported as `bad-value`.

## Write the entries

6. Run **SupaBase CMS: New note in…**, choose **Collection: audience** and type `beginner`. Repeat for `intermediate` and `expert`.

`collections/audience/beginner.md`:

```markdown
---
title: Beginner
description: You have never baked bread, or only from a packet mix.
skills:
  - Knead a simple dough
---
```

Entries are online as soon as they sync. Note names must be unique in the vault, so if another note is already called `beginner`, give the entry another file name.

## Link posts to the entries

7. Open **Settings → SupaBase CMS → Content bases** and click **posts**.
8. Click **+** next to **Properties**, type `audience` and click **Create**.
9. Open `audience` and check that **Collection** says `audience`. Leave **Type** at **Single entry**, so a post has one audience. Choose **List** if a post can have several.

![[posts-property-audience.png|The property audience of the posts base with the collection audience and the type Single entry]]

10. Run **SupaBase CMS: Set property types**, so Obsidian shows the right editor for each property: `audience` as one value, or as a list if you chose **List**, and `skills` as a list ([[Use the dashboard and complementary plugins]]).

Now a post can name its audience:

`content/posts/Feed your starter.md`:

```markdown
---
title: Feed your starter
description: How to feed a sourdough starter so it is bubbly and ready on baking day.
date: 2026-12-19T09:00
draft: false
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
audience: "[[beginner]]"
---
Feed your starter once a day with equal parts flour and water.
```

New posts get an empty **audience** property from now on.

## When a value is not an entry

Only notes in `collections/audience` count. If a post says `audience: guru`, or links to a note somewhere else, the value is left out and **Check this note** reports `unknown-entry`. Create the entry first, then link it.

Your website reads the audience of each post in the column `relations` of `cms_entries` and the entries themselves in `cms_collections`; see [[Read your content from a website]].

## Remove a collection or a property

Open the collection, or one of its properties, and click **Delete** at the bottom of its page. Confirm in the window that opens.

- Deleting a collection only removes it from the settings. Its folder and entries stay in your vault, but they are no longer published, and properties that link to it stop working.
- Deleting a property of a collection leaves the values in the entries, but they are no longer published.

`authors`, `categories` and `media`, and the property **links**, are defaults. Their pages say **Default** instead of showing a **Delete** button.
