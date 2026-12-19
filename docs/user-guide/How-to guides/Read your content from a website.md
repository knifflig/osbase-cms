---
title: Read your content from a website
description: "Build the Crumb & Co website with supabase-js: site, menu, post lists, entries of collections, pages with children, redirects and images."
draft: false
audience: "[[expert]]"
order: 14
prev: "[[Use the dashboard and optional plugins]]"
next: "[[Update or remove the database setup]]"
date: 2026-12-19
---
This guide reads everything a website needs from Supabase, using the Crumb & Co example site: posts, recipes, authors, nested categories, the `audience` collection and a German translation. The code uses [supabase-js](https://github.com/supabase/supabase-js), so it fits any JavaScript framework or a plain build script.

The `cms_*` views run with the reader's rights. With the anon key they return only public content: no drafts, no scheduled notes before their `date`, no expired notes. `cms_issues` is for the signed-in owner only; [[Check your notes for problems]] covers it.

You need:

- A Supabase project with the setup and registration SQL run ([[Set up Supabase CMS]]).
- The project URL and the anon (publishable) key, from the API settings of your Supabase project.
- The site key. It is the `site` column of every view: by default your vault ID in slug form. [[Update or remove the database setup]] shows how to set a readable key such as `crumb-co`.

[[Database views]] lists every column used below.

## Connect

```bash
npm install @supabase/supabase-js
```

```js
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;           // https://<project>.supabase.co
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SITE = 'crumb-co';
const LANG = 'en';                                        // the first language in Settings → Website → Languages

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
```

Every query below filters on `site`. Lists also filter on `lang`; every note has one, because notes without **lang** get the main language.

## The site

`cms_site` has one row per language in **Settings → Website → Languages**. `title` and `description` are that language's; where they are empty, they hold the main language's.

```js
const { data: site } = await supabase
  .from('cms_site')
  .select('title, description, url, links, icon, cover, cover_alt')
  .eq('site', SITE)
  .eq('lang', LANG)
  .maybeSingle();
```

`icon` is an emoji, an icon name, or the Storage key or URL of an image; `cover` is a Storage key or a URL (see Images below).

For a language switcher, load every language in the order of the settings. `name` is the language's **Name**, such as `English` or `Deutsch`; if `name` is empty, show `lang`. `position` is the language's place in the list, and `main` is true for the first one, the main language:

```js
const { data: languages } = await supabase
  .from('cms_site')
  .select('lang, name, main')
  .eq('site', SITE)
  .order('position');
```

Link each language to the translation of the current note (see `translations` below), or else to that language's home page if it has one: `/` for the main language, `/de` for German.

## The main menu

`cms_menus` has the menus of **Settings → Pages → Menus**, made for every language of the site. With **Include the pages** on, a menu holds the published pages of that language as a tree of up to three levels (`depth` 0 to 2), with the home page first. The extra items sit among the top-level pages by their order. `parent` is the `position` of the item a row hangs below. Each row has a `path`, or a `url` for an extra item that links to another site.

```js
const { data: items } = await supabase
  .from('cms_menus')
  .select('position, depth, parent, label, path, url')
  .eq('site', SITE)
  .eq('lang', LANG)
  .eq('menu', 'main')
  .order('position');

function menuTree(items, parent = null) {
  return items
    .filter((item) => item.parent === parent)
    .map((item) => ({ ...item, children: menuTree(items, item.position) }));
}

const mainMenu = menuTree(items);
// [{ label: 'Home', path: '/', children: [] },
//  { label: 'About', path: '/about', children: [] },
//  { label: 'Blog', path: '/posts', children: [] }]
```

Pages the reader cannot see are left out, together with the pages below them, and so are extra items for such notes. A page with `menu: false` is left out with its sub-pages. An extra item for a content base leads to its list, such as `/posts`, or `/de/posts` in the German menu.

## Lists of posts and recipes

`cms_entries` has one row per page, content note and entry of a collection with its own pages. `area` says which (`page`, `content`, `collection`) and `base` names the content base or collection.

```js
const { data: posts } = await supabase
  .from('cms_entries')
  .select('path, title, description, excerpt, date, featured, cover, cover_alt, tags, relations, reading_time')
  .eq('site', SITE)
  .eq('lang', LANG)
  .eq('area', 'content')
  .eq('base', 'posts')
  .eq('depth', 0)                                         // single posts and start pages of multipage posts
  .order('date', { ascending: false })
  .range(0, 9);                                           // the first ten
```

For recipes, use `.eq('base', 'recipes')`.

A multipage post appears once in this list, as its start page. Its other pages have a `depth` above 0. On every note of a post, `post` is the address of the start page and `post_title` its title; on a single post, `post` is its own address. Use them for a line such as "Part of Bread handbook" on each page.

`relations` holds the link properties of the base, each as a list of entries:

```json
{
  "authors": [{ "path": "/authors/mia-baker", "slug": "mia-baker", "title": "Mia Baker" }],
  "category": [{ "path": "/categories/recipes/bread", "slug": "bread", "title": "Bread" }],
  "audience": [{ "path": null, "slug": "beginner", "title": "Beginner" }]
}
```

`path` is null when the collection has no pages of its own, as for `audience`. Values that are not entries of the collection never appear here.

Narrow the list with one more filter:

```js
.contains('tags', ['sourdough'])                                          // tagged sourdough
.contains('relations', { category: [{ path: '/categories/recipes/bread' }] }) // in Bread
.contains('relations', { authors: [{ path: '/authors/mia-baker' }] })     // by Mia Baker
.contains('relations', { audience: [{ slug: 'beginner' }] })              // for beginners
```

For a tag cloud, `cms_tags` has `tag` and `entries` (the number of public pages and content notes) per language.

Visibility is checked on every read. A site that renders on each request is always current; a site you build ahead of time needs a rebuild on a schedule to pick up scheduled posts.

## Entries of collections

Authors and categories have pages of their own, so they are in `cms_entries` with `area` `collection`. An author page is the author's row plus the posts above, filtered by `authors`. The collection's own properties, such as the author's `links`, are in `data`.

The entries of every collection, with or without pages, are in `cms_collections`. Use it for collections like `audience`:

```js
const { data: levels } = await supabase
  .from('cms_collections')
  .select('slug, title, description, data, position')
  .eq('site', SITE)
  .eq('collection', 'audience')
  .order('position');
// [{ slug: 'beginner', title: 'Beginner', data: { skills: ['Knead a simple dough'] }, ... }, ...]
```

For nested collections, `parent_slug` names the entry above.

## One page by its address

Look up the address in `cms_entries`. If nothing is there, look in `cms_redirects`, and only then answer 404:

```js
async function loadPage(path) {
  const { data: entry } = await supabase
    .from('cms_entries')
    .select('*')
    .eq('site', SITE)
    .eq('path', path)
    .maybeSingle();
  if (entry) return { entry };

  const { data: redirect } = await supabase
    .from('cms_redirects')
    .select('to_path, status')
    .eq('site', SITE)
    .eq('from_path', path)
    .limit(1)
    .maybeSingle();
  if (redirect) return { redirect };                      // send a 301 to redirect.to_path

  return { notFound: true };
}
```

The home page has the path `/`, the German one `/de`. Old addresses of renamed notes and every alias are in `cms_redirects`; see [[Rename a note without breaking links]].

### Children and neighbours

`parent`, `prev` and `next` are addresses. A page's children are the entries whose `parent` is its path, in the order of `position`:

```js
async function loadNavigation(entry) {
  const neighbours = [entry.prev, entry.next].filter(Boolean);
  const [children, around] = await Promise.all([
    supabase.from('cms_entries')
      .select('path, title, description')
      .eq('site', SITE).eq('parent', entry.path)
      .order('position'),
    supabase.from('cms_entries')
      .select('path, title')
      .eq('site', SITE).in('path', neighbours),
  ]);
  return {
    children: children.data,
    prev: around.data.find((e) => e.path === entry.prev),
    next: around.data.find((e) => e.path === entry.next),
  };
}
```

This gives a series or a book its "previous" and "next" links. For the table of contents of a whole multipage post, load every note with the same `post` and build the tree from `parent` and `position`:

```js
const { data: pages } = await supabase
  .from('cms_entries')
  .select('path, title, parent, depth, position')
  .eq('site', SITE)
  .eq('post', entry.post)
  .order('depth')
  .order('position');
```

[[Write a multipage book]] shows how such a post is written.

`entry.translations` holds the addresses of the same note in other languages, for example `{"de": "/de/ueber-uns"}`, for the language switcher under The site above.

### Links and images in the text

`body` is the note's Obsidian markdown, with `[[wikilinks]]` and `![[embeds]]`. `cms_links` says where each one leads:

```js
const { data: links } = await supabase
  .from('cms_links')
  .select('kind, position, target, heading, label, size, path, media')
  .eq('site', SITE)
  .eq('source', entry.path)
  .order('position');
```

Replace the links in `body` with these rows in `position` order. A `link` with a `path` becomes a link to that address; one without a `path` points at a note that is not public, so render its text only. An `embed` with a `media` key is a file, loaded as below, and its `label` is the alt text.

## Images

`cover`, `banner`, `og_image` and an image `icon` hold a Storage key, or the URL itself when the property links to a web address. For embeds in the text, `cms_links` has the key in `media`. `cms_media` has one row per file that public content uses:

```js
async function loadMedia(key) {
  const { data } = await supabase
    .from('cms_media')
    .select('key, name, mime, kind, alt, caption, credit, width, height, download, render')
    .eq('site', SITE)
    .eq('key', key)
    .maybeSingle();
  return data;
}
```

The files stay in SupaBase Jump's bucket `vault-attachments`. While a public note uses a file, anyone with the anon key can download it; a draft's images stay private. `download` and `render` are paths below the project URL, and the request has to send the anon key:

```js
const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` };

// The original file. Storage answers with text/plain, so set the type from mime.
async function downloadFile(media) {
  const res = await fetch(`${SUPABASE_URL}/${media.download}`, { headers });
  if (!res.ok) throw new Error(`${media.name}: ${res.status}`);
  return new Blob([await res.arrayBuffer()], { type: media.mime });
}

// A resized image, where the project has image transformations.
async function downloadResized(media, width) {
  if (!media.render) return downloadFile(media);          // not an image, or SVG or ICO
  const res = await fetch(`${SUPABASE_URL}/${media.render}?width=${width}`, { headers });
  if (!res.ok) return downloadFile(media);                // no image transformations here
  const type = res.headers.get('content-type') ?? '';
  return new Blob([await res.arrayBuffer()], { type: type.startsWith('image/') ? type : media.mime });
}
```

Because the request needs headers, a plain `<img src>` pointing at Supabase does not work. Download the files when you build the site, or serve them through a route of your own, and send `mime` as the `Content-Type`.

For alt text, use `cover_alt` or `banner_alt` on the entry and `label` on an embed. Each holds the note's own text, or else the `alt` of the image's media note ([[Describe images with media notes]]). Resizing needs Supabase's image transformations; without them, `downloadResized` falls back to the original. [[Images and privacy]] explains why the bucket stays private.
