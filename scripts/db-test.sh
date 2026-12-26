#!/usr/bin/env bash
# Tests the setup SQL (supabase/versions/cms.vN.sql, one full file per schema version) and
# cms.down.sql against a throwaway Supabase Postgres in Docker.
# Run: scripts/db-test.sh   (needs Docker; nothing is installed, the container is removed afterwards)
#
# Component: the upstream image ghcr.io/supabase/postgres (same version as the dev stack) with the
# roles, the auth and storage schemas and pgTAP that a Supabase project has. Checked and not used:
# `supabase start` (Supabase CLI) starts the whole stack (ten images) for tests that need the
# database only.
#
# Order: storage and realtime stubs + SupaBase Jump's setup (fixtures) ->
#   update: every released version with a site and its notes -> the latest -> the site, its notes and
#   what is kept (addresses, logs) are still there -> removal;
#   refuse: a schema older than the oldest released version -> the latest stops with an error -> removal;
#   fresh: the latest -> the latest again (must be repeatable) -> pgTAP files in supabase/tests ->
#   another function on the domain "*/*" (setup again, removal keeps the domain) -> removal -> nothing of
#   ours may be left -> removal again.
set -euo pipefail

IMAGE=${CMS_TEST_IMAGE:-ghcr.io/supabase/postgres:17.6.1.136@sha256:f371b5f3f2ac0a05703f33d6e6134515fb2498cab708fb948a0aeb7481467c00}
root=$(cd "$(dirname "$0")/.." && pwd)
name="cms-db-test-$$"

docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=postgres -v "$root/supabase:/work:ro" "$IMAGE" > /dev/null
trap 'docker rm -f "$name" > /dev/null 2>&1 || true' EXIT

# notices (objects that already exist or do not exist yet) are expected on repeated runs
sql() { docker exec -i -e PGOPTIONS="-c client_min_messages=warning" "$name" psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -h localhost "$@"; }

# the image runs its init scripts on a temporary server first, then restarts for real
for _ in $(seq 60); do
  if docker logs "$name" 2>&1 | grep -q "PostgreSQL init process complete" && sql -c 'select 1' > /dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "${ready:-}" = 1 ] || { echo "the database did not start"; docker logs "$name" 2>&1 | tail -20; exit 1; }

echo "== SupaBase Jump setup (fixture)"
sql -f /work/fixtures/storage-stub.sql > /dev/null
sql -f /work/fixtures/realtime-stub.sql > /dev/null
sql -f /work/fixtures/jump-setup.sql > /dev/null
failed=0
check() { if [ "$2" = "$3" ]; then echo "ok - $1"; else echo "not ok - $1 (got '$2', want '$3')"; failed=1; fi; }

# the versions, oldest first (numeric order: v10 comes after v9); the last one is what the plugin ships
mapfile -t versions < <(find "$root/supabase/versions" -maxdepth 1 -name 'cms.v*.sql' | sed -E 's#.*/cms\.v([0-9]+)\.sql$#\1#' | sort -n)
latest=${versions[-1]}
echo "== versions: ${versions[*]} (latest v$latest)"

for v in "${versions[@]}"; do
  [ "$v" = "$latest" ] && continue
  echo "== update: v$v with a site -> v$latest"
  sql -f "/work/versions/cms.v$v.sql" > /dev/null
  sql -c "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'up@example.test');
    insert into public.vault_files (id, vault_id, path, content, frontmatter, mtime, ctime, size, user_id)
    values ('up::A', 'up', 'pages/A.md', E'---\\ntitle: A\\ndraft: false\\n---\\nHello', '{\"title\": \"A\", \"draft\": false}',
            1700000000000, 1690000000000, 40, '00000000-0000-0000-0000-0000000000a1'),
           ('up::S', 'up', '.obsidian/plugins/osbase-cms/data.json', '{}', null, 0, 0, 2, '00000000-0000-0000-0000-0000000000a1');
    select cms.register_site('up');
    insert into cms.route_history (site, route, file_path) values ('up', '/en/old-a', 'pages/A.md') on conflict do nothing;
    insert into cms.logs (site, device, session, seq, ts, level, category, message, file_path)
    values ('up', 'd', 's', 1, now(), 'info', 'osbase-cms.test', 'kept', 'logs/x.jsonl');" > /dev/null
  # the history and the shares (schema 5 and later): one share of the note, its revisions as the version made them
  kept=$(sql -At -c "select to_regclass('cms.shares') is not null")
  if [ "$kept" = t ]; then
    sql -c "insert into cms.shares (site, note_id, email) select 'up', note_id, 'kept@example.test' from cms.notes where site = 'up';" > /dev/null
    before=$(sql -At -c "select (select count(*) from cms.notes where site = 'up') || '/' || (select count(*) from cms.revisions where site = 'up')")
  fi
  sql -f "/work/versions/cms.v$latest.sql" > /dev/null
  check "v$v -> v$latest: the logs are kept" "$(sql -At -c "select count(*) from cms.logs where site = 'up' and message = 'kept'")" 1
  if [ "$kept" = t ]; then
    check "v$v -> v$latest: the notes and their revisions are kept" "$(sql -At -c "select (select count(*) from cms.notes where site = 'up') || '/' || (select count(*) from cms.revisions where site = 'up')")" "$before"
    check "v$v -> v$latest: the shares are kept" "$(sql -At -c "select count(*) from cms.shares where site = 'up' and email = 'kept@example.test'")" 1
  fi
  if [ "$latest" -ge 6 ]; then
    check "v$v -> v$latest: the site key is gone" "$(sql -At -c "select count(*) from information_schema.columns where table_schema = 'cms' and table_name = 'sites' and column_name = 'key'")" 0
    check "v$v -> v$latest: the site is read by its vault id" "$(sql -At -c "select public.cms_resolve('up', '/en/a') #>> '{entry,vault_id}'")" up
  fi
  check "v$v -> v$latest: schema version" "$(sql -At -c "select value from cms.meta where key = 'schema_version'")" "$latest"
  check "v$v -> v$latest: the site is kept" "$(sql -At -c "select count(*) from cms.sites where vault_id = 'up'")" 1
  check "v$v -> v$latest: the note is a page again" "$(sql -At -c "select count(*) from cms.entries where site = 'up' and file_path = 'pages/A.md'")" 1
  check "v$v -> v$latest: old addresses are kept" "$(sql -At -c "select count(*) from cms.route_history where site = 'up' and route = '/en/old-a'")" 1
  check "v$v -> v$latest: created comes from the file" "$(sql -At -c "select created = to_timestamp(1690000000) from cms.entries where site = 'up' and file_path = 'pages/A.md'")" t
  check "v$v -> v$latest: updated comes from the file" "$(sql -At -c "select updated = to_timestamp(1700000000) from cms.entries where site = 'up' and file_path = 'pages/A.md'")" t
  sql -f "/work/versions/cms.v$latest.sql" > /dev/null
  check "v$v -> v$latest, run again: updated is kept" "$(sql -At -c "select updated = to_timestamp(1700000000) from cms.entries where site = 'up' and file_path = 'pages/A.md'")" t
  sql -c "delete from public.vault_files where vault_id = 'up'; delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';" > /dev/null
  sql -f /work/cms.down.sql > /dev/null
done

echo "== refuse: a schema older than v${versions[0]}"
sql -c "create schema cms; create table cms.meta (key text primary key, value text not null);
  insert into cms.meta values ('schema_version', '$(( versions[0] - 1 ))');" > /dev/null
if out=$(sql -f "/work/versions/cms.v$latest.sql" 2>&1); then
  echo "not ok - v$latest refuses an older schema"; failed=1
else
  if echo "$out" | grep -q "removal SQL"; then
    echo "ok - v$latest refuses an older schema and names the removal SQL"
  else
    echo "not ok - v$latest refuses an older schema with a message: $out"; failed=1
  fi
fi
sql -f /work/cms.down.sql > /dev/null

echo "== fresh: v$latest"
sql -f "/work/versions/cms.v$latest.sql" > /dev/null
echo "== fresh: v$latest again"
sql -f "/work/versions/cms.v$latest.sql" > /dev/null

for t in "$root"/supabase/tests/*.sql; do
  echo "== $(basename "$t")"
  out=$(sql -At -f "/work/tests/$(basename "$t")" 2>&1) || { echo "$out"; failed=1; continue; }
  echo "$out" | grep -E '^(not ok|# )' || true
  echo "$out" | grep -cE '^ok ' | sed 's/$/ ok/'
  if echo "$out" | grep -qE '^(not ok|# Looks like)'; then failed=1; fi
done

echo "== one writer per site"
# Syncs that run at once must not lock each other's rows before cms.rebuild serialises them (deadlock),
# so the per-site lock is taken at the first write of a transaction, in cms.process_file.
sql -c "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'cc@example.test');
  insert into public.vault_files (id, vault_id, path, content, frontmatter, mtime, ctime, size, user_id)
  values ('cc::A', 'cc', 'pages/A.md', 'x', '{\"title\": \"A\"}', 0, 0, 0, '00000000-0000-0000-0000-0000000000c3'),
         ('cc::S', 'cc', '.obsidian/plugins/osbase-cms/data.json', '{}', null, 0, 0, 0, '00000000-0000-0000-0000-0000000000c3');
  select cms.register_site('cc');" > /dev/null
entries=$(sql -At -c "select count(*) from cms.entries where site = 'cc' and file_path = 'pages/A.md'")
if [ "$entries" = 1 ]; then echo "ok - the fixture note is a page"; else echo "not ok - the fixture note is a page ($entries)"; failed=1; fi
locks=$(sql -At -c "begin; select cms.process_file(f) from public.vault_files f where id = 'cc::A';
  select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid(); commit;" | grep -E '^[0-9]+$')
if [ "$locks" = 1 ]; then echo "ok - cms.process_file takes the site's lock"; else echo "not ok - cms.process_file takes the site's lock ($locks)"; failed=1; fi
sql -c "delete from public.vault_files where vault_id = 'cc'; delete from cms.sites where vault_id = 'cc';
  delete from auth.users where id = '00000000-0000-0000-0000-0000000000c3';" > /dev/null

echo "== the domain \"*/*\" when something else uses it"
# PostgREST's media type domain may belong to the site's own functions too: the setup creates it only
# where it is missing, never drops it, and the removal leaves it while anything else uses it.
sql -c "create function public.other_xml() returns public.\"*/*\" language sql as \$\$ select null::public.\"*/*\" \$\$;" > /dev/null
if sql -f "/work/versions/cms.v$latest.sql" > /dev/null 2>&1; then echo "ok - v$latest runs again beside another user of the domain"
else echo "not ok - v$latest runs again beside another user of the domain"; failed=1; fi
sql -f /work/cms.down.sql > /dev/null
check "the removal keeps the domain while something else uses it" "$(sql -At -c "select to_regtype('public.\"*/*\"') is not null and to_regprocedure('public.other_xml()') is not null")" t
sql -c "drop function public.other_xml();" > /dev/null
sql -f "/work/versions/cms.v$latest.sql" > /dev/null

echo "== cms.down.sql"
sql -f /work/cms.down.sql > /dev/null
left=$(sql -At -c "
  select 'schema cms' where exists (select 1 from pg_namespace where nspname = 'cms')
  union all select 'view ' || viewname from pg_views where schemaname = 'public' and viewname like 'cms\_%'
  union all select 'function ' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'cms\_%'
  union all select 'trigger ' || tgname from pg_trigger where tgname like 'cms\_%'
  union all select 'policy ' || policyname from pg_policies where schemaname = 'cms' or policyname like 'CMS%'
  union all select 'domain */*' where to_regtype('public.\"*/*\"') is not null")
if [ -n "$left" ]; then echo "left after removal:"; echo "$left"; failed=1; fi
sql -At -c "select 'vault_files kept: ' || (to_regclass('public.vault_files') is not null)"
echo "== cms.down.sql again"
sql -f /work/cms.down.sql > /dev/null

if [ "$failed" != 0 ]; then echo "database tests FAILED"; exit 1; fi
echo "database tests passed"
