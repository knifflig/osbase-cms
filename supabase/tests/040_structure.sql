-- Site structure: addresses and nesting per area, order, link properties to collections, languages,
-- the site and menus from the settings, redirects, scheduling.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(84);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');

create function pg_temp.put(p_path text, p_frontmatter jsonb, p_content text default '') returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, frontmatter, tags, mtime, ctime, size, user_id)
  -- content as in a real note: the frontmatter, then the text (renames are matched by content)
  values ('v1::' || replace(p_path, '/', '__SLASH__'), 'v1', p_path, E'---\n' || p_frontmatter::text || E'\n---\n' || p_content, p_frontmatter,
          (select array_agg(t) from jsonb_array_elements_text(case when jsonb_typeof(p_frontmatter -> 'tags') = 'array' then p_frontmatter -> 'tags' end) t),
          0, 0, 0, '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content, frontmatter = excluded.frontmatter, tags = excluded.tags, deleted = false;
$$;
create function pg_temp.gone(p_path text) returns void language sql as $$
  update public.vault_files set deleted = true where path = p_path;
$$;

-- the settings: the defaults (supabase/fixtures/settings.json) with a site in two languages, menus and a
-- collection audience (entries beginner, intermediate, expert) that pages link to
insert into public.vault_files (id, vault_id, path, content, mtime, ctime, size, user_id)
select 'v1::settings', 'v1', '.obsidian/plugins/osbase-cms/data.json', (f || jsonb_build_object(
  'features', '{"multipage": true}'::jsonb,
  'site', '{"url": "https://example.com",
            "languages": [{"code": "en", "name": "English", "title": "Example", "description": "An example site", "home": "[[Home]]"},
                          {"code": "de", "name": "Deutsch", "title": "Beispiel", "description": "", "home": "[[Startseite]]"}],
            "languagePrefix": "others",
            "links": ["https://social.example/me"], "favicon": "🚀", "cover": "[[cover.png]]", "coverAlt": ""}'::jsonb,
  'pages', '{"folder": "pages", "attachments": "_attachments", "properties": [{"name": "audience", "collection": "audience", "type": "single"}]}'::jsonb,
  'menus', '[{"key": "header", "items": [
               {"label": "Blog", "target": "posts", "lang": "", "items": []},
               {"label": "", "target": "[[Secret]]", "lang": "", "items": [{"label": "", "target": "pages/About.md"}]},
               {"label": "", "target": "[[Nowhere]]", "lang": "", "items": []},
               {"label": "", "target": "pages/Guide.md", "lang": "", "items": [
                 {"label": "", "target": "pages/Guide/Install.md"}, {"label": "Setup", "target": "[[Configure]]"},
                 {"label": "", "target": "pages/Nope.md"}, {"label": "", "target": "[[Secret]]"}]},
               {"label": "", "target": "authors", "lang": "", "items": []},
               {"label": "", "target": "audience", "lang": "", "items": []},
               {"label": "RSS", "target": "https://example.com/rss.xml", "lang": "", "items": []},
               {"label": "", "target": "[[Hallo]]", "lang": "de", "items": []},
               {"label": "Heading", "target": "", "lang": "", "items": [{"label": "", "target": "pages/About.md"}]}]},
             {"key": "footer", "items": [
               {"label": "", "target": "[[Secret]]", "lang": "", "items": []},
               {"label": "", "target": "[[About|About us]]", "lang": "", "items": []},
               {"label": "", "target": "[[Nowhere]]", "lang": "", "items": []},
               {"label": "", "target": "[[Hello]]", "lang": "", "items": []}]}]'::jsonb,
  'collections', jsonb_set(f -> 'collections', '{items}', (f #> '{collections,items}') || '[{"name": "audience", "folder": "audience",
                   "kind": "entries", "public": false, "route": "audience", "nested": false, "properties": []}]')))::text,
  0, 0, 0, '00000000-0000-0000-0000-0000000000a1'
from (select pg_read_file('/work/fixtures/settings.json')::jsonb as f) x;

-- pages: a book (guide with chapters, ordered by next and order), a cycle, a draft; the home pages of
-- both languages
select pg_temp.put('pages/Guide.md', '{"title": "Guide", "draft": false, "audience": "[[guru]]"}');
select pg_temp.put('pages/Guide/Install.md', '{"title": "Install", "up": "[[Guide]]", "next": "[[Configure]]", "draft": false}');
select pg_temp.put('pages/Guide/Configure.md', '{"title": "Configure", "up": "[[Guide]]", "draft": false}');
select pg_temp.put('pages/Guide/Appendix.md', '{"title": "Appendix", "up": "[[Guide]]", "order": 99, "draft": false}');
select pg_temp.put('pages/Guide/Install/Linux.md', '{"title": "Linux", "up": "[[Install]]", "draft": false}');
select pg_temp.put('pages/Loop A.md', '{"title": "A", "up": "[[Loop B]]", "draft": false}');
select pg_temp.put('pages/Loop B.md', '{"title": "B", "up": "[[Loop A]]", "draft": false}');
select pg_temp.put('pages/About.md', '{"title": "About", "draft": false, "audience": ["[[Beginner]]", "[[Expert]]"]}');
select pg_temp.put('pages/Home.md', '{"title": "Welcome", "draft": false}');
select pg_temp.put('pages/Secret.md', '{"title": "Secret"}');
-- pages nested by folder notes: a page without up hangs below the folder note of its folder; up wins
select pg_temp.put('pages/Manual/Manual.md', '{"title": "Manual", "order": 20, "draft": false}');
select pg_temp.put('pages/Manual/Start.md', '{"title": "Start", "draft": false}');
select pg_temp.put('pages/Manual/Deep/Deep.md', '{"title": "Deep", "draft": false}');
select pg_temp.put('pages/Manual/Deep/Deeper.md', '{"title": "Deeper", "draft": false}');
select pg_temp.put('pages/Manual/Deep/Deepest.md', '{"title": "Deepest", "up": "[[Deeper]]", "draft": false}');
select pg_temp.put('pages/Hidden/Hidden.md', '{"title": "Hidden", "draft": false}');
select pg_temp.put('pages/Hidden/Child.md', '{"title": "Child", "draft": false}');
select pg_temp.put('pages/Impressum.md', '{"title": "Impressum", "lang": "de", "draft": false}');
select pg_temp.put('pages/Startseite.md', '{"title": "Startseite", "lang": "de", "order": 50, "draft": false}');
-- a footer page as Autosetup makes it (src/features/structure/manage.ts): a draft in the pages folder's footer/
select pg_temp.put('pages/footer/Contact.md', '{"title": "Contact", "description": null, "draft": true}');
-- collections
select pg_temp.put('collections/audience/Beginner.md', '{"title": "Beginner"}');
select pg_temp.put('collections/audience/Intermediate.md', '{"title": "Intermediate"}');
select pg_temp.put('collections/audience/Expert.md', '{"title": "Expert", "draft": true}');
select pg_temp.put('collections/authors/Ada.md', '{"title": "Ada Lovelace"}');
select pg_temp.put('collections/categories/Tech.md', '{"title": "Tech"}');
select pg_temp.put('collections/categories/Databases.md', '{"title": "Databases", "up": "[[Tech]]"}');
-- content: posts, a multipage post (a folder with a start page named like it, a section with its own
-- folder note, a folder without one), a post folder without a start page, an up that does not count, scheduling
select pg_temp.put('content/posts/Hello.md', '{"title": "Hello", "date": "2020-01-01", "draft": false, "authors": ["\"[[Ada]]\"", "\"[[About]]\""], "category": ["[[Databases]]", "[[Tech]]"], "order": 1, "tags": ["db"], "aliases": ["Hi there", "/old/hello"]}');
select pg_temp.put('content/posts/Hallo.md', '{"title": "Hallo", "date": "2020-01-01", "draft": false, "lang": "de", "translationOf": "[[Hello]]"}');
select pg_temp.put('content/posts/Basics/Part 2.md', '{"title": "Part 2", "date": "2020-01-02", "draft": false}');
select pg_temp.put('content/posts/Basics/Part 1.md', '{"title": "Part 1", "up": "[[Hello]]", "next": "[[Part 2]]", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Basics/Advanced/Tips.md', '{"title": "Tips", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Basics/Advanced/Advanced.md', '{"title": "Advanced", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Basics/Loose/Note.md', '{"title": "Note", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Basics/Basics.md', '{"title": "Basics", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Orphan/Page.md', '{"title": "Page", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Upped.md', '{"title": "Upped", "up": "[[Hello]]", "date": "2020-01-01", "draft": false}');
select pg_temp.put('content/posts/Soon.md', '{"title": "Soon", "date": "2999-01-01", "draft": false}');
select pg_temp.put('content/posts/Over.md', '{"title": "Over", "date": "2020-01-01", "expires": "2020-06-01", "draft": false}');
select pg_temp.put('content/posts/Undated.md', '{"title": "Undated", "draft": false}');
select cms.register_site('v1', 'site');

-- a subfolder without a folder note does not change a page's address: Autosetup's footer pages keep /contact
select is((select route from cms.entries where file_path = 'pages/footer/Contact.md'), '/contact', 'a page in a subfolder without a folder note keeps its plain address');
-- the website preview's settings (Previews, Use custom app) are the plugin's own: the database's copy leaves them out
select ok(not (cms.normalize_config('{"website": {"previews": false, "useCustomApp": true, "app": "me/site"}}'::jsonb) ? 'website'),
  'the plugin-only website settings are not in the database''s settings');

set local role anon;
select results_eq($$select path from public.cms_entries where area = 'page' order by path$$,
  array['/', '/about', '/de', '/de/impressum', '/guide', '/guide/appendix', '/guide/configure', '/guide/install', '/guide/install/linux',
        '/hidden', '/hidden/child', '/manual', '/manual/deep', '/manual/deep/deeper', '/manual/deep/deeper/deepest', '/manual/start'],
  'pages nest along up, else below the folder note of their folder (a folder note below the one above); a cycle and a draft have no address in public');
select is((select title from public.cms_entries where path = '/'), 'Welcome', 'the page a language''s Home page setting links is its home page');
select results_eq($$select title, position from public.cms_entries where parent = '/guide' order by position$$,
  $$values ('Install', 1), ('Configure', 2), ('Appendix', 3)$$, 'siblings: next/prev chain, then title; order 99 goes last');
select results_eq($$select prev, next from public.cms_entries where path = '/guide/configure'$$,
  $$values ('/guide/install', null::text)$$, 'next on Install implies prev on Configure');
select results_eq($$select path from public.cms_entries where area = 'content' order by path$$,
  array['/de/posts/hallo', '/posts/basics', '/posts/basics/advanced', '/posts/basics/advanced/tips', '/posts/basics/note',
        '/posts/basics/part-1', '/posts/basics/part-2', '/posts/hello', '/posts/upped'],
  'content: /<route>/<slug>; a multipage post''s pages below its start page, a section''s below the section, a folder without folder note skipped; up does not nest content; scheduled, expired and undated notes are not public');
select results_eq($$select title, position, next from public.cms_entries where parent = '/posts/basics' order by position$$,
  $$values ('Advanced', 1, null::text), ('Note', 2, null), ('Part 1', 3, '/posts/basics/part-2'), ('Part 2', 4, null)$$, 'the pages of a post are ordered (order, next/prev, title)');
select results_eq($$select path, post, post_title from public.cms_entries where area <> 'collection' and path in ('/posts/basics', '/posts/basics/advanced/tips', '/posts/hello', '/about') order by path$$,
  $$values ('/about', null::text, null::text), ('/posts/basics', '/posts/basics', 'Basics'),
           ('/posts/basics/advanced/tips', '/posts/basics', 'Basics'), ('/posts/hello', '/posts/hello', 'Hello')$$,
  'post and post_title: the start page of the post an entry belongs to; a single post itself; pages none');
select results_eq($$select path, parent from public.cms_entries where base = 'categories' order by path$$,
  $$values ('/categories/tech', null::text), ('/categories/tech/databases', '/categories/tech')$$, 'a nested public collection: a category tree');
select results_eq($$select path from public.cms_entries where base = 'authors'$$, array['/authors/ada'], 'a public collection: /<route>/<slug>');
select is((select count(*) from public.cms_entries where base = 'audience'), 0::bigint, 'a collection that is not public has no pages');
select results_eq($$select collection, slug, title, path from public.cms_collections where collection = 'audience' order by slug$$,
  $$values ('audience', 'beginner', 'Beginner', null::text), ('audience', 'intermediate', 'Intermediate', null)$$,
  'cms_collections: its live entries, without drafts');
select results_eq($$select slug, parent_slug, path from public.cms_collections where collection = 'categories' order by slug$$,
  $$values ('databases', 'tech', '/categories/tech/databases'), ('tech', null, '/categories/tech')$$, 'cms_collections: parents of nested entries');
select is((select relations from public.cms_entries where path = '/posts/hello'),
  '{"authors": [{"path": "/authors/ada", "slug": "ada", "title": "Ada Lovelace"}],
    "category": [{"path": "/categories/tech/databases", "slug": "databases", "title": "Databases"}]}'::jsonb,
  'relations: entries of the property''s collection, in order; a page is no author; a single property keeps its first value');
select is((select relations from public.cms_entries where path = '/about'),
  '{"audience": [{"path": null, "slug": "beginner", "title": "Beginner"}]}'::jsonb,
  'relations: an entry of a collection without pages has no path; only the first value of a single property counts');
select is((select relations from public.cms_entries where path = '/guide'), '{}'::jsonb, 'relations: a value that is no entry is left out');
select results_eq($$select path, lang, translations from public.cms_entries where title in ('Hello', 'Hallo') order by path$$,
  $$values ('/de/posts/hallo', 'de', '{"en": "/posts/hello"}'::jsonb), ('/posts/hello', 'en', '{"de": "/de/posts/hallo"}'::jsonb)$$,
  'languages: the main language has no prefix; translations know each other');
select results_eq($$select lang, name, position, main, title, description, url, links, favicon, cover from public.cms_site order by position$$,
  $$values ('en', 'English', 1, true, 'Example', 'An example site', 'https://example.com', '["https://social.example/me"]'::jsonb, '🚀', null::text),
           ('de', 'Deutsch', 2, false, 'Beispiel', 'An example site', 'https://example.com', '["https://social.example/me"]'::jsonb, '🚀', null)$$,
  'cms_site: one row per language entry, with the main language''s values where a language has none');
select results_eq($$select position, depth, parent, label, path, url, kind from public.cms_menus where menu = 'header' and lang = 'en' order by position$$,
  $$values (1, 0, null::integer, 'Blog', '/posts', null::text, null::text), (2, 0, null, 'Guide', '/guide', null, null),
           (3, 1, 2, 'Install', '/guide/install', null, null), (4, 1, 2, 'Setup', '/guide/configure', null, null),
           (5, 0, null, 'authors', '/authors', null, null), (6, 0, null, 'RSS', null, 'https://example.com/rss.xml', null),
           (7, 0, null, 'Sign in', null, null, 'sign-in')$$,
  'menus: exactly the items of the settings in their order, sub-items below their item; a base or public collection is its listing, a URL; unpublished, missing and non-public targets left out, with their sub-items; an item without target too; the Sign in item, added last, is a row of kind sign-in');
select results_eq($$select count(*) from public.cms_menus where menu = 'footer' and kind is not null$$, $$values (0::bigint)$$,
  'the footer''s Sign in item is hidden by default: no row');
select results_eq($$select count(*) from public.cms_menus where label is null$$, $$values (0::bigint)$$,
  'no row of cms_menus has a null label (a website parses label as text; the Sign in row is labelled Sign in)');
select results_eq($$select position, label, path, target_lang from public.cms_menus where menu = 'footer' and lang = 'en' order by position$$,
  $$values (1, 'About us', '/about', 'en'), (2, 'Hello', '/posts/hello', 'en')$$, 'a menu whose folder has no pages: its items only; an item whose note is not published or does not exist is left out; the link''s label counts');
select results_eq($$select position, label, path, target_lang from public.cms_menus where menu = 'footer' and lang = 'de' order by position$$,
  $$values (1, 'About us', '/about', 'en'), (2, 'Hallo', '/de/posts/hallo', 'de')$$,
  'an item leads to the translation in the menu''s language; without one to the note, and target_lang says its language');
select results_eq($$select position, depth, label, path, url, target_lang from public.cms_menus where menu = 'header' and lang = 'de' order by position$$,
  $$values (1, 0, 'Blog', '/de/posts', null::text, 'de'), (2, 0, 'Guide', '/guide', null, 'en'), (3, 1, 'Install', '/guide/install', null, 'en'),
           (4, 1, 'Setup', '/guide/configure', null, 'en'), (5, 0, 'authors', '/de/authors', null, 'de'),
           (6, 0, 'RSS', null, 'https://example.com/rss.xml', null), (7, 0, 'Hallo', '/de/posts/hallo', null, 'de'), (8, 0, 'Sign in', null, null, null)$$,
  'a menu per language: the items for every language and its own; listings with the language prefix');
select results_eq($$select tag, entries from public.cms_tags$$, $$values ('db', 1)$$, 'tags with counts');
select set_eq($$select from_path, to_path from public.cms_redirects$$,
  $$values ('/posts/hi-there', '/posts/hello'), ('/old/hello', '/posts/hello')$$, 'aliases become redirects');
reset role;

select is((select count(*) from cms.refs r join cms.entries e using (file_id) where e.area = 'content' and r.kind = 'up'), 0::bigint, 'up of content notes is ignored');
select results_eq($$select route, code from cms.entries e join cms.issues i on i.file_id = e.file_id where e.title = 'Page' and i.code = 'missing-start-page'$$,
  $$values (null::text, 'missing-start-page')$$, 'a note in a post folder without a start page has no address and is reported');
select set_eq($$select path, code from cms.issues where scope = 'site'$$,
  $$values ('pages/Loop A.md', 'up-cycle'), ('pages/Loop B.md', 'up-cycle'),
           ('content/posts/Hello.md', 'unknown-entry'), ('pages/Guide.md', 'unknown-entry'), ('content/posts/Orphan/Page.md', 'missing-start-page'),
           ('.obsidian/plugins/osbase-cms/data.json', 'missing-media'), ('.obsidian/plugins/osbase-cms/data.json', 'broken-link')$$,
  'a cycle, values that are no entry of the collection, a missing site cover and a menu item that leads nowhere are reported');
select set_eq($$select message from cms.issues where code in ('unknown-entry', 'broken-link', 'missing-media')$$,
  array['authors "About" is not an entry of the collection authors; it is left out.',
        'audience "guru" is not an entry of the collection audience; it is left out.',
        'Site cover: "cover.png" does not exist.', 'Menu header, item 3: "Nowhere" does not exist.',
        'Menu header, item 4.3: "pages/Nope.md" does not exist.', 'Menu footer, item 3: "Nowhere" does not exist.'],
  'the messages name the property, the value and the collection');
select set_eq($$select code from cms.issues where path = 'content/posts/Undated.md'$$, array['missing-date', 'missing-description'],
  'a post without a date is reported');

-- a changed slug and a renamed file both leave a redirect behind
select pg_temp.put('content/posts/Hello.md', '{"title": "Hello", "slug": "hello-world", "date": "2020-01-01", "draft": false}');
select is((select to_path from public.cms_redirects where from_path = '/posts/hello'), '/posts/hello-world', 'slug change: the old address redirects');
select pg_temp.put('pages/Guide/Configuration.md', '{"title": "Configure", "up": "[[Guide]]", "draft": false}');  -- same content
select pg_temp.gone('pages/Guide/Configure.md');
select is((select to_path from public.cms_redirects where from_path = '/guide/configure'), '/guide/configuration',
  'rename (new file first, then the tombstone): the old address redirects to the new file');
select pg_temp.put('pages/Guide/Configuration.md', '{"title": "Configure", "up": "[[Guide]]", "draft": false}', 'edited later');
select is((select to_path from public.cms_redirects where from_path = '/guide/configure'), '/guide/configuration',
  'and keeps doing so after the moved note is edited');
select is((select count(*) from public.cms_redirects where from_path = to_path), 0::bigint, 'no redirect to itself');
select pg_temp.put('pages/Guide/Configure.md', '{"title": "Configure again", "up": "[[Guide]]", "draft": false}');
select is((select count(*) from public.cms_redirects where from_path = '/guide/configure'), 0::bigint,
  'an address in use again redirects no more');

-- a parent that moves takes its children along
select pg_temp.put('pages/Guide.md', '{"title": "Guide", "slug": "docs", "draft": false}');
select is((select route from cms.entries where title = 'Linux'), '/docs/install/linux', 'children follow their parent''s address');
select is((select to_path from public.cms_redirects where from_path = '/guide/install/linux'), '/docs/install/linux', 'and redirect from the old one');

-- a child page that arrives before its parent is briefly at the top; that is no old address
select pg_temp.put('pages/Early child.md', '{"title": "Early child", "up": "[[Late parent]]", "draft": false}');
select pg_temp.put('pages/Late parent.md', '{"title": "Late parent", "draft": false}');
select is((select count(*) from public.cms_redirects where from_path = '/early-child'), 0::bigint,
  'the address it had while its parent was missing does not become a redirect');
select pg_temp.gone('pages/Late parent.md');
-- a parent that exists but is no page (yet) does not nest the child either
select pg_temp.put('collections/authors/Late parent.md', '{"title": "Late parent"}');
select is((select count(*) from cms.route_history where route = '/early-child'), 0::bigint,
  'nor the address it has while its parent is deleted');
select is((select route from cms.entries where title = 'Early child'), '/early-child', 'a parent of another base does not nest it');

-- a link to a draft is no link in public
select pg_temp.put('pages/Linker.md', '{"title": "Linker", "draft": false}', 'See [[Secret]].');
set local role anon;
select is((select path from public.cms_links where target = 'Secret'), null, 'links to unpublished notes have no address');
reset role;
select is((select count(*) from cms.issues where code = 'error'), 0::bigint, 'no processing errors');
select is((select count(*) from cms.route_history where route like '/guide/install%' or route = '/posts/hello'), 3::bigint,
  'route history keeps old addresses');

-- publishing a page makes it appear in the menus, with what was below it
select pg_temp.put('pages/Secret.md', '{"title": "Secret", "draft": false}');
set local role anon;
select results_eq($$select position, parent, label, path from public.cms_menus where menu = 'footer' and lang = 'en' order by position$$,
  $$values (1, null::integer, 'Secret', '/secret'), (2, null, 'About us', '/about'), (3, null, 'Hello', '/posts/hello-world')$$,
  'a published note brings its menu item back');
select results_eq($$select position, depth, parent, label from public.cms_menus where menu = 'header' and lang = 'en' and position <= 3 order by position$$,
  $$values (1, 0, null::integer, 'Blog'), (2, 0, null, 'Secret'), (3, 1, 2, 'About')$$, 'and in the header with its sub-items');
select ok(exists (select 1 from public.cms_menus where menu = 'header' and lang = 'en' and depth = 1 and label = 'Secret'), 'also as a sub-item');
reset role;

-- a members-only page: in the menus for members only
select pg_temp.put('pages/Club.md', '{"title": "Club", "draft": false, "access": "members"}');
update public.vault_files set content = jsonb_insert(content::jsonb, '{menus,1,items,-1}', '{"label": "", "target": "pages/Club.md", "lang": "", "items": []}', true)::text
where id = 'v1::settings';
set local role anon;
select ok(not exists (select 1 from public.cms_menus where label = 'Club'), 'a members-only page is not in the menus of anon');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000b2', 'role', 'authenticated')::text, true),
       set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
set local role authenticated;
select ok(exists (select 1 from public.cms_menus where label = 'Club' and path = '/club' and lang = 'en'), 'but in those of a member');
select ok(exists (select 1 from public.cms_paths where path = '/club'), 'and among a member''s addresses');
reset role;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);

-- languagePrefix all (the default): every address starts with its language; the old ones redirect
update public.vault_files set content = jsonb_set(content::jsonb, '{site,languagePrefix}', '"all"')::text where id = 'v1::settings';
set local role anon;
select is((select path from public.cms_entries where lang = 'en' and title = 'Welcome'), '/en', 'all: the home page is /en');
select is((select path from public.cms_entries where lang = 'en' and slug = 'about'), '/en/about', 'all: the main language has its prefix');
select is((select path from public.cms_entries where lang = 'de' and slug = 'hallo'), '/de/posts/hallo', 'all: the others keep theirs');
select results_eq($$select lang, prefix, home_path from public.cms_site order by position$$,
  $$values ('en', '/en', '/en'), ('de', '/de', '/de')$$, 'all: cms_site gives each language its prefix and home page');
select ok(exists (select 1 from public.cms_menus where menu = 'header' and lang = 'en' and label = 'Blog' and path = '/en/posts'),
  'all: listings in menus have the prefix');
select is((select to_path from public.cms_redirects where from_path = '/about'), '/en/about', 'switching the prefix leaves redirects behind');
select set_eq($$select path from public.cms_paths where kind = 'listing'$$,
  array['/en/posts', '/en/authors', '/en/categories', '/de/posts', '/de/authors', '/de/categories'],
  'cms_paths: the listing of every content base and public collection per language (not of a collection that is not public)');
select ok(exists (select 1 from public.cms_paths where path = '/en/about' and kind = 'entry' and access = 'public')
          and not exists (select 1 from public.cms_paths where path = '/en/club'),
  'cms_paths: the entries anon may read, not members-only ones');
select results_eq($$select x ->> 'kind', x ->> 'lang', x #>> '{entry,title}', x #>> '{entry,published}' from public.cms_resolve('site', ' /EN/About/ ') x$$,
  $$values ('entry', 'en', 'About', 'true')$$, 'cms_resolve: an entry, the address normalised (case, spaces, trailing slash)');
select results_eq($$select jsonb_array_length(x -> 'links'), x #>> '{links,0,target}' from public.cms_resolve('site', '/en/linker') x$$,
  $$values (1, 'Secret')$$, 'cms_resolve: with the links of its text');
reset role;
select pg_temp.put('pages/Mixed.md', '{"title": "Mixed", "draft": false}', 'First [[Guide]], then ![[About]].');
set local role anon;
select is((select array_agg(l ->> 'target') from public.cms_resolve('site', '/en/mixed') x, jsonb_array_elements(x -> 'links') l),
  array['Guide', 'About'], 'cms_resolve: links and embeds in the order of the text');
select is(public.cms_resolve('site', '/en/posts'), '{"kind": "listing", "lang": "en", "area": "content", "base": "posts", "title": "posts", "description": null}', 'cms_resolve: a listing');
select is(public.cms_resolve('site', '/about'), '{"kind": "redirect", "to_path": "/en/about", "status": 301}', 'cms_resolve: an old address');
select is(public.cms_resolve('site', '/en/club'), '{"kind": "login-required"}', 'cms_resolve: a members-only address for anon');
reset role;
select pg_temp.put('pages/Club.md', '{"title": "Club", "slug": "members-club", "draft": false, "access": "members"}');
set local role anon;
select is(public.cms_resolve('site', '/en/club'), '{"kind": "login-required"}', 'cms_resolve: an old address of a members-only note too');
select is(public.cms_resolve('site', '/nope'), '{"kind": "not-found"}', 'cms_resolve: nothing');
select is(public.cms_resolve(null, null), '{"kind": "not-found"}', 'cms_resolve: no input is nothing, no error');
select is(public.cms_api_version(), '2.5', 'the API has a version');
reset role;
select pg_temp.put('content/posts/Related.md', '{"title": "Related", "date": "2020-01-01", "draft": false, "authors": ["[[Ada]]", "[[About]]"], "category": "[[Databases]]"}');
set local role anon;
select set_eq($$select r.property, r.target, r.lang from public.cms_relations r where r.source = '/en/posts/related'$$,
  $$values ('authors', '/en/authors/ada', 'en'), ('category', '/en/categories/tech/databases', 'en')$$,
  'cms_relations: the link properties as rows, entries of the property''s collection only');
select results_eq($$select to_path, lang from public.cms_redirects where from_path = '/about'$$,
  $$values ('/en/about', 'en')$$, 'cms_redirects: the language of the address it leads to');
reset role;

-- listing titles and descriptions from the settings: the language's, else the main language's, else the name
update public.vault_files set content = jsonb_set(content::jsonb, '{content,bases,0,names}',
  '{"en": {"title": "Posts", "description": "All posts"}, "de": {"title": "Beiträge"}}')::text where id = 'v1::settings';
set local role anon;
select is(public.cms_resolve('site', '/de/posts'),
  '{"kind": "listing", "lang": "de", "area": "content", "base": "posts", "title": "Beiträge", "description": "All posts"}',
  'cms_resolve: a listing with its title and description in the language, else the main language''s');
select results_eq($$select title, description from public.cms_paths where path = '/en/authors'$$,
  $$values ('authors', null::text)$$, 'cms_paths: a listing without names is titled by its name');
reset role;
update public.vault_files set content = (
  select jsonb_set(x.c, array['collections', 'items', (y.o - 1)::text, 'names'], '{"de": {"title": "Autoren"}}')::text
  from (select content::jsonb as c from public.vault_files where id = 'v1::settings') x,
       jsonb_array_elements(x.c #> '{collections,items}') with ordinality y(v, o) where y.v ->> 'name' = 'authors')
where id = 'v1::settings';
set local role anon;
select results_eq($$select lang, label from public.cms_menus where menu = 'header' and path in ('/en/authors', '/de/authors') order by lang$$,
  $$values ('de', 'Autoren'), ('en', 'authors')$$,
  'a menu item for a listing without label shows the listing''s title in the menu''s language, else its name');
reset role;

-- home pages: a language without one falls back to the main language's (its address redirects there);
-- a home page that is no page of its language is reported; the main language must have one
update public.vault_files set content = jsonb_set(content::jsonb, '{site,languages,1,home}', '""')::text where id = 'v1::settings';
set local role anon;
select results_eq($$select home_path from public.cms_site where lang = 'de'$$, $$values ('/en')$$,
  'a language without home page gets the main language''s');
select is(public.cms_resolve('site', '/de'), '{"kind": "redirect", "to_path": "/en", "status": 302}',
  'cms_resolve: its own address redirects there, for now (302)');
select is((select path from public.cms_entries where title = 'Startseite'), '/de/startseite', 'its former home page is a page like any other');
reset role;
update public.vault_files set content = jsonb_set(jsonb_set(content::jsonb, '{site,languages,1,home}', '"[[Home]]"'),
  '{site,languages,0,home}', '""')::text where id = 'v1::settings';
update public.vault_files set content = jsonb_set(content::jsonb, '{site,languages,1,home}', '"[[Nowhere at home]]"')::text where id = 'v1::settings';
select ok(exists (select 1 from cms.issues where code = 'broken-link' and message like 'Home page (de):%'),
  'a home page link to a note that does not exist is reported');
update public.vault_files set deleted = true where path = 'pages/Startseite.md';
update public.vault_files set content = jsonb_set(content::jsonb, '{site,languages,1,home}', '"[[Startseite]]"')::text where id = 'v1::settings';
select ok(exists (select 1 from cms.issues where code = 'broken-link' and message like 'Home page (de):%'),
  'a home page link to a deleted note is reported');
update public.vault_files set deleted = false where path = 'pages/Startseite.md';
update public.vault_files set content = jsonb_set(content::jsonb, '{site,languages,1,home}', '"[[Home]]"')::text where id = 'v1::settings';
select set_eq($$select code from cms.issues where scope = 'site' and code in ('bad-home', 'missing-home')$$,
  array['bad-home', 'missing-home'], 'a home page in another language and a main language without home page are reported');

-- without the feature Multipage content: every note of a base is a single post, next, prev and same
-- are ignored (multipage-off), and no post folder is missing a start page
update public.vault_files set content = jsonb_set(content::jsonb, '{features,multipage}', 'false')::text where id = 'v1::settings';
select results_eq($$select path from cms_entries where title in ('Part 1', 'Tips', 'Page') order by title$$,
  $$values ('/en/posts/page'), ('/en/posts/part-1'), ('/en/posts/tips')$$,
  'Multipage content off: notes in post folders are single posts');
select is((select count(*)::int from cms.issues where code = 'missing-start-page'), 0, 'Multipage content off: no missing start page');
select set_eq($$select path, message from cms.issues where code = 'multipage-off'$$,
  $$values ('content/posts/Basics/Part 1.md', 'next needs the feature Multipage content (Settings → Other features); it is ignored.'),
           ('pages/Guide/Install.md', 'next needs the feature Multipage content (Settings → Other features); it is ignored.')$$,
  'Multipage content off: next, prev and same give multipage-off');
select is((select prev_id from cms.entries where title = 'Configure'), null, 'Multipage content off: no implied prev');

select * from finish();
rollback;
