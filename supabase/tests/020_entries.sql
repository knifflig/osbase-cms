-- From synced files and the synced settings to entries, and who may read them. Runs against
-- SupaBase Jump's real schema (supabase/fixtures/jump-setup.sql) and rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(54);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'other@example.test');

-- sign in as an anonymous user (Supabase's anonymous sign-in: role authenticated, is_anonymous true)
create function pg_temp.sign_in_anonymously(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'is_anonymous', true)::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;

-- sign in as a user: both the current claims setting and the legacy one (the bare test image's auth.uid() reads the latter)
create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;

create function pg_temp.put(p_path text, p_content text, p_frontmatter jsonb default null, p_tags text[] default null)
returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, frontmatter, tags, mtime, ctime, size, user_id)
  values ('v1::' || replace(p_path, '/', '__SLASH__'), 'v1', p_path, p_content, p_frontmatter, p_tags, 0, 0, 0,
          '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content, frontmatter = excluded.frontmatter,
    tags = excluded.tags, deleted = false;
$$;

-- the plugin's settings as SupaBase Jump syncs them: the default settings (supabase/fixtures/settings.json)
-- plus a collection audience (not public, a number property level) that pages link to
create function pg_temp.config() returns jsonb language sql as $$
  select jsonb_set(jsonb_set(f, '{collections,items}', (f #> '{collections,items}') || '[{"name": "audience", "folder": "audience",
           "kind": "entries", "public": false, "route": "audience", "nested": false,
           "properties": [{"name": "level", "type": "number"}, {"name": "since", "type": "date"}]}]'),
         '{pages,properties}', '[{"name": "audience", "collection": "audience", "multiple": false}]')
  from (select pg_read_file('/work/fixtures/settings.json')::jsonb as f) x;
$$;
create function pg_temp.settings(p_content text) returns void language sql as $$
  select pg_temp.put('.obsidian/plugins/supabase-cms/data.json', p_content);
$$;

-- files synced before the vault is a site
select pg_temp.put('content/posts/Hello World.md', E'---\ntitle: Hello\n---\nOne two three',
  '{"title": "Hello", "date": "2020-01-02", "draft": false, "cover": "[[cover.png]]", "mood": "happy"}', array['"news"', '#dev']);
select pg_temp.put('content/posts/Draft.md', 'wip', '{"title": "Draft", "date": "2020-01-02"}');
select pg_temp.put('content/posts/Future.md', 'later', '{"title": "Future", "date": "2999-01-01", "draft": false}');
select pg_temp.put('pages/About.md', 'about us', '{"draft": false, "date": "2020-01-01"}');
select pg_temp.put('notes/Private.md', 'secret', '{"draft": false, "date": "2020-01-01"}');
select pg_temp.put('content/news/Unregistered.md', 'x', '{"title": "Unregistered", "draft": false, "date": "2020-01-01"}');
select pg_temp.put('content/_attachments/Attached.md', 'x', '{"title": "Attached", "draft": false, "date": "2020-01-01"}');
select pg_temp.put('content/posts/Hello World (conflict iPhone 2026-11-20 1405).md', 'copy', '{"draft": false, "date": "2020-01-01"}');
select pg_temp.put('.obsidian/app.json', '{}');
select pg_temp.put('collections/audience/Beginner.md', 'new here', '{"title": "Beginner", "level": 1, "since": "2020-01-01", "colour": "green"}');
select pg_temp.put('collections/audience/Expert.md', 'old hand', '{"title": "Expert", "level": "lots", "draft": true}');

select is((select count(*) from cms.entries), 0::bigint, 'nothing is processed before the vault is registered');
select throws_ok($$select cms.register_site('nope')$$, null, null, 'registering an unknown vault fails');

-- registered, but the settings are not synced yet
select is(cms.register_site('v1', 'My Site'), 0, 'without settings no note is processed');
select results_eq($$select code, scope from cms.issues$$, $$values ('no-settings', 'site')$$, 'and the owner is told to sync the settings');
select ok((select message from cms.issues where code = 'no-settings') like '%Sync settings, themes and plugins%', 'naming SupaBase Jump''s option');
select is((select count(*) from cms.files where site = 'v1'), 9::bigint, 'cms.files: every live file of the vault (not hidden folders, not conflict copies)');

-- the settings arrive: the whole site is processed
select pg_temp.settings(pg_temp.config()::text);
select is((select config from cms.sites where vault_id = 'v1'), pg_temp.config(), 'cms.sites.config holds the synced settings');
select is((select count(*) from cms.issues where code = 'no-settings'), 0::bigint, 'the settings are there');
select set_eq($$select file_path from cms.entries$$,
  array['content/posts/Hello World.md', 'content/posts/Draft.md', 'content/posts/Future.md', 'pages/About.md',
        'collections/audience/Beginner.md', 'collections/audience/Expert.md'],
  'notes of the page area, the content base and the collection; not outside, not in an unregistered folder, not in attachments');
select is((select count(*) from cms.files where path like '.obsidian/%'), 0::bigint, 'the settings file is no file of the site');

select results_eq(
  $$select area, base, slug, title, draft, tags, word_count, reading_time, data, route from cms.entries where file_path = 'content/posts/Hello World.md'$$,
  $$values ('content', 'posts', 'hello-world', 'Hello', false, array['news', 'dev'], 3, 1, '{}'::jsonb, '/en/posts/hello-world')$$,
  'content: properties, default slug, clean tags, no unregistered property, body without frontmatter, address');
select results_eq(
  $$select area, base, slug, title, route from cms.entries where file_path = 'pages/About.md'$$,
  $$values ('page', 'pages', 'about', 'About', '/en/about')$$,
  'a page; the title defaults to the file name');
select is((select count(*) from cms.issues where code = 'missing-title'), 1::bigint, 'the missing title is reported');

-- typed properties of a collection
select results_eq($$select area, base, draft, data, route from cms.entries where slug = 'beginner'$$,
  $$values ('collection', 'audience', false, '{"level": 1, "since": "2020-01-01"}'::jsonb, null::text)$$,
  'a collection entry: live without draft, typed properties in data, unregistered ones left out, no address in a collection that is not public');
select results_eq($$select data from cms.entries where slug = 'expert'$$, $$values ('{}'::jsonb)$$, 'a value that does not fit is left out');
select results_eq($$select code, scope, message from cms.issues where path = 'collections/audience/Expert.md'$$,
  $$values ('bad-value', 'note', 'level should be a number; the value was left out.')$$, 'and reported');

-- the trigger keeps entries in step
select pg_temp.put('content/posts/New.md', 'new', '{"title": "New", "date": "2020-01-03", "draft": false}');
select is((select count(*) from cms.entries where slug = 'new'), 1::bigint, 'insert: a new note becomes an entry');
select pg_temp.put('content/posts/New.md', 'changed', '{"title": "Newer", "date": "2020-01-03", "draft": false}');
select is((select title from cms.entries where slug = 'new'), 'Newer', 'update: the entry follows the note');
update public.vault_files set deleted = true where path = 'content/posts/New.md';
select is((select count(*) from cms.entries where slug = 'new'), 0::bigint, 'tombstone: the entry is gone');

-- problems never fail the write of the note
select lives_ok($$select pg_temp.put('content/posts/Bad.md', 'x', '{"date": "soon"}')$$, 'a bad note is still written');
select set_eq($$select code from cms.issues where path = 'content/posts/Bad.md'$$,
  array['missing-title', 'bad-date', 'missing-description'], 'its problems are reported');
select pg_temp.put('content/posts/Odd.md', 'x', jsonb_build_object('title', 'Odd', 'date', '2020-01-01', 'updated', 'later',
  'expires', 'never', 'metaTitle', repeat('x', 70), 'description', 'short'));
select set_eq($$select code from cms.issues where path = 'content/posts/Odd.md'$$,
  array['bad-date', 'bad-date', 'title-length', 'description-length'], 'updated, expires, an overlong metaTitle and a short description are reported');
select pg_temp.put('content/posts/Undated.md', 'x', '{"title": "Undated", "description": "A post without a date is never published, however long this description is."}');
select set_eq($$select code from cms.issues where path = 'content/posts/Undated.md'$$, array['missing-date'], 'content needs a date');
select lives_ok($$select pg_temp.put('content/posts/Weird.md', 'x', '["not", "an", "object"]')$$, 'frontmatter that is not an object is tolerated');

-- slug collisions, and a rename as SupaBase Jump does it: new row first, tombstone second
select pg_temp.put('content/posts/hello world.md', 'renamed', '{"title": "Hello again", "date": "2020-01-02", "draft": false}');
select is((select count(*) from cms.issues where code = 'path-taken'), 1::bigint, 'second note with the same address is reported');
select is((select title from cms.entries where route = '/en/posts/hello-world' and route_ok), 'Hello', 'the first note keeps the address');
update public.vault_files set deleted = true where path = 'content/posts/Hello World.md';
select is((select title from cms.entries where route = '/en/posts/hello-world' and route_ok), 'Hello again', 'the waiting note takes over the freed address');
select is((select count(*) from cms.issues where code = 'path-taken'), 0::bigint, 'and the report is cleared');

-- a change of the settings processes the whole site again
select pg_temp.settings(jsonb_set(pg_temp.config(), '{content,bases,0,route}', '"blog"')::text);
select is((select route from cms.entries where title = 'Hello again'), '/en/blog/hello-world', 'a new route of the content base moves its notes');
select pg_temp.settings('{"content": ');
select is((select count(*) from cms.entries), 0::bigint, 'settings that are not valid JSON: nothing is processed');
select ok((select message from cms.issues where code = 'no-settings') like '%not valid JSON%', 'and the owner is told why');
select pg_temp.settings(pg_temp.config()::text);
select is((select route from cms.entries where title = 'Hello again'), '/en/posts/hello-world', 'valid settings again: everything is back');

-- members only: access members; any other value is reported and read as members
select pg_temp.put('content/posts/Members.md', 'for members', '{"title": "Members", "date": "2020-01-02", "draft": false, "access": "members"}');
select pg_temp.put('content/posts/Typo.md', 'typo', '{"title": "Typo", "date": "2020-01-02", "draft": false, "access": "everyone"}');
select results_eq($$select file_path, access from cms.entries where file_path in ('content/posts/Members.md', 'content/posts/Typo.md', 'pages/About.md') order by file_path$$,
  $$values ('content/posts/Members.md', 'members'), ('content/posts/Typo.md', 'members'), ('pages/About.md', 'public')$$,
  'access: public by default, members as written, an unknown value read as members');
select is((select message from cms.issues where path = 'content/posts/Typo.md' and code = 'bad-value'),
  'access must be public or members; the note is treated as members only.', 'and reported');

-- who reads what
set local role anon;
select is(public.cms_resolve('my-site', '/en/posts/members')->>'kind', 'login-required', 'anon asking for a members-only address is told to sign in');
select is(public.cms_resolve('my-site', '/en/posts/draft')->>'kind', 'not-found', 'but learns nothing about a draft');
select ok(not cms.is_member('v1') and not cms.can_edit('v1'), 'anon is no member and no editor');
select results_eq($$select slug from public.cms_entries order by slug$$, array['about', 'hello-world'],
  'anon reads published entries only: no draft, no future date, nothing outside the CMS folders, no conflict copy');
select results_eq($$select collection, slug, path, data from public.cms_collections$$,
  $$values ('audience', 'beginner', null::text, '{"level": 1, "since": "2020-01-01"}'::jsonb)$$,
  'cms_collections: the live entries of a collection, also without their own page');
select is((select site from public.cms_entries limit 1), 'my-site', 'entries carry the site key');
select throws_ok($$select * from cms.sites$$, '42501', null, 'anon cannot read cms.sites (and the settings in it)');
select throws_ok($$select * from public.cms_issues$$, '42501', null, 'anon cannot read issues');
select throws_ok($$insert into cms.entries (site, site_key, owner, file_id, file_path, area, base, slug, title) values ('v1', 'x', gen_random_uuid(), 'x', 'x', 'page', 'pages', 'x', 'x')$$,
  '42501', null, 'anon cannot write entries');
select throws_ok($$select cms.reprocess('v1')$$, '42501', null, 'anon cannot call cms functions');
reset role;

select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select ok((select count(*) from public.cms_entries where draft) > 0, 'the owner also reads drafts');
select ok(cms.can_edit('v1') and cms.is_member('v1'), 'the owner is an editor and a member');
select is((select published from public.cms_entries where slug = 'draft'), false, 'a draft is marked as not published, for a preview');
select ok((select count(*) from public.cms_issues) > 0, 'the owner reads the issues');
select is((select array_agg(distinct site) from public.cms_issues), array['my-site'], 'issues name the site by its key, as the other views do');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select results_eq($$select slug from public.cms_entries order by slug$$, array['about', 'hello-world', 'members', 'typo'],
  'another signed-in user is a member: published entries, members only ones too, no drafts');
select is((select count(*) from public.cms_issues), 0::bigint, 'another user reads no issues');
select ok(cms.is_member('v1') and not cms.can_edit('v1'), 'another user is a member, no editor');
select is(public.cms_resolve('my-site', '/en/posts/members/')->>'kind', 'entry', 'a member gets the members-only entry (trailing slash ignored)');
reset role;
select pg_temp.sign_in_anonymously('00000000-0000-0000-0000-0000000000c3');
set local role authenticated;
select results_eq($$select slug from public.cms_entries order by slug$$, array['about', 'hello-world'],
  'an anonymous sign-in is no member: public entries only');
reset role;

select * from finish();
rollback;
