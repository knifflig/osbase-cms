-- The plugin's log files (src/log/sinks/file.ts) as rows of cms.logs and public.cms_logs: read once per
-- record however often the file is synced, bad lines reported, old rows pruned, rows kept when the file
-- goes, readable by the site's editors only. Rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(25);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'other@example.test');

create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;

create function pg_temp.put(p_path text, p_content text, p_user uuid default '00000000-0000-0000-0000-0000000000a1')
returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, mtime, ctime, size, user_id)
  values ('v1::' || replace(p_path, '/', '__SLASH__'), 'v1', p_path, p_content, 0, 0, 0, p_user)
  on conflict (id) do update set content = excluded.content, deleted = false;
$$;

-- one line of a log file as the plugin writes it (FileRecord in src/log/record.ts)
create function pg_temp.rec(p_seq integer, p_level text default 'warning', p_ts timestamptz default now(),
  p_session text default 's1', p_device text default 'dev12345') returns text language sql as $$
  select jsonb_build_object('ts', to_char(p_ts at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'level', p_level,
    'category', 'supabase-cms.notes', 'message', 'Record ' || p_seq, 'props', jsonb_build_object('path', 'a.md'),
    'device', p_device, 'session', p_session, 'seq', p_seq)::text;
$$;

create function pg_temp.log_path(p_name text default '2026-12-20-dev12345') returns text language sql as $$
  select '.obsidian/plugins/supabase-cms/logs/' || p_name || '.jsonl';
$$;

select pg_temp.put('.obsidian/plugins/supabase-cms/data.json', pg_read_file('/work/fixtures/settings.json'));
select cms.register_site('v1', 'Log Site');

-- the path rule
select ok(cms.is_log_path('.obsidian/plugins/supabase-cms/logs/2026-12-20-dev12345.jsonl'), 'a log file of the plugin');
select ok(cms.is_log_path('.config/plugins/supabase-cms/logs/2026-12-20-dev12345-2.jsonl'), 'in any config folder, rotated parts too');
select ok(not cms.is_log_path('.obsidian/plugins/supabase-cms/logs/x/a.jsonl') and not cms.is_log_path('.obsidian/plugins/other/logs/a.jsonl')
  and not cms.is_log_path('notes/logs/a.jsonl') and not cms.is_log_path('.obsidian/plugins/supabase-cms/data.json'), 'nothing else');
select is(cms.to_ts('2026-12-20T10:00:00.123Z'), '2026-12-20 10:00:00.123+00'::timestamptz, 'to_ts: the time as the plugin writes it');
select ok(cms.to_ts('2026-13-40T10:00:00Z') is null and cms.to_ts('yesterday') is null and cms.to_ts(null) is null, 'to_ts: null for anything else');

-- a log file arrives
select pg_temp.put(pg_temp.log_path(), pg_temp.rec(1) || E'\n' || pg_temp.rec(2, 'error') || E'\n');
select is((select count(*) from cms.logs where site = 'v1'), 2::bigint, 'each line is a row');
select results_eq($$select level, category, message, props, device, session, seq, file_path from cms.logs order by seq$$,
  $$values ('warning', 'supabase-cms.notes', 'Record 1', '{"path": "a.md"}'::jsonb, 'dev12345', 's1', 1::bigint, '.obsidian/plugins/supabase-cms/logs/2026-12-20-dev12345.jsonl'),
           ('error', 'supabase-cms.notes', 'Record 2', '{"path": "a.md"}'::jsonb, 'dev12345', 's1', 2::bigint, '.obsidian/plugins/supabase-cms/logs/2026-12-20-dev12345.jsonl')$$,
  'with its fields');
select is((select count(*) from cms.entries where file_path like '.obsidian/%'), 0::bigint, 'a log file is no entry');
select is((select count(*) from cms.files where path like '%.jsonl'), 0::bigint, 'and no file of the site');

-- synced again with more lines: only the new ones are added
select pg_temp.put(pg_temp.log_path(), pg_temp.rec(1) || E'\n' || pg_temp.rec(2, 'error') || E'\n' || pg_temp.rec(3, 'info') || E'\n');
select is((select count(*) from cms.logs), 3::bigint, 'a file synced again adds only its new lines');
select is((select count(*) from cms.issues where code = 'bad-log'), 0::bigint, 'no bad lines, no issue');

-- another device and another session: their own rows, even with the same numbers
select pg_temp.put(pg_temp.log_path('2026-12-20-other999'), pg_temp.rec(1, 'info', now(), 's1', 'other999') || E'\n' || pg_temp.rec(1, 'info', now(), 's2', 'other999'));
select is((select count(*) from cms.logs where device = 'other999'), 2::bigint, 'device and session tell records apart');

-- lines that are no log record
select pg_temp.put(pg_temp.log_path('2026-12-20-broken00'),
  'not json' || E'\n' || '[1, 2]' || E'\n' || pg_temp.rec(1, 'loud', now(), 's1', 'broken00') || E'\n'
  || '{"ts": "now", "level": "info", "category": "c", "message": "m", "device": "broken00", "session": "s", "seq": 1}' || E'\n'
  || '{"ts": "2026-12-20T10:00:00Z", "level": "info", "category": "c", "message": "m", "device": "broken00", "session": "s", "seq": 0}' || E'\n'
  || '{"ts": "2026-12-20T10:00:00Z", "level": "info", "category": "c", "message": "m", "device": "", "session": "s", "seq": 1}' || E'\n'
  || '   ' || E'\n'
  || pg_temp.rec(2, 'info', now(), 's1', 'broken00'));
select is((select count(*) from cms.logs where device = 'broken00'), 1::bigint, 'only the valid line is read');
select results_eq($$select code, scope, path, message from cms.issues where code = 'bad-log'$$,
  $$values ('bad-log', 'note', '.obsidian/plugins/supabase-cms/logs/2026-12-20-broken00.jsonl',
            '6 lines of this log file are not log records and were left out.')$$,
  'the others are reported as bad-log, once per file');
select pg_temp.put(pg_temp.log_path('2026-12-20-broken00'), pg_temp.rec(2, 'info', now(), 's1', 'broken00'));
select is((select count(*) from cms.issues where code = 'bad-log'), 0::bigint, 'the issue goes when the file is fixed');

-- a file of another user in the same vault is not read
select pg_temp.put(pg_temp.log_path('2026-12-20-stranger'), pg_temp.rec(1, 'info', now(), 's1', 'stranger'), '00000000-0000-0000-0000-0000000000b2');
select is((select count(*) from cms.logs where device = 'stranger'), 0::bigint, 'only the owner''s log files are read');

-- the plugin deletes an old log file: its rows stay
update public.vault_files set deleted = true where path = pg_temp.log_path();
select is((select count(*) from cms.logs where device = 'dev12345'), 3::bigint, 'a deleted log file keeps its rows');

-- retention: logging.tableDays
select pg_temp.put(pg_temp.log_path('2026-12-21-old00000'), pg_temp.rec(1, 'info', now() - interval '100 days', 's1', 'old00000'));
select is((select count(*) from cms.logs where device = 'old00000'), 0::bigint, 'a record older than tableDays (90) is not read');
insert into cms.logs (site, device, session, seq, ts, level, category, message, file_path)
values ('v1', 'ancient0', 's', 1, now() - interval '200 days', 'info', 'c', 'm', 'x');
select pg_temp.put(pg_temp.log_path('2026-12-20-dev12345-2'), pg_temp.rec(4));
select is((select count(*) from cms.logs where device = 'ancient0'), 0::bigint, 'older rows are deleted when a log file is read');
select pg_temp.put('.obsidian/plugins/supabase-cms/data.json',
  jsonb_set(pg_read_file('/work/fixtures/settings.json')::jsonb, '{logging,tableDays}', '0')::text);
select pg_temp.put(pg_temp.log_path('2026-12-21-old00000'), pg_temp.rec(1, 'info', now() - interval '100 days', 's1', 'old00000'));
select is((select count(*) from cms.logs where device = 'old00000'), 1::bigint, 'tableDays 0 keeps every row');

-- a second run of the setup keeps the rows (cms.reprocess reads the files again, nothing doubles)
select cms.reprocess('v1');
select is((select count(*) from cms.logs), 8::bigint, 'reprocessing adds no row twice');

-- who reads the logs
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select is((select count(*) from public.cms_logs where site = 'log-site'), 8::bigint, 'the owner reads the site''s logs, by its key');
select is((select seq from public.cms_logs limit 1), 4::bigint, 'newest first');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is((select count(*) from public.cms_logs), 0::bigint, 'another user reads none');
reset role;
set local role anon;
select throws_ok($$select * from public.cms_logs$$, '42501', null, 'anon cannot read the logs');
reset role;

select * from finish();
rollback;
