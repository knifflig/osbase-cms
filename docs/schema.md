# Schema

## Note properties

Content is every note in the content folder (default `content`). The schema is fixed; the source is `src/schema/properties.ts`.

| Property | Type | Default | Meaning |
|---|---|---|---|
| `type` | text | from the folder | `post` or `page`. Without it: notes in `<content>/posts/` are posts, all others are pages. |
| `title` | text | file name | Title. |
| `slug` | text | slugified file name | URL segment and identity of the entry. Unique per site and type. |
| `description` | text | | Summary for lists and meta tags. |
| `date` | date | | Publish date. |
| `updated` | date | | Date of the last substantial change. |
| `tags` | tags | | Tags. |
| `draft` | checkbox | `true` | Drafts are never public. A note without this property is a draft. |
| `image` | text | | Cover image: a wikilink to an attachment, or a URL. |
| `imageAlt` | text | | Alternative text for the cover image. |

Every other property of a note is kept as it is in the entry's `data`.

Rules:

- **Public** means: `draft: false` and a `date` that is not in the future.
- **Slug**: lower case; `ä ö ü ß` become `ae oe ue ss`; every other run of characters outside `a-z0-9` becomes one hyphen. `Über uns.md` → `ueber-uns`.
- Keep properties **flat**: text, numbers, checkboxes, dates and simple lists. SupaBase Jump does not sync nested properties or multi-line text intact.
- Notes outside the content folder, conflict copies of SupaBase Jump and everything in `.obsidian` are ignored.

Example:

```markdown
---
title: Hello world
date: 2026-12-19
draft: false
tags:
  - news
description: The first post.
---
The text of the post.
```

## Database surface

Read with the anon (publishable) key:

**`public.cms_entries`**: one row per public entry. A signed-in owner of the site also sees its drafts.

| Column | |
|---|---|
| `site` | The site's key (set when the vault is registered). |
| `type`, `slug` | Identity within the site. |
| `title`, `description`, `date`, `updated`, `draft`, `tags`, `image`, `image_alt` | The properties above. |
| `body` | The note without its frontmatter, as Obsidian markdown. |
| `data` | All other properties (jsonb). |
| `word_count` | Words in the body. |

```js
const { data } = await supabase
  .from('cms_entries')
  .select('slug, title, description, date, tags')
  .eq('site', 'my-site').eq('type', 'post')
  .order('date', { ascending: false });
```

**`public.cms_issues`** (signed-in owner only): why a note is not an entry, or not quite what was meant.

| Code | Meaning |
|---|---|
| `unknown-type` | `type` is neither `post` nor `page`. No entry. |
| `slug-taken` | Another note of the same type has the slug. No entry until one of them changes. |
| `bad-slug` | The `slug` property was normalised, or no slug can be made. |
| `bad-date` | `date` or `updated` is not a date; it is left empty. |
| `missing-title` | No `title`; the file name is used. |
| `error` | Unexpected error while processing the note. |

Functions, for the database owner (SQL editor) only:

- `cms.register_site(vault_id, content_root default 'content', key default null)`: makes a synced vault a site, or changes its content folder or key.
- `cms.reprocess(vault_id)`: rebuilds a site's entries from the synced files.
