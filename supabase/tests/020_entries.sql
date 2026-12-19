-- From synced files to entries, and who may read them. Runs against SupaBase Jump's real schema
-- (supabase/fixtures/jump-setup.sql) and rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'other@example.test');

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

-- files synced before the vault is a site
select pg_temp.put('content/posts/Hello World.md', E'---\ntitle: Hello\n---\nOne two three',
  '{"title": "Hello", "date": "2020-01-02", "draft": false, "image": "[[cover.png]]", "series": "intro"}', array['"news"', 'dev']);
select pg_temp.put('content/posts/Draft.md', 'wip', '{"title": "Draft", "date": "2020-01-02"}');
select pg_temp.put('content/posts/Future.md', 'later', '{"title": "Future", "date": "2999-01-01", "draft": false}');
select pg_temp.put('content/About.md', 'about us', '{"draft": false, "date": "2020-01-01"}');
select pg_temp.put('notes/Private.md', 'secret', '{"draft": false, "date": "2020-01-01"}');
select pg_temp.put('content/posts/Hello World (conflict iPhone 2026-11-20 1405).md', 'copy', '{"draft": false, "date": "2020-01-01"}');
select pg_temp.put('.obsidian/app.json', '{}');

select is((select count(*) from cms.entries), 0::bigint, 'nothing is processed before the vault is registered');
select throws_ok($$select cms.register_site('nope')$$, null, null, 'registering an unknown vault fails');
select is(cms.register_site('v1', 'content', 'My Site'), 4, 'register_site backfills: 3 posts and 1 page');

select results_eq(
  $$select type, slug, title, draft, tags, image, word_count, data from cms.entries where path = 'content/posts/Hello World.md'$$,
  $$values ('post', 'hello-world', 'Hello', false, array['news', 'dev'], '[[cover.png]]', 3, '{"series": "intro"}'::jsonb)$$,
  'properties, default slug, unquoted tags, rest of the frontmatter, body without frontmatter');
select results_eq(
  $$select type, slug, title from cms.entries where path = 'content/About.md'$$,
  $$values ('page', 'about', 'About')$$,
  'a note outside posts/ is a page; the title defaults to the file name');
select is((select count(*) from cms.issues where code = 'missing-title'), 1::bigint, 'the missing title is reported');

-- the trigger keeps entries in step
select pg_temp.put('content/posts/New.md', 'new', '{"title": "New", "date": "2020-01-03", "draft": false}');
select is((select count(*) from cms.entries where slug = 'new'), 1::bigint, 'insert: a new note becomes an entry');
select pg_temp.put('content/posts/New.md', 'changed', '{"title": "Newer", "date": "2020-01-03", "draft": false}');
select is((select title from cms.entries where slug = 'new'), 'Newer', 'update: the entry follows the note');
update public.vault_files set deleted = true where path = 'content/posts/New.md';
select is((select count(*) from cms.entries where slug = 'new'), 0::bigint, 'tombstone: the entry is gone');

-- problems never fail the write of the note
select lives_ok($$select pg_temp.put('content/posts/Bad.md', 'x', '{"type": "doc", "date": "soon"}')$$, 'a bad note is still written');
select is((select count(*) from cms.entries where path = 'content/posts/Bad.md'), 0::bigint, 'unknown type: no entry');
select set_eq($$select code from cms.issues where path = 'content/posts/Bad.md'$$,
  array['unknown-type', 'missing-title', 'bad-date'], 'its problems are reported');
select lives_ok($$select pg_temp.put('content/posts/Weird.md', 'x', '["not", "an", "object"]')$$, 'frontmatter that is not an object is tolerated');

-- slug collisions, and a rename as SupaBase Jump does it: new row first, tombstone second
select pg_temp.put('content/posts/hello world.md', 'renamed', '{"title": "Hello again", "date": "2020-01-02", "draft": false}');
select is((select count(*) from cms.issues where code = 'slug-taken'), 1::bigint, 'second note with the same slug is reported');
select is((select title from cms.entries where slug = 'hello-world'), 'Hello', 'the first note keeps the slug');
update public.vault_files set deleted = true where path = 'content/posts/Hello World.md';
select is((select title from cms.entries where slug = 'hello-world'), 'Hello again', 'the waiting note takes over the freed slug');
select is((select count(*) from cms.issues where code = 'slug-taken'), 0::bigint, 'and the report is cleared');

-- who reads what
set local role anon;
select results_eq($$select slug from public.cms_entries order by slug$$, array['about', 'hello-world'],
  'anon reads published entries only: no draft, no future date, nothing outside the content folder, no conflict copy');
select is((select site from public.cms_entries limit 1), 'my-site', 'entries carry the site key');
select throws_ok($$select * from cms.sites$$, '42501', null, 'anon cannot read cms.sites');
select throws_ok($$select * from public.cms_issues$$, '42501', null, 'anon cannot read issues');
select throws_ok($$insert into cms.entries (site, site_key, owner, file_id, path, type, slug, title) values ('v1', 'x', gen_random_uuid(), 'x', 'x', 'post', 'x', 'x')$$,
  '42501', null, 'anon cannot write entries');
select throws_ok($$select cms.reprocess('v1')$$, '42501', null, 'anon cannot call cms functions');
reset role;

select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select ok((select count(*) from public.cms_entries where draft) > 0, 'the owner also reads drafts');
select ok((select count(*) from public.cms_issues) > 0, 'the owner reads the issues');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select results_eq($$select slug from public.cms_entries order by slug$$, array['about', 'hello-world'], 'another user reads published entries only');
select is((select count(*) from public.cms_issues), 0::bigint, 'another user reads no issues');
reset role;

select * from finish();
rollback;
