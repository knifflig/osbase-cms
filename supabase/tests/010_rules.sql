-- The pure rules. The examples mirror tests/schema.test.ts (the plugin's side of the same rules).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(131);

select is(cms.slugify('Hello World'), 'hello-world', 'slugify: spaces');
select is(cms.slugify('  Über Größe & Maß  '), 'ueber-groesse-mass', 'slugify: umlauts');
select is(cms.slugify('a__b--c'), 'a-b-c', 'slugify: runs');
select is(cms.slugify('2026 Review!'), '2026-review', 'slugify: digits');
select is(cms.slugify('Çà et là'), 'et-l', 'slugify: other letters are dropped');

select is(cms.base_name('content/posts/My Note.md'), 'My Note', 'base_name');
select ok(cms.is_conflict_copy('content/posts/My note (conflict iPhone 2026-11-20 1405).md'), 'conflict copy');
select ok(not cms.is_conflict_copy('content/posts/My note (conflict).md'), 'not a conflict copy');


select is(cms.unquote('"[[a.png]]"'), '[[a.png]]', 'unquote: double quotes');
select is(cms.unquote(' plain '), 'plain', 'unquote: nothing to take off');

select is(cms.to_date('2026-12-19'), '2026-12-19 00:00:00+00'::timestamptz, 'date');
select is(cms.to_date('soon'), null, 'not a date');
select is(cms.to_date('2026-13-45'), null, 'impossible date');
-- a value without a zone is UTC, whatever the session's TimeZone
set local timezone = 'Asia/Tokyo';
select is(cms.to_date('2026-12-19'), '2026-12-19 00:00:00+00'::timestamptz, 'date: UTC in another TimeZone');
select is(cms.to_date('2026-12-19T23:30'), '2026-12-19 23:30:00+00'::timestamptz, 'date and time: UTC in another TimeZone');
set local timezone = 'America/New_York';
select is(cms.to_date('2026-03-08 02:30:00'), '2026-03-08 02:30:00+00'::timestamptz, 'date and time: UTC, also in the hour a DST change skips');
reset timezone;

select is(cms.body(E'---\ntitle: A\n---\nHello\n\n---\n\nrule'), E'Hello\n\n---\n\nrule', 'body: frontmatter off, a later rule stays');
select is(cms.body(E'Hello\n---\nnot frontmatter\n---\n'), E'Hello\n---\nnot frontmatter\n---\n', 'body: frontmatter only on line one');
select is(cms.body(E'---\r\ntitle: A\r\n---\r\nHello'), 'Hello', 'body: CRLF');


-- links: the examples mirror parseLink in tests/schema.test.ts
select is((select row(target, heading, label, size, embed, url)::text from cms.parse_link('[[Note#Head|Alias]]')),
  '(Note,Head,Alias,,f,)', 'wikilink with heading and alias');
select is((select row(target, heading, label, size, embed, url)::text from cms.parse_link('![[img one.png|A cat|300]]')),
  '("img one.png",,"A cat",300,t,)', 'embed with alt text and size');
select is((select row(target, label, size)::text from cms.parse_link('![[a.png|300x200]]')), '(a.png,,300x200)', 'embed with size only');
select is((select target from cms.parse_link('"[[x]]"')), 'x', 'quoted wikilink (a SupaBase Jump list item)');
select is((select target from cms.parse_link('[x]')), 'x', 'what SupaBase Jump makes of an unquoted [[x]]');
select is((select row(target, heading, label, embed)::text from cms.parse_link('[t](../a%20b.md#Sec)')),
  '("../a b.md",Sec,t,f)', 'markdown link: decoded, relative, with heading');
select is((select row(target, label, embed)::text from cms.parse_link('![alt](<my img.png>)')),
  '("my img.png",alt,t)', 'markdown embed with spaces in angle brackets');
select is((select row(target, url)::text from cms.parse_link('https://e.com/x.png')), '(,https://e.com/x.png)', 'a URL');
select is((select row(target, url)::text from cms.parse_link('[site](https://e.com)')), '(,https://e.com)', 'a markdown link to a URL');
select is((select target from cms.parse_link('media/cover.png')), 'media/cover.png', 'a plain vault path');
select is((select target from cms.parse_link('[[#Heading]]')), null, 'a link to a heading of the same note has no target');

select is(cms.url_decode('%C3%BCber%20x'), 'über x', 'url_decode: UTF-8');
select is(cms.url_decode('100%'), '100%', 'url_decode: a lone percent sign stays');
select is(cms.normalize_path('a/b/../c/./d'), 'a/c/d', 'normalize_path');
select is(cms.normalize_path('../../x'), 'x', 'normalize_path: above the root');
select is(cms.folder('a/b/c.md'), 'a/b', 'folder');

select is(cms.strip_code(E'a [[x]]\n```\n[[y]]\n```\nb `[[z]]` c %%[[w]]%%'), E'a [[x]]\nb  c ', 'strip_code: fences, inline code, comments');
select is(cms.excerpt(E'# T\n\n![[pic.png]]\n\nFirst **para** with [[A|alias]], [[B]] and [l](x).\n\nSecond'),
  'First para with alias, B and l.', 'excerpt: first paragraph as text');
select ok((select length(x) <= 301 and x ~ 'word…$' from cms.excerpt(repeat('word ', 100)) x), 'excerpt: cut after a whole word, at most 300 characters');

select is((select array_agg(value order by n) from cms.prop_values('{"a": ["\"x\"", "", "y"]}', 'a')), array['x', 'y'], 'prop_values: list, unquoted, empty left out');
select is((select array_agg(value) from cms.prop_values('{"a": 3}', 'a')), array['3'], 'prop_values: one value');
select is((select count(*) from cms.prop_values('{"a": null}', 'a')), 0::bigint, 'prop_values: null');

-- the settings file
select ok(cms.is_settings_path('.obsidian/plugins/osbase-cms/data.json'), 'settings: the plugin''s data.json');
select ok(cms.is_settings_path('.my-config/plugins/osbase-cms/data.json'), 'settings: any config folder');
select ok(not cms.is_settings_path('plugins/osbase-cms/data.json'), 'settings: not outside a config folder');
select ok(not cms.is_settings_path('.obsidian/plugins/osbase-cms/data (conflict iPhone 2026-11-20 1405).json'), 'settings: not a conflict copy');
select ok(not cms.is_settings_path('.obsidian/plugins/other/data.json'), 'settings: not another plugin''s');
select is(cms.parse_json('{"a": '), null, 'parse_json: broken JSON is null, no error');

-- normalising: the same defaults as normalizeSettings in src/core/settings/normalize.ts
select is(cms.default_config(), pg_read_file('/work/fixtures/settings.json')::jsonb, 'the defaults are supabase/fixtures/settings.json');
select is(cms.normalize_config('{}'), cms.default_config(), 'empty settings are the defaults');
select is(cms.normalize_config(cms.default_config()), cms.default_config(), 'the defaults stay as they are');
select is(cms.normalize_config(null), null, 'no settings stay none');
select is((select array_agg(c ->> 'why') from jsonb_array_elements(pg_read_file('/work/fixtures/settings-cases.json')::jsonb) c
           where cms.normalize_config(c -> 'in') #> array(select jsonb_array_elements_text(c -> 'path')) is distinct from c -> 'out'), null,
  'the settings are normalised case by case as src/core/settings/normalize.ts (supabase/fixtures/settings-cases.json)');
-- the logging block, case by case as src/core/settings/normalize.ts (supabase/fixtures/logging-cases.json)
select is(cms.normalize_logging(c -> 'in'), c -> 'out', 'normalize_logging: ' || (c ->> 'why'))
from jsonb_array_elements(pg_read_file('/work/fixtures/logging-cases.json')::jsonb) c;
select is(cms.normalize_config('{"site": {"mainLanguage": "  ", "languages": []}}') #> '{site,languages}',
  '[{"code": "en", "name": "English", "title": "", "description": "", "home": "pages/home.md"}]', 'no languages: the default language English (en)');
select is(cms.normalize_config('{"site": {"languages": [{"code": "FR", "name": "Français"}, {"code": "de", "name": 3}]}}') #> '{site,languages}',
  '[{"code": "fr", "name": "Français", "title": "", "description": "", "home": "pages/home.md"}, {"code": "de", "name": "", "title": "", "description": "", "home": "pages/home.de.md"}]',
  'languages: the first is the main one, no default added in front; a name of the wrong type is empty');
select is((cms.normalize_config('{"site": {"url": 3, "links": ["a", 1, "b"]}}') -> 'site') - array['description', 'languages', 'languagePrefix', 'favicon', 'logo', 'logoDark', 'cover', 'coverAlt'],
  '{"url": "", "links": ["a", "b"]}', 'values of the wrong type are left out or replaced');
select is(cms.normalize_config('{}') #>> '{site,languagePrefix}', 'all', 'languagePrefix: every language by default');
select is(cms.normalize_config('{"site": {"languagePrefix": "others"}}') #>> '{site,languagePrefix}', 'others', 'languagePrefix: others kept');
select is(cms.normalize_config('{"site": {"languagePrefix": "none"}}') #>> '{site,languagePrefix}', 'all', 'languagePrefix: an unknown value is all');
select is(cms.lang_prefix(cms.default_config(), 'en'), '/en', 'lang_prefix: all prefixes the main language too');
select is(cms.lang_prefix(cms.normalize_config('{"site": {"languagePrefix": "others", "languages": [{"code": "de"}, {"code": "en"}]}}'), 'de'), '',
  'lang_prefix: others leaves the main language without prefix');
select is(cms.lang_prefix(cms.normalize_config('{"site": {"languagePrefix": "others", "languages": [{"code": "de"}, {"code": "en"}]}}'), 'en'), '/en',
  'lang_prefix: and prefixes the others');
select is(cms.normalize_config('{"pages": {"folder": "\\web//pages/"}}') #>> '{pages,folder}', 'web/pages', 'folders are cleaned');
select is(cms.normalize_config('{"content": {"bases": [{"name": " books "}, {"folder": "x"}]}}') #> '{content,bases}',
  '[{"name": "posts", "names": {}, "folder": "posts", "route": "posts", "attachments": "_attachments", "properties": [{"name": "authors", "collection": "authors", "type": "list"},
      {"name": "category", "collection": "categories", "type": "single"}]},
    {"name": "books", "names": {}, "folder": "books", "route": "books", "attachments": "_attachments", "properties": [{"name": "authors", "collection": "authors", "type": "list"},
      {"name": "category", "collection": "categories", "type": "single"}]}]',
  'a base without folder and route uses its name, one without name is left out; posts and the default properties are added in front');
select is(cms.normalize_config('{"content": {"bases": [{"name": "Recipes"}]}, "collections": {"items": [{"name": "Audience"}]}}') #>> '{content,bases,1,route}',
  'recipes', 'a base without route gets its name in lower case, as newBase in src/core/settings/defaults.ts');
select is(cms.normalize_config('{"collections": {"items": [{"name": "Audience"}]}}') #>> '{collections,items,3,route}',
  'audience', 'a collection without route gets its name in lower case, as newCollection in src/core/settings/defaults.ts');
select is(cms.normalize_config('{"collections": {"items": [{"name": "m", "kind": "media", "public": true}, {"name": "a", "public": "yes",
  "properties": [{"name": "n", "type": "color"}, {"type": "text"}]}]}}') #> '{collections,items}' -> 3,
  '{"name": "m", "names": {}, "folder": "m", "kind": "entries", "public": true, "route": "m", "nested": false, "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]}',
  'collections: only the collection named media is of kind media');
select is(cms.normalize_config('{"collections": {"items": [{"name": "a", "public": "yes",
  "properties": [{"name": "n", "type": "color"}, {"type": "text"}]}]}}') #> '{collections,items}' -> 3,
  '{"name": "a", "names": {}, "folder": "a", "kind": "entries", "public": false, "route": "a", "nested": false, "attachments": "_attachments",
    "properties": [{"name": "links", "type": "multitext"}, {"name": "n", "type": "text"}]}',
  'collections: an unknown type is text, a property without name is left out, links is added in front');
select is(cms.normalize_config('{"pages": {"properties": [{"name": "audience", "collection": "audience"}, {"name": "audience", "collection": "x"}]}}') #> '{pages,properties}',
  '[{"name": "audience", "collection": "audience", "type": "single"}]', 'link properties: single by default, the first of a name wins');

-- the defaults are always there and can't be changed where they are fixed; the stored order is kept
select is(cms.normalize_config('{"content": {"bases": [{"name": "news"}, {"name": "posts", "folder": "blog", "properties": [
    {"name": "extra", "collection": "x"}, {"name": "category", "collection": "x", "type": "list"}]}, {"name": "news", "folder": "dup"}]}}') #> '{content,bases}',
  '[{"name": "news", "names": {}, "folder": "news", "route": "news", "attachments": "_attachments", "properties": [{"name": "authors", "collection": "authors", "type": "list"},
      {"name": "category", "collection": "categories", "type": "single"}]},
    {"name": "posts", "names": {}, "folder": "blog", "route": "posts", "attachments": "_attachments", "properties": [{"name": "authors", "collection": "authors", "type": "list"},
      {"name": "extra", "collection": "x", "type": "single"}, {"name": "category", "collection": "categories", "type": "single"}]}]',
  'bases: stored order kept, posts keeps its fields, authors is added in front, category is forced in place; the first of a name wins');
select is(cms.normalize_config('{"collections": {"items": [{"name": "tags", "properties": [{"name": "colour"}, {"name": "links", "type": "number"}]},
    {"name": "media", "public": true, "folder": "m"}, {"name": "authors", "public": false}]}}') #> '{collections,items}',
  '[{"name": "categories", "names": {}, "folder": "categories", "kind": "entries", "public": true, "route": "categories", "nested": true, "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]},
    {"name": "tags", "names": {}, "folder": "tags", "kind": "entries", "public": false, "route": "tags", "nested": false, "attachments": "_attachments",
     "properties": [{"name": "colour", "type": "text"}, {"name": "links", "type": "multitext"}]},
    {"name": "media", "names": {}, "folder": "m", "kind": "media", "public": false, "route": "media", "nested": false, "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]},
    {"name": "authors", "names": {}, "folder": "authors", "kind": "entries", "public": false, "route": "authors", "nested": false, "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]}]',
  'collections: a missing default in front, stored ones in place; media is of kind media and never public; links is forced to multitext');

-- version 2 -> 3: languages and menus
select is(cms.normalize_config('{"site": {"title": "Example", "description": "About", "mainLanguage": "EN",
    "languages": [{"code": "DE", "title": "Beispiel"}, {"code": "de", "title": "dup"}, {"code": " "}]}}') -> 'site' -> 'languages',
  '[{"code": "en", "name": "", "title": "Example", "description": "About", "home": "pages/home.md"}, {"code": "de", "name": "", "title": "Beispiel", "description": "", "home": "pages/home.de.md"}]',
  'languages: version 2''s site title and description become the main language''s entry, in front; codes lower case, the first wins');
select is(cms.normalize_config('{"site": {"title": "Old", "mainLanguage": "de", "languages": [{"code": "en"}, {"code": "de", "title": "Neu"}]}}') -> 'site' -> 'languages',
  '[{"code": "de", "name": "", "title": "Neu", "description": "", "home": "pages/home.md"}, {"code": "en", "name": "", "title": "", "description": "", "home": "pages/home.en.md"}]',
  'languages: an earlier mainLanguage in the list moves to the front and keeps its own title');
select is(cms.normalize_config('{"menus": [{"key": "footer", "lang": "", "items": [{"label": "A", "target": "[[A]]", "level": 1}]},
    {"key": "main", "lang": "", "items": [{"target": "[[B]]"}, "x", {"target": "[[C]]", "order": "5"}]},
    {"key": "main", "lang": "DE", "pages": false, "items": [{"target": "[[D]]"}, {"target": "[[E]]", "lang": "fr", "order": ""}]},
    {"key": " "}]}') -> 'menus',
  '[{"key": "header", "items": [{"label": "", "target": "[[C]]", "lang": "", "items": []}, {"label": "", "target": "[[B]]", "lang": "", "items": []},
      {"label": "", "target": "", "lang": "", "items": []}, {"label": "", "target": "[[D]]", "lang": "de", "items": []},
      {"label": "", "target": "[[E]]", "lang": "fr", "items": []}, {"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": false}], "orientation": "middle"},
    {"key": "footer", "items": [{"label": "A", "target": "[[A]]", "lang": "", "items": []}, {"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": true}], "orientation": "middle", "hideReference": false}]',
  'menus: version 3''s main is header, items sorted by their old order (same keys merged, lang from the old menu), header before footer');
select is(cms.normalize_config('{"menus": [{"key": "main", "items": [{"target": "a"}]}, {"key": "header", "items": [{"target": "pages/x.md",
    "items": [{"label": "S", "target": "pages/x/y.md"}, "bad", {"target": 3}]}]}]}') -> 'menus',
  '[{"key": "header", "orientation": "middle", "items": [{"label": "", "target": "pages/x.md", "lang": "", "items": [{"label": "S", "target": "pages/x/y.md"}, {"label": "", "target": ""}, {"label": "", "target": ""}]}, {"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": false}]},
    {"key": "footer", "orientation": "middle", "hideReference": false, "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": true}]}, {"key": "main", "orientation": "middle", "items": [{"label": "", "target": "a", "lang": "", "items": []}]}]',
  'menus: main stays main next to a header; sub-items kept in order, wrong types empty (as subItems); other menus after the defaults');
select is(cms.normalize_config('{"menus": []}') -> 'menus', '[{"key": "header", "orientation": "middle", "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": false}]},
    {"key": "footer", "orientation": "middle", "hideReference": false, "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": true}]}]', 'the menus header and footer are always there, each with its Sign in item');
select is(cms.normalize_config('{"menus": [{"key": "x"}, {"key": "footer"}, {"key": "header", "pages": false}]}') -> 'menus',
  '[{"key": "header", "orientation": "middle", "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": false}]}, {"key": "footer", "orientation": "middle", "hideReference": false, "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": true}]},
    {"key": "x", "orientation": "middle", "items": []}]', 'header and footer first, in that order; the old pages switch is gone');
select is(cms.normalize_config('{"site": {"languages": [{"code": "de"}, {"code": "en", "home": ""}, {"code": "fr", "home": "[[Accueil]]"}]}}') #> '{site,languages}',
  '[{"code": "de", "name": "", "title": "", "description": "", "home": "pages/home.md"}, {"code": "en", "name": "", "title": "", "description": "", "home": ""},
    {"code": "fr", "name": "", "title": "", "description": "", "home": "[[Accueil]]"}]',
  'home: a language without one gets the default page of its place; an empty one stays empty, as in normalizeSettings');
select is(cms.normalize_config('{"pages": {"folder": "web"}, "site": {"languages": [{"code": "en"}, {"code": "de"}]}}') #> '{site,languages}',
  '[{"code": "en", "name": "", "title": "", "description": "", "home": "web/home.md"}, {"code": "de", "name": "", "title": "", "description": "", "home": "web/home.de.md"}]',
  'home: the default is a vault path in the pages folder, as defaultHome');
select is(cms.normalize_config('{"site": {"icon": "🚀", "logo": {"name": "N", "alt": 3, "path": "a/l.svg", "wordmark": true}}}') -> 'site' -> 'favicon', '"🚀"',
  'favicon: version 3''s icon');
select is(cms.normalize_config('{"site": {"logo": {"name": "N", "alt": 3, "path": "a/l.svg", "wordmark": true}}}') #> '{site,logo}',
  '{"name": "N", "alt": "", "path": "a/l.svg", "wordmark": true}', 'logo: name, alt, path and wordmark; wrong types replaced');
select is(cms.normalize_config('{"pages": {"properties": [{"name": "a", "collection": "c", "multiple": true}, {"name": "b", "collection": "c", "type": "list"},
    {"name": "c", "collection": "c", "type": "many", "multiple": false}]}}') #> '{pages,properties}',
  '[{"name": "a", "collection": "c", "type": "list"}, {"name": "b", "collection": "c", "type": "list"}, {"name": "c", "collection": "c", "type": "single"}]',
  'link properties: version 3''s multiple is the type, an unknown type single');
select is(cms.normalize_config('{"content": {"attachments": "files", "postAttachments": {"on": true, "folder": "/media/"}, "bases": [{"name": "posts", "attachments": "img"}]}}') -> 'content',
  cms.normalize_config('{}') -> 'content' || '{"postAttachments": {"on": true, "folder": "media"}}'::jsonb
    || jsonb_build_object('bases', jsonb_set(cms.normalize_config('{}') #> '{content,bases}', '{0,attachments}', '"img"')),
  'attachments: each base its own folder, the old area folder is gone; post attachments cleaned');
select is(cms.normalize_config('{"content": {"bases": [{"name": "posts", "names": {"DE": {"title": "Beiträge"}, "en": {"title": "", "description": ""}, " ": {"title": "x"}, "fr": "bad"}}]}}') #> '{content,bases,0,names}',
  '{"de": {"title": "Beiträge", "description": ""}}', 'listing names: codes in lower case, empty ones left out, as listNames');
select is(cms.j_order('null', 7), 0::numeric, 'order: null is 0, as Number(null)');
select ok(cms.is_folder_note('content/posts/P/P.md') and not cms.is_folder_note('content/posts/P/a.md') and not cms.is_folder_note('P.md'),
  'folder notes: named like their folder');

-- where a note belongs
create temp table cfg as select cms.normalize_config('{"content": {"bases": [
    {"name": "posts", "folder": "posts", "route": "posts"},
    {"name": "books", "folder": "posts/books", "route": "books"}]},
  "collections": {"items": [{"name": "categories"}, {"name": "audience"}]}, "features": {"multipage": true}}') as c;
select is((select row(area, name, rel)::text from cms.locate((select c from cfg), 'content/posts/hello/a.md')), '(content,posts,hello/a.md)', 'locate: a content note');
select is((select row(area, name, rel)::text from cms.locate((select c from cfg), 'content/posts/books/b.md')), '(content,books,b.md)', 'locate: the longest folder wins');
select is((select post from cms.locate((select c from cfg), 'content/posts/hello/a.md')), 'hello', 'locate: a note in a folder of a base belongs to the multipage post of that folder');
select is((select post from cms.locate((select c from cfg), 'content/posts/hello/part/b.md')), 'hello', 'locate: also in a subfolder (a section)');
select is((select post from cms.locate((select c from cfg), 'content/posts/single.md')), null, 'locate: a note directly in the base folder is a single post');
select is((select post from cms.locate(jsonb_set((select c from cfg), '{features,multipage}', 'false'), 'content/posts/hello/a.md')), null,
  'locate: without Multipage content a note in a folder of a base is a single post');
select is(cms.normalize_config('{"features": {"multipage": true, "other": true}}') -> 'features', '{"multipage": true, "javascript": false}', 'features: known ids only');
select is(cms.normalize_config('{"features": {"multipage": "yes"}}') #> '{features,multipage}', 'false', 'features: a value that is no boolean is off');
select is((select post from cms.locate((select c from cfg), 'pages/docs/a.md')), null, 'locate: pages have no post');
select is((select row(area, name, rel)::text from cms.locate((select c from cfg), 'pages/docs/a.md')), '(page,pages,docs/a.md)', 'locate: a page');
select is((select row(area, name, rel)::text from cms.locate((select c from cfg), 'collections/audience/expert.md')), '(collection,audience,expert.md)', 'locate: a collection entry');
select is((select area from cms.locate((select c from cfg), 'content/news/a.md')), null, 'locate: a folder that is no content base is not processed');
select is((select area from cms.locate((select c from cfg), 'collections/tags/a.md')), null, 'locate: a folder that is no collection is not processed');
select is((select area from cms.locate((select c from cfg), 'notes/a.md')), null, 'locate: outside the three folders');
select is((select area from cms.locate((select c from cfg), 'content/posts/_attachments/a.md')), null, 'locate: not in a base''s attachments');
select is((select area from cms.locate((select c from cfg), 'pages/_attachments/a.md')), null, 'locate: not in the pages attachments');
select is((select area from cms.locate((select c from cfg), 'collections/audience/_attachments/a.md')), null, 'locate: not in a collection''s attachments');
select is((select area from cms.locate((select c from cfg), 'content/_attachments/a.md')), null,
  'locate: the content folder itself has no attachments folder (and is no base)');
select is((select post from cms.locate((select c from cfg), 'content/posts/hello/_attachments/a.md')), 'hello',
  'locate: a post''s attachments folder is a section while Store attachments in folder is off');
select is((select area from cms.locate(jsonb_set((select c from cfg), '{content,postAttachments}', '{"on": true, "folder": "_attachments"}'),
  'content/posts/hello/_attachments/a.md')), null, 'locate: not in a multipage post''s own attachments folder');
select is((select post from cms.locate(jsonb_set((select c from cfg), '{content,postAttachments}', '{"on": true, "folder": "_attachments"}'),
  'content/posts/hello/part/_attachments/a.md')), 'hello', 'locate: the post attachments folder is the one in the post folder only');
select is((select area from cms.locate((select c from cfg), 'pages/a.png')), null, 'locate: notes only');
select is((select area from cms.locate((select c from cfg), 'pages/a (conflict iPhone 2026-11-20 1405).md')), null, 'locate: not a conflict copy');
select is((select row(area, name)::text from cms.locate(cms.normalize_config('{"pages": {"folder": ""}, "content": {"folder": ""}}'), 'posts/a.md')),
  '(content,posts)', 'locate: a content folder at the vault root');
select is((select area from cms.locate(cms.normalize_config('{"pages": {"folder": ""}}'), 'a.md')), null, 'locate: a pages folder at the root takes nothing');
select is((select area from cms.locate(cms.normalize_config('{"pages": {"folder": "pages", "attachments": ""}}'), 'pages/about.md')), 'page',
  'locate: an empty attachments folder is none, not the whole area');

-- values of typed collection properties, as valueFits in src/core/rules/values.ts
select ok(cms.value_fits('text', '"a"') and cms.value_fits('text', '3'), 'value_fits: text and numbers are text');
select ok(not cms.value_fits('text', 'true') and not cms.value_fits('text', '["a"]'), 'value_fits: no boolean or list as text');
select ok(cms.value_fits('multitext', '["a", 1]') and cms.value_fits('multitext', '"a"'), 'value_fits: a list or one text');
select ok(not cms.value_fits('multitext', '["a", true]'), 'value_fits: a list of texts only');
select ok(cms.value_fits('number', '1.5') and cms.value_fits('number', '" 12 "'), 'value_fits: numbers, also as text');
select ok(not cms.value_fits('number', '"x"') and not cms.value_fits('number', '" "'), 'value_fits: no other text as number');
select ok(cms.value_fits('checkbox', 'false') and cms.value_fits('checkbox', '"true"') and not cms.value_fits('checkbox', '"yes"'), 'value_fits: checkbox');
select ok(cms.value_fits('date', '"2026-12-19"') and not cms.value_fits('date', '"2026-12-19 10:00"'), 'value_fits: date');
select ok(cms.value_fits('datetime', '"2026-12-19T10:00"') and cms.value_fits('datetime', '"2026-12-19"') and not cms.value_fits('datetime', '"today"'), 'value_fits: datetime');
select ok(cms.value_fits('number', 'null') and cms.value_fits('date', '""'), 'value_fits: empty values fit every type');
select is(cms.typed_value('number', '" 12 "'), '12'::jsonb, 'typed_value: a number');
select is(cms.typed_value('multitext', '["\"a\"", "b"]'), '["a", "b"]'::jsonb, 'typed_value: a list, SupaBase Jump''s quotes off');
select is(cms.typed_value('multitext', '"a"'), '["a"]'::jsonb, 'typed_value: one text is a list');
select is(cms.typed_value('checkbox', '"false"'), 'false'::jsonb, 'typed_value: a checkbox');

select * from finish();
rollback;
