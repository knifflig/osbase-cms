---
title: Properties
description: Every property SupaBase CMS reads, the built-in ones by kind of note, the link properties to collections and the typed properties of collections.
draft: false
audience: "[[intermediate]]"
order: 2
prev: "[[Folders and settings]]"
next: "[[Commands]]"
date: 2026-12-19
---
This page lists every property SupaBase CMS reads: the built-in properties for each kind of note, and the two kinds of properties you register in the settings.

## Which properties count

A note's properties count when they are:

- built in for its kind of note (page, content note, collection entry or media note), listed below;
- link properties registered for its area: on the **Pages** page for pages, or on its content base;
- typed properties registered on its collection, for entries.

These properties of Obsidian and of complementary plugins such as Pretty Properties are allowed and ignored: `cssclasses`, `cover_shape`, `cover_position`, `banner_position`, `publish`, `permalink`. Any other property is not published, and **Check this note** reports it as `not-registered`. The reasons are in [[Why only registered properties count]].

## Values

- Values are flat: text, number, checkbox, date, or a simple list. SupaBase Jump does not keep nested values intact.
- Write links in quotes: `up: "[[About]]"`, list items `- "[[Mia Baker]]"`. Without quotes, YAML reads `[[Mia Baker]]` as a list inside a list.
- A link can be a wikilink (with a heading or a label: `"[[Bread|Bread recipes]]"`), a markdown link, a vault path, or a URL. A property that takes one link uses the first value of a list.
- Dates are `YYYY-MM-DD`, optionally with a time: `2026-12-19T09:00` or `2026-12-19 09:00`, optionally with seconds. Obsidian's date-and-time property writes the first form. A time without a time zone is read in the database's time zone. Anything else gives `bad-date` and counts as empty.
- Checkboxes: write `true` or `false`.

Links resolve as in Obsidian. [[Addresses, links and redirects]] explains the rules.

## Built-in properties

"Type" is the property type in Obsidian. **Set property types** sets it for you; `tags` and `aliases` keep Obsidian's own types (see [[Commands]]). The kinds are page (P), content note (C), collection entry (E) and media note (M).

### Identity and text

| Property | Type | Kinds | Meaning | When empty |
|---|---|---|---|---|
| `title` | Text | P, C, E, M | Title shown on the site. On pages and content notes at most 60 characters, or set `metaTitle`. | The file name; `missing-title`, except on media notes. |
| `slug` | Text | P, C, E | Last part of the address. Only `a-z`, `0-9` and single hyphens. A home page has the language's own address instead, such as `/en` ([[Folders and settings]]). | The file name, slugified: lower case, `ä ö ü ß` as `ae oe ue ss`, every other run of characters outside `a-z0-9` as one hyphen. |
| `description` | Text | P, C, E | Summary for lists, search results and social cards. On pages and content notes 50 to 160 characters. | Nothing; `missing-description` on pages and content notes. |
| `excerpt` | Text | P, C | Teaser for lists. | The first paragraph as plain text, at most 300 characters. |
| `lang` | Text | P, C, E | Language code, e.g. `en` or `de`. | The main language: the first under **Website → Languages**. |
| `translationOf` | Text (link) | P, C, E | The note this one translates. | Nothing. |
| `aliases` | Aliases | P, C, E | Former names or paths. Each becomes a redirect to the note. | Nothing. |

### Publishing

| Property | Type | Kinds | Meaning | When empty |
|---|---|---|---|---|
| `draft` | Checkbox | P, C, E | A draft is never public. New pages and content notes start with `draft: true`. | Pages and content notes: draft. Entries: live. |
| `date` | Date & time | P, C, E | Publish date. A future date schedules the note. | Content notes are never public without it (`missing-date`). Pages and entries are public without one. |
| `updated` | Date & time | P, C | Date of the last substantial change. | Nothing. |
| `expires` | Date & time | P, C, E | The note is hidden again from this moment. | Never expires. |
| `access` | Text | P, C, E | Who may read the published note: `public` (anyone) or `members` (signed-in readers only). Any other value is reported as `bad-value`, and the note counts as `members`. | `public`. |
| `featured` | Checkbox | P, C | Highlight in lists. | `false`. |

What else a note needs to be public is in [[What is public and when]]. How to use `access`: [[Keep a note for signed-in readers]].

### Images

| Property | Type | Kinds | Meaning | When empty |
|---|---|---|---|---|
| `cover` | Text (link) | P, C, E | Image for cards and social media (Pretty Properties cover). | Nothing. |
| `coverAlt` | Text | P, C, E | Alternative text of the cover. | A label in the `cover` link, else the `alt` of the image's media note; without either, `missing-alt`. |
| `banner` | Text (link) | P, C, E | Large image at the top of the page (Pretty Properties banner). | Nothing. |
| `bannerAlt` | Text | P, C, E | Alternative text of the banner. | As `coverAlt`. |
| `icon` | Text | P, C, E | An emoji, a Lucide icon name, or an image (Pretty Properties icon). It counts as an image when it is a link, a URL, or a file name ending in `png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `svg` or `ico`. | Nothing. |

A link in `cover`, `banner`, `ogImage` or an image `icon` must point to an attachment, not to a note (`missing-media` otherwise).

### Search engines

| Property | Type | Kinds | Meaning | When empty |
|---|---|---|---|---|
| `metaTitle` | Text | P, C, E | Title for search engines, at most 60 characters. | The 60-character check uses `title`, else the file name (`title-length` on pages and content notes). |
| `canonical` | Text | P, C, E | The original URL, if the content first appeared elsewhere. | Nothing. |
| `noindex` | Checkbox | P, C, E | Asks search engines not to index the page. | `false`. |
| `ogImage` | Text (link) | P, C, E | Social image, if it should differ from `cover`. | `cover`. |

### Tags, order and navigation

`next`, `prev` and `same` work only with the feature **Multipage content** on (Settings → SupaBase CMS → **Features**). While it is off, each one you use is ignored and reported as `multipage-off`, on pages and entries too. `up` works either way. With it on, the pages of a multipage post nest by folder: below the start page, or below the folder note of their section ([[Folders and settings]]).

| Property | Type | Kinds | Meaning | When empty |
|---|---|---|---|---|
| `tags` | Tags | P, C, E | Tags, without `#`. The tag lists count pages and content notes. | Nothing. |
| `order` | Number | P, C, E | Position among notes with the same parent, lowest first. | Sorted as `0`. |
| `up` | Text (link) | P, E | Parent note. Nests a page below another page, and an entry below an entry of the same collection if **Entries can nest** is on. An `up` to any other note does not nest. Content notes nest by folder instead, so on them `up` is `not-registered`. | Pages: the folder note of the nearest folder above, else top level. Entries: top level. |
| `menu` | Checkbox | P | `false` leaves the page and its sub-pages out of its menu. | `true`: a published page in a menu's folder, such as `pages/main`, appears in that menu, down to the third level. |
| `next` | Text (link) | P, C, E | The next note, e.g. the next chapter. Needs **Multipage content**. | Taken from another note's `prev` that points here. |
| `prev` | Text (link) | P, C, E | The previous note. Needs **Multipage content**. | Taken from another note's `next` that points here. |
| `same` | List (links) | P, C, E | Related notes. Needs **Multipage content**. | Nothing. |

Notes with the same parent are ordered by `order`, then along the `prev`/`next` chain (with **Multipage content** on), then by title.

### Media note

These are the properties of notes in the media collection. They have no `draft`: a media note is readable while a note the reader may read uses the file it describes.

| Property | Type | Meaning | When empty |
|---|---|---|---|
| `file` | Text (link) | The attachment this note describes. | Nothing. |
| `alt` | Text | Alternative text, used wherever the file appears without its own. | Nothing. |
| `caption` | Text | Caption. | Nothing. |
| `credit` | Text | Author or source of the file. | Nothing. |
| `width` | Number | Width in pixels. | Filled in by **Describe this attachment (media note)** for images it can read. |
| `height` | Number | Height in pixels. | As `width`. |

## Link properties

A link property links a page or content note to entries of one collection. You register it in the settings, on the **Pages** page or on a content base, with **Name**, **Collection** and **Several entries** (see [[Folders and settings]]).

| Rule | Detail |
|---|---|
| Valid values | Links to notes in the folder of that collection. |
| Other values | Plain text, a note in another folder, or a missing note: left out, and reported as `unknown-entry`. |
| **Several entries** off | One link. Only the first value counts. Obsidian type: Text. |
| **Several entries** on | A list of links. Obsidian type: List. |
| On the website | `cms_entries.relations`, and `cms_relations` when both notes have an address; see [[Database views]]. |

The default content base `posts` has two:

| Property | Collection | Several entries |
|---|---|---|
| `authors` | `authors` | on |
| `category` | `categories` | off |

In a post:

```yaml
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
```

## Typed collection properties

A collection can give its entries their own properties, each with a **Name** and a **Type**. Websites read the values from the column `data` of `cms_entries` and `cms_collections` (see [[Database views]]). A value of the wrong type is left out and reported as `bad-value`.

| Type in the settings | Obsidian type | Accepted values |
|---|---|---|
| **Text** | Text | Text or a number. |
| **List** | List | A list of texts or numbers, or one text. |
| **Number** | Number | A number, e.g. `3` or `2.5`. |
| **Checkbox** | Checkbox | `true` or `false`. |
| **Date** | Date | `YYYY-MM-DD`. |
| **Date and time** | Date & time | `YYYY-MM-DD`, optionally with a time, e.g. `2026-12-19T09:00`. |

Every collection has one that can't be deleted: `links`, of type **List**, for URLs such as an author's profiles.

## Example

A post of Crumb & Co, saved as `content/posts/Feed your starter.md`, with address `/en/posts/feed-your-starter`:

```markdown
---
title: Feed your starter
description: How often to feed a sourdough starter, how much flour and water it needs, and how to tell it is ready.
date: 2026-12-19T09:00
draft: false
tags:
  - sourdough
authors:
  - "[[Mia Baker]]"
category: "[[Bread]]"
cover: "[[starter-jar.png]]"
coverAlt: A glass jar of bubbly sourdough starter on a kitchen counter
---
Feed your starter once a day with equal weights of flour and water.

![[starter-bubbles.png|Close-up of bubbles in an active starter]]
```

The author it links to, saved as `collections/authors/Mia Baker.md`, with address `/en/authors/mia-baker`:

```markdown
---
title: Mia Baker
description: Bakes bread at home and writes Crumb & Co.
links:
  - https://crumb.example/about
---
Mia has baked sourdough for ten years.
```
