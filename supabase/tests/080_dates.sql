-- created, updated and the history of a note come from the database (cms.notes, cms.revisions), not
-- from properties: a new row of history only when the note and what the website shows both changed,
-- renames keep the note's id and history, a deleted note takes its history with it, the newest 100
-- rows are kept, and only who may read the note as a draft reads its history. Rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'other@example.test');

create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;

-- a synced file: modified and created times in ms since 1970, as SupaBase Jump writes them
create function pg_temp.put(p_path text, p_content text, p_frontmatter jsonb default null,
                            p_mtime bigint default 1700000000000, p_ctime bigint default 1690000000000)
returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, frontmatter, mtime, ctime, size, user_id)
  values ('d1::' || p_path, 'd1', p_path, p_content, p_frontmatter, p_mtime, p_ctime, length(p_content),
          '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content, frontmatter = excluded.frontmatter,
    mtime = excluded.mtime, ctime = excluded.ctime, deleted = false;
$$;
create function pg_temp.gone(p_path text) returns void language sql as $$
  update public.vault_files set deleted = true where id = 'd1::' || p_path;
$$;
create function pg_temp.entry(p_path text) returns cms.entries language sql as $$
  select * from cms.entries where site = 'd1' and file_path = p_path;
$$;
create function pg_temp.history(p_path text) returns bigint language sql as $$
  select count(*) from cms.revisions r join cms.notes n using (note_id) where n.site = 'd1' and n.file_path = p_path;
$$;

select pg_temp.put('.obsidian/plugins/osbase-cms/data.json', pg_read_file('/work/fixtures/settings.json'));
select cms.register_site('d1', 'dates');

-- a new note: created from the file (the earlier of created and modified), updated its modified time
select pg_temp.put('pages/About.md', E'---\ntitle: About\nupdated: 2020-01-01\n---\nHello', '{"title": "About", "updated": "2020-01-01"}');
select is((pg_temp.entry('pages/About.md')).created, to_timestamp(1690000000), 'created: the file''s created time');
select is((pg_temp.entry('pages/About.md')).updated, to_timestamp(1700000000), 'updated: the file''s modified time, not the property');
select is(pg_temp.history('pages/About.md'), 1::bigint, 'a new note has one row of history');
select is((select count(*) from cms.issues where site = 'd1' and code = 'bad-date'), 0::bigint, 'an updated property is not checked');

-- a copy resets the created time: the modified time is earlier and counts
select pg_temp.put('pages/Copied.md', 'Copied', null, 1700000000000, 1800000000000);
select is((pg_temp.entry('pages/Copied.md')).created, to_timestamp(1700000000), 'created: the modified time when the created time is later');

-- synced again unchanged (another device touched it): no history, same dates
select pg_temp.put('pages/About.md', E'---\ntitle: About\nupdated: 2020-01-01\n---\nHello', '{"title": "About", "updated": "2020-01-01"}', 1710000000000);
select is(pg_temp.history('pages/About.md'), 1::bigint, 'an unchanged note gets no history');
select is((pg_temp.entry('pages/About.md')).updated, to_timestamp(1700000000), 'and keeps its updated time');

-- a property the CMS does not process changed: nothing the website shows changed
select pg_temp.put('pages/About.md', E'---\ntitle: About\nupdated: 2021-05-05\n---\nHello', '{"title": "About", "updated": "2021-05-05"}');
select is(pg_temp.history('pages/About.md'), 1::bigint, 'a change the website does not show gets no history');

-- the text changed: a new row at the time of the sync
select pg_temp.put('pages/About.md', E'---\ntitle: About\n---\nHello world', '{"title": "About"}');
select is(pg_temp.history('pages/About.md'), 2::bigint, 'an edit adds a row of history');
select is((pg_temp.entry('pages/About.md')).updated, now(), 'updated: the time of the edit''s sync');
select is((select r.body from cms.revisions r join cms.notes n using (note_id)
           where n.site = 'd1' and n.file_path = 'pages/About.md' order by r.at desc, r.id desc limit 1),
          'Hello world', 'the row holds the text then');
select is((pg_temp.entry('pages/About.md')).created, to_timestamp(1690000000), 'created stays');

-- processed again (a new version of the setup SQL, a changed setting): no history, same dates
select cms.reprocess('d1');
select is(pg_temp.history('pages/About.md'), 2::bigint, 'reprocessing adds no history');
select is((pg_temp.entry('pages/About.md')).updated, now(), 'and keeps updated');

-- renamed: SupaBase Jump writes the new file first, then deletes the old one
select pg_temp.put('pages/About us.md', E'---\ntitle: About\n---\nHello world', '{"title": "About"}', 1720000000000, 1720000000000);
select pg_temp.gone('pages/About.md');
select is(pg_temp.history('pages/About us.md'), 2::bigint, 'a renamed note keeps its history');
select is((pg_temp.entry('pages/About us.md')).created, to_timestamp(1690000000), 'and its created time');
select is((select count(*) from cms.notes where site = 'd1' and file_path = 'pages/About.md'), 0::bigint, 'the old path is no note any more');

-- deleted: its history goes with it
select pg_temp.gone('pages/Copied.md');
select is((select count(*) from cms.notes where site = 'd1' and file_path = 'pages/Copied.md'), 0::bigint, 'a deleted note is forgotten');

-- the newest 100 rows are kept: 100 older rows, then one more edit
select pg_temp.put('pages/Busy.md', 'v0');
insert into cms.revisions (note_id, site, at, file_path, source_hash, hash, body, props)
select n.note_id, 'd1', now() - make_interval(days => i), n.file_path, 'old' || i, 'old' || i, 'v', '{}'
from cms.notes n, generate_series(1, 100) i where n.site = 'd1' and n.file_path = 'pages/Busy.md';
select pg_temp.put('pages/Busy.md', 'v1');
select is(pg_temp.history('pages/Busy.md'), 100::bigint, 'the newest 100 rows of history are kept');

-- only who may read the note as a draft reads its history
set local role anon;
select throws_ok($$select count(*) from public.cms_revisions$$, '42501', null, 'readers without an account cannot read the history');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is((select count(*) from public.cms_revisions where site = 'dates'), 0::bigint, 'another user reads no history');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select is((select count(*) from public.cms_revisions where site = 'dates' and title = 'About'), 2::bigint, 'the owner reads the history of a note');
reset role;

select * from finish();
rollback;
