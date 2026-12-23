-- Sharing drafts: the owner of a site shares a note or the whole site with a signed-in user by e-mail
-- or with a link; who it is shared with reads the draft, its history and its attachments, nobody else
-- does; expired and ended shares count no more; a rename keeps the share; only the owner manages
-- shares. Rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'reviewer@example.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'friend@example.test');

-- sign in as a user with an e-mail address in the token, as Supabase Auth issues it
create function pg_temp.sign_in(p_user uuid, p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'email', p_email)::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;
create function pg_temp.sign_out() returns void language sql as $$
  select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
$$;
create function pg_temp.put(p_path text, p_content text, p_frontmatter jsonb default null) returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, frontmatter, mtime, ctime, size, user_id)
  values ('s1::' || p_path, 's1', p_path, p_content, p_frontmatter, 1700000000000, 1700000000000, 1,
          '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content, frontmatter = excluded.frontmatter, deleted = false;
$$;
create function pg_temp.attach(p_path text) returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, is_binary, storage_path, mtime, ctime, size, user_id)
  values ('s1::' || p_path, 's1', p_path, true, 'owner/s1/' || md5(p_path) || '.png', 0, 0, 10,
          '00000000-0000-0000-0000-0000000000a1');
$$;
-- the address a note has (noted with every right, as the reader may not see the note), and the titles
-- of the entries the current reader sees
create temp table addrs (path text primary key, route text) on commit drop;
grant select on addrs to anon, authenticated;
create function pg_temp.note_addrs() returns void language sql as $$
  insert into addrs select file_path, route from cms.entries where site = 's1'
  on conflict (path) do update set route = excluded.route;
$$;
create function pg_temp.addr(p_path text) returns text language sql as $$
  select route from addrs where path = p_path;
$$;
create function pg_temp.seen() returns text[] language sql as $$
  select coalesce(array_agg(title order by title), '{}') from public.cms_entries where site = 'shared';
$$;
create function pg_temp.file_id(p_path text) returns text language sql as $$ select 's1::' || p_path $$;

select pg_temp.put('.obsidian/plugins/osbase-cms/data.json', pg_read_file('/work/fixtures/settings.json'));
select pg_temp.attach('pages/_attachments/sketch.png');
select pg_temp.put('pages/Plan.md', E'---\ntitle: Plan\n---\nA draft ![[sketch.png|A sketch]]', '{"title": "Plan"}');
select pg_temp.put('pages/Secret.md', E'---\ntitle: Secret\n---\nNot yet', '{"title": "Secret"}');
select pg_temp.put('pages/About.md', E'---\ntitle: About\ndraft: false\n---\nHello', '{"title": "About", "draft": false}');
select cms.register_site('s1', 'shared');
select pg_temp.note_addrs();

-- the owner reads every draft, nobody else does
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About', 'Plan', 'Secret'], 'the owner reads every draft');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2', 'reviewer@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About'], 'another user reads only what is published');
reset role;

-- only the owner manages shares
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2', 'reviewer@example.test');
set local role authenticated;
select throws_ok(format($$select public.cms_share('shared', %L, 'reviewer@example.test')$$, pg_temp.addr('pages/Plan.md')),
  '42501', null, 'another user cannot share the owner''s notes');
select throws_ok($$select public.cms_share_link('shared', null)$$, '42501', null, 'nor make a share link');
select throws_ok($$select * from public.cms_shares('shared')$$, '42501', null, 'nor list the shares');
reset role;
select pg_temp.sign_out();
set local role anon;
select throws_ok($$select public.cms_share('shared', null, 'x@example.test')$$, '42501', null, 'readers without an account cannot share');
reset role;

-- the owner shares one draft with the reviewer (the address in any case)
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');
set local role authenticated;
select throws_ok($$select public.cms_share('shared', '/nowhere', 'reviewer@example.test')$$, 'P0002', null,
  'an address no note has is refused');
select throws_ok($$select public.cms_share('shared', null, 'not an address')$$, '22023', null, 'so is a bad e-mail address');
create temp table share_ids (name text, id uuid) on commit drop;
grant all on share_ids to authenticated;
insert into share_ids select 'plan', public.cms_share('shared', pg_temp.addr('pages/Plan.md'), ' Reviewer@Example.test ');
insert into share_ids select 'old', public.cms_share('shared', pg_temp.addr('pages/Secret.md'), 'reviewer@example.test', now() - interval '1 day');
select is((select count(*) from public.cms_shares('shared')), 2::bigint, 'the owner lists the shares');
select is((select title from public.cms_shares('shared') where id = (select id from share_ids where name = 'plan')), 'Plan',
  'a share names its note');
reset role;

-- the reviewer reads the shared draft, its history and its attachment, not the other draft
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2', 'reviewer@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About', 'Plan'], 'the reviewer reads the shared draft, not an expired share');
select is((select published from public.cms_entries where site = 'shared' and title = 'Plan'), false, 'and sees that it is a draft');
select is(public.cms_resolve('shared', pg_temp.addr('pages/Plan.md')) ->> 'kind', 'entry', 'cms_resolve opens it for the reviewer');
select is((select count(*) from public.cms_revisions where site = 'shared' and title = 'Plan'), 1::bigint, 'the reviewer reads its history');
select is((select count(*) from public.cms_revisions where site = 'shared' and title = 'Secret'), 0::bigint, 'not the other draft''s');
select ok(cms.is_readable_file(pg_temp.file_id('pages/_attachments/sketch.png')), 'the reviewer reads its attachment');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000c3', 'friend@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About'], 'a user it is not shared with does not read it');
select ok(not cms.is_readable_file(pg_temp.file_id('pages/_attachments/sketch.png')), 'nor its attachment');
reset role;

-- a renamed note keeps its shares
select pg_temp.put('pages/Plan v2.md', E'---\ntitle: Plan\n---\nA draft ![[sketch.png|A sketch]]', '{"title": "Plan"}');
update public.vault_files set deleted = true where id = 's1::pages/Plan.md';
select pg_temp.note_addrs();
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2', 'reviewer@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About', 'Plan'], 'a renamed note keeps its share');
reset role;

-- the whole site with a friend
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');
set local role authenticated;
insert into share_ids select 'site', public.cms_share('shared', null, 'friend@example.test');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000c3', 'friend@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About', 'Plan', 'Secret'], 'a share of the whole site shows every draft');
reset role;

-- ended: the friend reads only what is published again
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');
set local role authenticated;
select is(public.cms_unshare((select id from share_ids where name = 'site')), true, 'the owner ends a share');
select is(public.cms_unshare(gen_random_uuid()), false, 'an unknown share is no error');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000c3', 'friend@example.test');
set local role authenticated;
select is(pg_temp.seen(), array['About'], 'after it ended the draft is hidden again');
reset role;

-- share links: anyone with the token reads the note, nothing else
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');
set local role authenticated;
create temp table tokens (name text, token text) on commit drop;
grant all on tokens to authenticated, anon;
insert into tokens select 'plan', public.cms_share_link('shared', pg_temp.addr('pages/Plan v2.md'));
insert into tokens select 'site', public.cms_share_link('shared', null, now() + interval '1 day');
insert into tokens select 'old', public.cms_share_link('shared', null, now() - interval '1 minute');
reset role;
select is((select count(*) from cms.shares where token_hash = (select token from tokens where name = 'plan')), 0::bigint,
  'the token itself is not stored');
select pg_temp.sign_out();
set local role anon;
select is(public.cms_shared((select token from tokens where name = 'plan')) #>> '{entry,title}', 'Plan', 'a link opens its draft');
select is(public.cms_shared((select token from tokens where name = 'plan')) ->> 'site', 'shared', 'and names the site');
select is(public.cms_shared('wrong') ->> 'kind', 'not-found', 'a wrong token opens nothing');
select is(public.cms_shared((select token from tokens where name = 'site'), pg_temp.addr('pages/Secret.md')) #>> '{entry,title}', 'Secret',
  'a link to the whole site opens any of its notes');
select is(public.cms_shared((select token from tokens where name = 'site'), '/nowhere') ->> 'kind', 'not-found',
  'but no address it does not have');
select is(public.cms_shared((select token from tokens where name = 'old')) ->> 'kind', 'not-found', 'an expired link opens nothing');
select is(pg_temp.seen(), array['About'], 'a link changes nothing else the reader sees');
reset role;

select * from finish();
rollback;
