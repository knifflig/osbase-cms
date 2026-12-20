-- Media: attachments synced by SupaBase Jump, which of them anyone may download, the links to them,
-- and the media notes (entries of the collection of kind media) that describe them.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(34);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'other@example.test');

create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;

create function pg_temp.put(p_path text, p_content text, p_frontmatter jsonb default null)
returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, frontmatter, mtime, ctime, size, user_id)
  values ('v1::' || replace(p_path, '/', '__SLASH__'), 'v1', p_path, p_content, p_frontmatter, 0, 0, 0,
          '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content, frontmatter = excluded.frontmatter, deleted = false;
$$;

-- the object key SupaBase Jump uses: <user>/<vault>/<base64url of the path><extension>
create function pg_temp.key(p_path text) returns text language sql immutable as $$
  select '00000000-0000-0000-0000-0000000000a1/v1/'
         || rtrim(translate(encode(convert_to(p_path, 'UTF8'), 'base64'), '+/', '-_'), '=')
         || regexp_replace(p_path, '^.*(\.[^.]+)$', '\1');
$$;
-- an attachment as SupaBase Jump stores it: a row without content and an object in the bucket
create function pg_temp.attach(p_path text) returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, is_binary, storage_path, mtime, ctime, size, user_id)
  values ('v1::' || replace(p_path, '/', '__SLASH__'), 'v1', p_path, true, pg_temp.key(p_path),
          0, 0, 1234, '00000000-0000-0000-0000-0000000000a1');
  insert into storage.objects (bucket_id, name) values ('vault-attachments', pg_temp.key(p_path));
$$;
-- what the storage service would let the current role download, as vault paths
create function pg_temp.downloadable() returns setof text language sql as $$
  select convert_from(decode(rpad(translate(regexp_replace(regexp_replace(o.name, '^.*/', ''), '\.[^.]+$', ''), '-_', '+/'),
           (length(regexp_replace(regexp_replace(o.name, '^.*/', ''), '\.[^.]+$', '')) + 3) / 4 * 4, '='), 'base64'), 'UTF8')
  from storage.objects o order by 1;
$$;

-- the default settings, with a site cover, a favicon and a logo (both as vault paths)
insert into public.vault_files (id, vault_id, path, content, mtime, ctime, size, user_id)
select 'v1::settings', 'v1', '.obsidian/plugins/supabase-cms/data.json',
       -- the main language's addresses without prefix, as these tests were written
       jsonb_set(f, '{site}', (f -> 'site') || '{"cover": "[[site.png]]", "languagePrefix": "others", "favicon": "media/fav.png",
         "logo": {"name": "Site", "alt": "", "path": "media/logo.svg", "wordmark": true}}')::text,
       0, 0, 0, '00000000-0000-0000-0000-0000000000a1'
from (select pg_read_file('/work/fixtures/settings.json')::jsonb as f) x;

select pg_temp.attach('media/site.png');
select pg_temp.attach('media/cat.png');
select pg_temp.attach('media/draft.png');
select pg_temp.attach('media/unused.png');
select pg_temp.attach('media/doc.pdf');
select pg_temp.attach('media/icon.svg');
select pg_temp.attach('media/fav.png');
select pg_temp.attach('media/logo.svg');
select pg_temp.put('content/posts/Pub.md', E'---\n---\nLook: ![[cat.png|A cat]] and [the doc](../../media/doc.pdf).\n\n```\n![[unused.png]]\n```',
  '{"title": "Pub", "date": "2020-01-01", "draft": false, "cover": "[[cat.png]]", "coverAlt": "Cat", "icon": "[[icon.svg]]"}');
select pg_temp.put('content/posts/Wip.md', E'![[draft.png]]', '{"title": "Wip", "date": "2020-01-01"}');
select pg_temp.put('content/posts/Plain.md', E'![[cat.png]]', '{"title": "Plain", "date": "2020-01-02", "draft": false, "cover": "[[cat.png]]"}');
select pg_temp.put('collections/media/Cat.md', '', '{"file": "[[cat.png]]", "alt": "A cat sitting", "caption": "Our cat", "credit": "Me", "width": 640, "height": 480}');
select pg_temp.put('collections/media/Unused.md', '', '{"file": "[[unused.png]]", "alt": "Nothing"}');
select pg_temp.put('pages/Emoji.md', 'x', '{"title": "Emoji", "draft": false, "icon": "🚀"}');
select cms.register_site('v1', 'site');

select results_eq($$select path, mime, kind, bytes from cms.files where not is_note order by path$$,
  $$values ('media/cat.png', 'image/png', 'image', 1234::bigint), ('media/doc.pdf', 'application/pdf', 'document', 1234::bigint),
           ('media/draft.png', 'image/png', 'image', 1234::bigint), ('media/fav.png', 'image/png', 'image', 1234::bigint),
           ('media/icon.svg', 'image/svg+xml', 'image', 1234::bigint), ('media/logo.svg', 'image/svg+xml', 'image', 1234::bigint),
           ('media/site.png', 'image/png', 'image', 1234::bigint), ('media/unused.png', 'image/png', 'image', 1234::bigint)$$,
  'attachments with their type from the extension (SupaBase Jump uploads everything as text/plain)');
select is((select count(*) from cms.refs r join cms.entries e using (file_id) where e.slug = 'pub' and r.kind in ('embed', 'link')), 2::bigint,
  'links in code blocks do not count');
select is((select status from cms.refs where kind = 'link' and target = '../../media/doc.pdf'), 'ok', 'a relative markdown link resolves');

-- anon
set local role anon;
select results_eq($$select * from pg_temp.downloadable()$$, array['media/cat.png', 'media/doc.pdf', 'media/fav.png', 'media/icon.svg', 'media/logo.svg', 'media/site.png'],
  'anon may download exactly the media of published entries and the site''s cover, favicon and logo: not those of drafts, not unused ones');
select is((select cover from public.cms_site), pg_temp.key('media/site.png'), 'cms_site: the cover from the settings is a storage key');
select results_eq($$select favicon, logo, logo_name, logo_alt, logo_wordmark from public.cms_site$$,
  $$values (pg_temp.key('media/fav.png'), pg_temp.key('media/logo.svg'), 'Site', null::text, true)$$,
  'cms_site: favicon and logo from vault paths are storage keys, with the logo''s name and wordmark');
select results_eq($$select name, mime, kind, alt, caption, credit, width, height from public.cms_media order by name$$,
  $$values ('cat.png', 'image/png', 'image', 'A cat sitting', 'Our cat', 'Me', 640, 480),
           ('doc.pdf', 'application/pdf', 'document', null, null, null, null::integer, null::integer),
           ('fav.png', 'image/png', 'image', null, null, null, null::integer, null::integer),
           ('icon.svg', 'image/svg+xml', 'image', null, null, null, null::integer, null::integer),
           ('logo.svg', 'image/svg+xml', 'image', null, null, null, null::integer, null::integer),
           ('site.png', 'image/png', 'image', null, null, null, null::integer, null::integer)$$,
  'cms_media: published media with the media note''s alt text, caption, credit and size');
select is((select render from public.cms_media where name = 'cat.png'),
  'storage/v1/render/image/authenticated/vault-attachments/' || pg_temp.key('media/cat.png'), 'images can be resized');
select is((select render from public.cms_media where name = 'doc.pdf'), null, 'other files cannot');
select is((select download from public.cms_media where name = 'doc.pdf'),
  'storage/v1/object/authenticated/vault-attachments/' || pg_temp.key('media/doc.pdf'), 'everything can be downloaded');
select results_eq($$select cover, cover_alt, icon from public.cms_entries where slug = 'pub'$$,
  $$values (pg_temp.key('media/cat.png'), 'Cat', pg_temp.key('media/icon.svg'))$$, 'cms_entries: cover and icon are storage keys');
select is((select icon from public.cms_entries where slug = 'emoji'), '🚀', 'an emoji icon stays text');
select results_eq($$select kind, target, label, media from public.cms_links where source = '/posts/pub' order by position$$,
  $$values ('embed', 'cat.png', 'A cat', pg_temp.key('media/cat.png')), ('link', '../../media/doc.pdf', 'the doc', pg_temp.key('media/doc.pdf'))$$,
  'cms_links: what the site replaces in the text');
select results_eq($$select e.cover_alt, l.label from public.cms_entries e join public.cms_links l on l.source = e.path where e.slug = 'plain'$$,
  $$values ('A cat sitting', 'A cat sitting')$$, 'cover and embed without their own alt text take the media note''s');
select is((select count(*) from cms.entries where media), 1::bigint, 'only the media note of a published file is visible');
select is((select count(*) from public.cms_entries where base = 'media'), 0::bigint, 'media notes have no page');
select is((select count(*) from public.cms_collections where collection = 'media'), 0::bigint, 'and are no collection entries in cms_collections');
reset role;

-- the owner sees everything, another user what anon sees
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select is((select count(*) from public.cms_media), 8::bigint, 'the owner sees all media');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is((select count(*) from pg_temp.downloadable()), 6::bigint, 'another user may download what anon may');
reset role;

-- publishing the draft publishes its image
select pg_temp.put('content/posts/Wip.md', E'![[draft.png]]', '{"title": "Wip", "date": "2020-01-01", "draft": false}');
set local role anon;
select ok('media/draft.png' in (select * from pg_temp.downloadable()), 'publishing an entry makes its media downloadable');
reset role;

-- a members-only note: its image and its media note are for members (signed in, not anonymous)
select pg_temp.attach('media/club.png');
select pg_temp.put('content/posts/Club.md', E'![[club.png]]', '{"title": "Club", "date": "2020-01-01", "draft": false, "access": "members"}');
select pg_temp.put('collections/media/Club.md', '', '{"file": "[[club.png]]", "alt": "The club"}');
-- signed out: no claims (sign-ins above last for the transaction)
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
set local role anon;
select ok('media/club.png' not in (select * from pg_temp.downloadable()), 'anon may not download the image of a members-only note');
select is((select count(*) from cms.entries where media and data ->> 'alt' = 'The club'), 0::bigint, 'nor read its media note');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select ok('media/club.png' in (select * from pg_temp.downloadable()), 'a member may download it');
select is((select alt from public.cms_media where name = 'club.png'), 'The club', 'and reads its media note');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000c3', 'role', 'authenticated', 'is_anonymous', true)::text, true),
       set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', true);
set local role authenticated;
select ok('media/club.png' not in (select * from pg_temp.downloadable()), 'an anonymous sign-in may not');
reset role;

-- renaming an attachment as SupaBase Jump does: new row and object first, then the old row is tombstoned
select pg_temp.attach('media/pets/cat.png');
update public.vault_files set deleted = true where path = 'media/cat.png';
delete from storage.objects where name = pg_temp.key('media/cat.png');
set local role anon;
select is((select cover from public.cms_entries where slug = 'pub'), pg_temp.key('media/pets/cat.png'), 'after a rename, ![[cat.png]] finds the moved file');
select ok('media/pets/cat.png' in (select * from pg_temp.downloadable()), 'and the moved file is downloadable');
reset role;

-- problems
select pg_temp.attach('elsewhere/x.png');
select pg_temp.attach('other/x.png');
select pg_temp.put('pages/Links.md', E'![[x.png|X]] [[Nowhere]] ![[gone.png|Gone]]', '{"title": "Links", "draft": false}');
select set_eq($$select code from cms.issues where path = 'pages/Links.md' and scope = 'site'$$,
  array['ambiguous-link', 'broken-link', 'missing-media'], 'ambiguous, broken and missing links are reported');
select pg_temp.attach('pages/x.png');
select is((select count(*) from cms.issues where path = 'pages/Links.md' and code = 'ambiguous-link'), 0::bigint,
  'a file in the note''s own folder wins, as in Obsidian');
select pg_temp.put('pages/Labelled.md', '', '{"title": "Labelled", "draft": false, "cover": "[[cat.png|A cat]]"}');
select set_eq($$select message from cms.issues where code = 'missing-alt'$$,
  array['embed draft.png has no alternative text.'], 'images without alternative text are reported; a media note''s alt counts');
-- cms_resolve gives an entry the media it uses (cover, icon, embeds, links); a version for caches
set local role anon;
select is((select array_agg(m ->> 'name' order by m ->> 'name') from public.cms_resolve('site', '/posts/pub') x, jsonb_array_elements(x -> 'media') m),
  array['cat.png', 'doc.pdf', 'icon.svg'], 'cms_resolve: an entry with the cms_media rows of the files it uses');
select ok((select version from public.cms_media where name = 'cat.png') is not null, 'cms_media: every file has a version');
reset role;
update storage.objects set metadata = '{"eTag": "\"abc\""}' where name = pg_temp.key('media/pets/cat.png');
set local role anon;
select is((select version from public.cms_media where name = 'cat.png'), '"abc"', 'the version is the object''s ETag where storage has one');
reset role;
update public.vault_files set deleted = true where path = 'media/doc.pdf';
select is((select count(*) from cms.issues where path = 'content/posts/Pub.md' and code = 'broken-link'), 1::bigint,
  'deleting an attachment breaks the link to it');

select * from finish();
rollback;
