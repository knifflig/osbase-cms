-- cms.unregister_site: forgets a registered site and everything derived from it, keeps the synced files,
-- never raises, and only the database owner may call it (scripts/cleanup.sh runs it with the service
-- role's admin access). Rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test');

create function pg_temp.put(p_vault text, p_path text, p_content text) returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, mtime, ctime, size, user_id)
  values (p_vault || '::' || replace(p_path, '/', '__SLASH__'), p_vault, p_path, p_content, 0, 0, 0,
          '00000000-0000-0000-0000-0000000000a1');
$$;

select pg_temp.put('v1', '.obsidian/plugins/osbase-cms/data.json', pg_read_file('/work/fixtures/settings.json'));
select pg_temp.put('v1', 'pages/About.md', '---\ntitle: About\n---\nHello');
select pg_temp.put('v2', '.obsidian/plugins/osbase-cms/data.json', pg_read_file('/work/fixtures/settings.json'));
select pg_temp.put('v2', 'pages/About.md', '---\ntitle: About\n---\nHello');
select cms.register_site('v1', 'one');
select cms.register_site('v2', 'two');

select ok((select count(*) from cms.files where site = 'v1') > 0, 'the site has derived rows');
select is(cms.unregister_site('v1'), true, 'a registered site is forgotten');
select is((select count(*) from cms.sites where vault_id = 'v1'), 0::bigint, 'its row in cms.sites is gone');
select is((select count(*) from cms.files where site = 'v1'), 0::bigint, 'and everything derived from it');
select is((select count(*) from public.vault_files where vault_id = 'v1'), 2::bigint, 'the synced files stay');
select is((select count(*) from cms.sites where vault_id = 'v2'), 1::bigint, 'other sites stay');
select is(cms.unregister_site('nope'), false, 'an unknown vault id is no error');

set local role authenticated;
select throws_ok($$select cms.unregister_site('v2')$$, '42501', null, 'signed-in users cannot call it');
reset role;

select * from finish();
rollback;
