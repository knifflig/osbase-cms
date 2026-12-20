---
title: Read your content from a website
description: "Build the Crumb & Co website with supabase-js: site, menu, post lists, collections, one page per address, signed-in readers and images."
draft: false
order: 16
---
This guide reads everything a website needs from Supabase, using the Crumb & Co example site: posts, recipes, authors, nested categories, the `audience` collection and a German translation. The code uses [supabase-js](https://github.com/supabase/supabase-js), so it fits any JavaScript framework or a plain build script.

The `cms_*` views run with the reader's rights. With the anon key they return only public content: no drafts, no scheduled notes before their `date`, no expired notes, no members-only notes. Signed-in readers get more; see the last section. `cms_issues` is for the signed-in owner only; [[Check your notes for problems]] covers it.

You need:

- A Supabase project with the setup and registration SQL run ([[Set up SupaBase CMS]]).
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

The views and functions are a versioned API. `cms_api_version` returns `MAJOR.MINOR`, now `2.0`. New columns or fields raise MINOR; a rename, a removal or a changed meaning raises MAJOR. Check MAJOR when your website builds, so an update of the setup SQL can't break it unnoticed:

```js
const { data: version } = await supabase.rpc('cms_api_version');
if (!version?.startsWith('2.')) throw new Error(`SupaBase CMS API ${version}, expected 2.x`);
```

For TypeScript, the plugin's repository has the types of every view and function in [`supabase/types.ts`](https://github.com/knifflig/obsidian-supabase-cms/blob/main/supabase/types.ts). Copy the file into your project and create the client with `createClient<Database>(...)`; `Row<'cms_entries'>` is the type of one row.

Every query below filters on `site`. Lists also filter on `lang`; every note has one, because notes without **lang** get the main language.

## The site

`cms_site` has one row per language in **Settings → Website → Languages**. `title` and `description` are that language's; where they are empty, they hold the main language's.

```js
const { data: site } = await supabase
  .from('cms_site')
  .select('title, description, url, links, favicon, logo, logo_alt, logo_name, logo_wordmark, cover, cover_alt, home_path')
  .eq('site', SITE)
  .eq('lang', LANG)
  .maybeSingle();
```

These columns come from **Settings → Website**:

- `favicon` is an emoji, a Lucide icon name, or the Storage key or URL of an image.
- `logo` is the Storage key of the logo file, or its URL. `logo_alt` is its alternative text, `logo_name` the name it stands for. When `logo_wordmark` is true, the logo already shows the name, so leave the site title out next to it.
- `cover` is a Storage key or a URL, with `cover_alt`.

Anyone can download the favicon, logo and cover files (see Images below). `home_path` is the address of the language's home page, the page its **Home page** setting names: `/en` for English. A language without a published home page of its own gets the main language's.

For a language switcher, load every language in the order of the settings. `name` is the language's **Name**, such as `English` or `Deutsch`; if `name` is empty, show `lang`. `position` is the language's place in the list, and `main` is true for the first one, the main language. `prefix` is how the language's addresses start, such as `/de`, or empty for a main language without a prefix:

```js
const { data: languages } = await supabase
  .from('cms_site')
  .select('lang, name, main, prefix, home_path')
  .eq('site', SITE)
  .order('position');
```

Link each language to the translation of the current note (see `translations` below), or else to its `home_path`.

## The menus

`cms_menus` has the menus of **Settings → Pages → Menus**, by default `header` and `footer`, made for every language of the site. A menu holds exactly the items listed in the settings, in their order: each item has `depth` 0, each of its sub-items `depth` 1 and, in `parent`, the `position` of its item. Each row has a `path`, or a `url` for an item that links to another site. `target_lang` is the language of the page the item leads to. The home page is in a menu only if you list it; link it from your site's name with `home_path` instead.

```js
const { data: items } = await supabase
  .from('cms_menus')
  .select('position, depth, parent, label, path, url, target_lang')
  .eq('site', SITE)
  .eq('lang', LANG)
  .eq('menu', 'header')
  .order('position');

function menuTree(items, parent = null) {
  return items
    .filter((item) => item.parent === parent)
    .map((item) => ({ ...item, children: menuTree(items, item.position) }));
}

const headerMenu = menuTree(items);
// [{ label: 'About', path: '/en/about', children: [] },
//  { label: 'Baking guide', path: '/en/baking-guide', children: [
//      { label: 'Tools', path: '/en/baking-guide/tools', children: [] }, ...] },
//  { label: 'Blog', path: '/en/posts', children: [] }]
```

For the footer, use `.eq('menu', 'footer')`.

An item whose note the reader cannot see, or that does not exist, is left out, and so are its sub-items. `cms_issues` names a target that does not exist ([[Build your menus]]). An item for a content base leads to its list, such as `/en/posts`, or `/de/posts` in the German menu. An item for a note leads to its translation in the menu's language where there is one. Otherwise it leads to the note itself, and `target_lang` differs from `lang`: mark such a link with `hreflang`.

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

The heading and introduction of the list page come from the settings: the **Title** and **Description** of the content base, per language under **Website → Languages → Names**. `cms_paths` has them for the list's address, and so does `cms_resolve` (below):

```js
const { data: listing } = await supabase
  .from('cms_paths')
  .select('title, description')
  .eq('site', SITE)
  .eq('path', '/en/posts')
  .maybeSingle();
// { title: 'Blog', description: 'Recipes and notes from the Crumb & Co kitchen.' }
```

Without a title in the settings, `title` is the name of the base, such as `posts`, and `description` is null.

A multipage post appears once in this list, as its start page. Its other pages have a `depth` above 0. On every note of a post, `post` is the address of the start page and `post_title` its title; on a single post, `post` is its own address. Use them for a line such as "Part of Bread handbook" on each page.

`relations` holds the link properties of the base, each as a list of entries:

```json
{
  "authors": [{ "path": "/en/authors/mia-baker", "slug": "mia-baker", "title": "Mia Baker" }],
  "category": [{ "path": "/en/categories/recipes/bread", "slug": "bread", "title": "Bread" }],
  "audience": [{ "path": null, "slug": "beginner", "title": "Beginner" }]
}
```

`path` is null when the collection has no pages of its own, as for `audience`. Values that are not entries of the collection never appear here.

Narrow the list with one more filter:

```js
.contains('tags', ['sourdough'])                                          // tagged sourdough
.contains('relations', { category: [{ path: '/en/categories/recipes/bread' }] }) // in Bread
.contains('relations', { authors: [{ path: '/en/authors/mia-baker' }] })  // by Mia Baker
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

`cms_relations` has one row per value of a link property, for notes and entries that both have an address. Read it in either direction. The posts of Mia Baker are the rows whose `target` is her page:

```js
const { data: byMia } = await supabase
  .from('cms_relations')
  .select('source, property, position')
  .eq('site', SITE)
  .eq('target', '/en/authors/mia-baker');
// [{ source: '/en/posts/feed-your-starter', property: 'authors', position: 1 }, ...]
```

`source` is the note's address. Load the notes with `.in('path', ...)` on `cms_entries`. For entries without pages, such as `audience`, filter `cms_entries.relations` as shown above.

## One page by its address

`cms_resolve` tells you in one call what is at an address: a note, a listing, a redirect, a members-only note, or nothing.

```js
async function loadPage(path) {
  const { data: page } = await supabase.rpc('cms_resolve', { p_site: SITE, p_path: path });
  switch (page.kind) {
    case 'entry':          return { entry: page.entry, links: page.links, media: page.media };
    case 'listing':        return { listing: page.base, lang: page.lang,     // list it as above
                                    title: page.title, description: page.description };
    case 'redirect':       return { redirect: page.to_path, status: page.status }; // 301 or 302
    case 'login-required': return { login: true };                           // see Signed-in readers
    default:               return { notFound: true };                        // answer 404
  }
}

const { entry } = await loadPage('/en/posts/feed-your-starter');
```

`media` holds the `cms_media` rows of every file the note uses: its cover, banner, social image, image icon, and the files it embeds or links. You need no second query for them (see Images below).

The English home page has the path `/en`, the German one `/de`, and the list of posts `/en/posts`. With **Language prefix** set to **All but the main language**, the main language has none: the home page is `/` and the list of posts `/posts`. Old addresses of renamed notes and every alias come back as `redirect` with `status` 301; see [[Rename a note without breaking links]]. For a members-only note, a reader who is not a member gets `login-required` at these addresses instead. A language without a published home page of its own answers its address, such as `/de`, with a `redirect` to the main language's home page and `status` 302. [[Database views]] lists every field of the answer.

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

This gives a series or a book its "previous" and "next" links (`prev` and `next` are filled only while Multipage content is on). For the table of contents of a whole multipage post, load every note with the same `post` and build the tree from `parent` and `position`:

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

`body` is the note's Obsidian markdown, with `[[wikilinks]]` and `![[embeds]]`. The rows of `cms_links` say where each one leads. `cms_resolve` returns them as `links`; for an entry you loaded from `cms_entries`, read them yourself:

```js
const { data: links } = await supabase
  .from('cms_links')
  .select('kind, position, target, heading, label, size, path, media')
  .eq('site', SITE)
  .eq('source', entry.path)
  .order('position');
```

Replace the links in `body` with these rows in `position` order: first every `[[wikilink]]` and `![[embed]]` in text order, then every markdown link to a vault file. A `link` with a `path` becomes a link to that address; one without a `path` points at a note that is not public, so render its text only. An `embed` with a `media` key is a file, loaded as below, and its `label` is the alt text.

## Every address for a static build

If you build the site ahead of time, `cms_paths` lists every address to build, with `kind` `entry` or `listing`:

```js
const { data: paths } = await supabase
  .from('cms_paths')
  .select('path, lang, kind')
  .eq('site', SITE);
// [{ path: '/en', lang: 'en', kind: 'entry' }, { path: '/en/posts', lang: 'en', kind: 'listing' }, ...]
```

Build each one with `loadPage`. With the anon key, the list holds only what anyone may read, so no drafts and no members-only notes. Redirects are not in it; read them from `cms_redirects` if your host needs them as rules. The temporary redirect of a language without its own home page is not in `cms_redirects` either: it applies where a row of `cms_site` has a `home_path` other than its own address (`prefix`, or `/` when `prefix` is empty).

## Images

`cover`, `banner`, `og_image` and an image `icon` hold a Storage key, or the URL itself when the property links to a web address. So do `favicon`, `logo` and `cover` in `cms_site`. For embeds in the text, `cms_links` has the key in `media`. `cms_media` has one row per file that public content uses; `cms_resolve` returns the rows of one note's files as `media`. To load one file's row yourself:

```js
async function loadMedia(key) {
  const { data } = await supabase
    .from('cms_media')
    .select('key, name, mime, kind, alt, caption, credit, width, height, download, render, version')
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

`version` changes whenever the file changes: it is the Storage object's ETag, or else the time of its last update. Put it into the address or cache key of every copy you keep, such as `/media/<key>?v=<version>`, and a replaced image never shows its old version from a cache.

For alt text, use `cover_alt` or `banner_alt` on the entry and `label` on an embed. Each holds the note's own text, or else the `alt` of the image's media note ([[Describe images with media notes]]). Resizing needs Supabase's image transformations; without them, `downloadResized` falls back to the original. [[Images and privacy]] explains why the bucket stays private.

## Signed-in readers

Everything above reads as anyone. A website that renders each request on its server can also read as the visitor: sign visitors in with Supabase Auth and create the client with their session (in Next.js, the server client of `@supabase/ssr`). The same queries and `cms_resolve` then answer for that reader.

- Draft preview: when you sign in with the account SupaBase Jump syncs your vault with, drafts, scheduled and expired notes resolve too. Their `published` is `false`; show a preview banner on them and send `noindex`.
- Members-only notes: every signed-in reader except an anonymous sign-in also gets notes with `access: members`. Anyone else gets `login-required` for them, so send them to your sign-in page.
- Images of these notes need the reader's access token: send it as `Authorization: Bearer <access token>`; keep the anon key in `apikey`.
- Don't keep these pages or their images in a cache shared by all visitors.

A static build reads as anyone, so it never contains drafts or members-only notes. [[Keep a note for signed-in readers]] covers the notes and who can sign up; [[Database views]] lists who reads what.
