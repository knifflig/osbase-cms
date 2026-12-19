-- Supabase CMS: database setup (schema version 1).
--
-- Turns the notes SupaBase Jump syncs into public.vault_files into a content model:
--   public.vault_files --trigger--> cms.entries --> public.cms_entries (read with the anon key)
--
-- Run it in the SQL editor after SupaBase Jump's own database setup. It is one script, safe to run
-- again: everything derived from your notes is dropped and rebuilt, only cms.sites (which vaults
-- are sites) is kept. It never changes SupaBase Jump's tables; it only adds one trigger to
-- public.vault_files. To remove everything again, run the removal SQL (cms.down.sql).
--
-- After this script, register a vault as a site (the plugin's settings give you this line):
--   select cms.register_site('<vault id>', 'content');

do $$ begin
  if to_regclass('public.vault_files') is null then
    raise exception 'public.vault_files does not exist. Run the database setup of SupaBase Jump first.';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Schema. Not exposed through the Data API; the API reads the public.cms_* views below.
-- ---------------------------------------------------------------------------------------------
create schema if not exists cms;
revoke all on schema cms from public;
grant usage on schema cms to anon, authenticated, service_role;

drop trigger if exists cms_vault_files_sync on public.vault_files;
drop view if exists public.cms_entries;
drop view if exists public.cms_issues;
drop table if exists cms.entries;
drop table if exists cms.issues;
drop table if exists cms.meta;

create table cms.meta (
  key   text primary key,
  value text not null
);
insert into cms.meta (key, value) values ('schema_version', '1');

-- Which synced vaults are sites. The only table that is not derived from the notes.
create table if not exists cms.sites (
  vault_id     text primary key,                      -- public.vault_files.vault_id
  user_id      uuid not null,                         -- owner of the vault's rows
  key          text not null unique,                  -- public name of the site
  content_root text not null default 'content',       -- vault folder that holds the content
  created_at   timestamptz not null default now()
);

-- One row per content note. Rebuilt from public.vault_files; never edit it by hand.
create table cms.entries (
  id         bigint generated always as identity primary key,
  site       text not null references cms.sites (vault_id) on delete cascade,
  site_key   text not null,
  owner      uuid not null,
  file_id    text not null unique,                    -- public.vault_files.id
  path       text not null,
  type       text not null check (type in ('post', 'page')),
  slug       text not null,
  title      text not null,
  description text,
  date       timestamptz,
  updated    timestamptz,
  draft      boolean not null default true,
  tags       text[] not null default '{}',
  image      text,
  image_alt  text,
  body       text not null default '',                -- the note without its frontmatter
  data       jsonb not null default '{}',             -- every other property
  word_count integer not null default 0,
  synced_at  timestamptz not null default now(),
  unique (site, type, slug)
);
create index entries_list on cms.entries (site, type, date desc);
create index entries_tags on cms.entries using gin (tags);

-- Why a note is not (or not quite) what its author meant. Shown to the owner in public.cms_issues.
create table cms.issues (
  file_id text not null,
  site    text not null references cms.sites (vault_id) on delete cascade,
  owner   uuid not null,
  path    text not null,
  code    text not null,
  message text not null,
  primary key (file_id, code)
);

-- ---------------------------------------------------------------------------------------------
-- Rules. The same rules exist in the plugin (src/schema/validate.ts); keep them in step.
-- ---------------------------------------------------------------------------------------------

-- lower case, ä/ö/ü/ß transliterated, every other run of non [a-z0-9] becomes one hyphen
create or replace function cms.slugify(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(
    replace(replace(replace(replace(replace(replace(replace(coalesce(t, ''),
      'Ä', 'ae'), 'Ö', 'oe'), 'Ü', 'ue'), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss')
  ), '[^a-z0-9]+', '-', 'g'), '-');
$$;

-- file name without folders and without .md
create or replace function cms.base_name(path text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(path, '^.*/', ''), '\.md$', '', 'i');
$$;

-- SupaBase Jump names conflict copies "<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md"
create or replace function cms.is_conflict_copy(path text) returns boolean
language sql immutable set search_path = '' as $$
  select path ~ '\(conflict .+ \d{4}-\d{2}-\d{2} \d{4}\)\.md$';
$$;

-- SupaBase Jump keeps the quotes of quoted list items ("\"a\""): take one pair off
create or replace function cms.unquote(t text) returns text
language sql immutable set search_path = '' as $$
  select case when btrim(t) ~ '^".*"$' or btrim(t) ~ '^''.*''$'
              then substr(btrim(t), 2, length(btrim(t)) - 2) else btrim(t) end;
$$;

-- YYYY-MM-DD, optionally with a time; anything else is null instead of an error
create or replace function cms.to_date(t text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if t is null or btrim(t) !~ '^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$' then
    return null;
  end if;
  return btrim(t)::timestamptz;
exception when others then
  return null;
end $$;

-- the note without its frontmatter block (only a block on the very first line counts)
create or replace function cms.body(content text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  rest text;
  ends integer;
begin
  if content is null then return ''; end if;
  if content !~ '^---[ \t]*\r?\n' then return content; end if;
  rest := substr(content, strpos(content, E'\n') + 1);
  ends := regexp_instr(rest, '(^|\n)---[ \t]*(\r?\n|$)', 1, 1, 1);
  if ends = 0 then return content; end if;
  return substr(rest, ends);
end $$;

-- the `type` property if it is valid, else the first folder below the content root, else page;
-- null for an unknown `type` property
create or replace function cms.resolve_type(type_property text, rel_path text) returns text
language sql immutable set search_path = '' as $$
  select case
    when nullif(btrim(type_property), '') is not null then
      case when lower(btrim(type_property)) in ('post', 'page') then lower(btrim(type_property)) end
    when rel_path like 'posts/%' then 'post'
    else 'page'
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Processing. One synced file in, at most one entry out. It must never fail: an error here would
-- reject the write of the note itself, so every problem becomes a row in cms.issues.
-- ---------------------------------------------------------------------------------------------
create or replace function cms.add_issue(f public.vault_files, s cms.sites, code text, message text) returns void
language sql security definer set search_path = '' as $$
  insert into cms.issues (file_id, site, owner, path, code, message)
  values (f.id, s.vault_id, s.user_id, f.path, code, message)
  on conflict (file_id, code) do update set message = excluded.message, path = excluded.path;
$$;

create or replace function cms.process_file(f public.vault_files) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s        cms.sites;
  root     text;
  rel      text;
  fm       jsonb;
  old_key  text;   -- "type/slug" this file held before
  new_key  text;
  v_type   text;
  v_slug   text;
  v_title  text;
  v_date   timestamptz;
  v_updated timestamptz;
  v_draft  boolean;
  v_body   text;
  blocked  public.vault_files;
begin
  select * into s from cms.sites where vault_id = f.vault_id;
  if not found then return; end if;

  delete from cms.issues where file_id = f.id;
  select type || '/' || slug into old_key from cms.entries where file_id = f.id;

  root := btrim(s.content_root, '/');
  rel := case when root = '' then f.path
              when starts_with(f.path, root || '/') then substr(f.path, length(root) + 2) end;

  if rel is not null
     and not coalesce(f.deleted, false)
     and not coalesce(f.is_binary, false)
     and coalesce(f.platform, 'all') = 'all'
     and f.user_id = s.user_id
     and f.path ilike '%.md'
     and not cms.is_conflict_copy(f.path)
  then
    fm := case when jsonb_typeof(f.frontmatter) = 'object' then f.frontmatter else '{}'::jsonb end;

    v_type := cms.resolve_type(fm ->> 'type', rel);
    if v_type is null then
      perform cms.add_issue(f, s, 'unknown-type', 'type must be post or page.');
    end if;

    v_title := nullif(btrim(fm ->> 'title'), '');
    if v_title is null then
      perform cms.add_issue(f, s, 'missing-title', 'title is missing; the file name is used.');
      v_title := cms.base_name(f.path);
    end if;

    v_slug := nullif(btrim(fm ->> 'slug'), '');
    if v_slug is not null and cms.slugify(v_slug) <> v_slug then
      perform cms.add_issue(f, s, 'bad-slug', 'slug may only contain a-z, 0-9 and single hyphens; it was normalised.');
    end if;
    v_slug := cms.slugify(coalesce(v_slug, cms.base_name(f.path)));
    if v_slug = '' then
      perform cms.add_issue(f, s, 'bad-slug', 'No slug can be made from the file name; set the slug property.');
      v_type := null;
    end if;

    v_date := cms.to_date(fm ->> 'date');
    if nullif(btrim(fm ->> 'date'), '') is not null and v_date is null then
      perform cms.add_issue(f, s, 'bad-date', 'date is not a date (YYYY-MM-DD).');
    end if;
    v_updated := cms.to_date(fm ->> 'updated');
    if nullif(btrim(fm ->> 'updated'), '') is not null and v_updated is null then
      perform cms.add_issue(f, s, 'bad-date', 'updated is not a date (YYYY-MM-DD).');
    end if;

    -- a note is a draft unless it says `draft: false`
    v_draft := coalesce(lower(fm ->> 'draft'), 'true') not in ('false', 'no');

    if v_type is not null and exists (
      select 1 from cms.entries e
      where e.site = s.vault_id and e.type = v_type and e.slug = v_slug and e.file_id <> f.id
    ) then
      perform cms.add_issue(f, s, 'slug-taken',
        format('Another %s already has the slug "%s". Set a different slug.', v_type, v_slug));
      v_type := null;
    end if;
  end if;

  if v_type is null then
    delete from cms.entries where file_id = f.id;
  else
    v_body := cms.body(f.content);
    new_key := v_type || '/' || v_slug;
    insert into cms.entries as e
      (site, site_key, owner, file_id, path, type, slug, title, description, date, updated, draft,
       tags, image, image_alt, body, data, word_count, synced_at)
    values
      (s.vault_id, s.key, s.user_id, f.id, f.path, v_type, v_slug, v_title,
       nullif(btrim(fm ->> 'description'), ''), v_date, v_updated, v_draft,
       coalesce((select array_agg(u) from (select nullif(cms.unquote(t), '') as u from unnest(f.tags) t) x where u is not null), '{}'),
       nullif(cms.unquote(fm ->> 'image'), ''), nullif(btrim(fm ->> 'imageAlt'), ''),
       v_body,
       fm - array['type', 'title', 'slug', 'description', 'date', 'updated', 'tags', 'tag', 'draft', 'image', 'imageAlt'],
       coalesce(array_length(regexp_split_to_array(nullif(btrim(v_body), ''), '\s+'), 1), 0),
       now())
    on conflict (file_id) do update set
      site_key = excluded.site_key, owner = excluded.owner, path = excluded.path, type = excluded.type,
      slug = excluded.slug, title = excluded.title, description = excluded.description,
      date = excluded.date, updated = excluded.updated, draft = excluded.draft, tags = excluded.tags,
      image = excluded.image, image_alt = excluded.image_alt, body = excluded.body, data = excluded.data,
      word_count = excluded.word_count, synced_at = excluded.synced_at;
  end if;

  -- this file gave up a slug (deleted, renamed, retyped): notes that were waiting for it get their turn.
  -- A rename in SupaBase Jump is a new row first and the tombstone of the old row second.
  if old_key is not null and old_key is distinct from new_key then
    for blocked in
      select v.* from cms.issues i join public.vault_files v on v.id = i.file_id
      where i.site = s.vault_id and i.code = 'slug-taken' and i.file_id <> f.id
      order by v.path
    loop
      perform cms.process_file(blocked);
    end loop;
  end if;
exception when others then
  begin
    insert into cms.issues (file_id, site, owner, path, code, message)
    values (f.id, s.vault_id, s.user_id, f.path, 'error', sqlerrm)
    on conflict (file_id, code) do update set message = excluded.message;
  exception when others then
    null;
  end;
end $$;

-- rebuild a site's entries from its synced files
create or replace function cms.reprocess(p_vault_id text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  f public.vault_files;
  n integer;
begin
  delete from cms.entries where site = p_vault_id;
  delete from cms.issues where site = p_vault_id;
  for f in select * from public.vault_files where vault_id = p_vault_id order by path loop
    perform cms.process_file(f);
  end loop;
  select count(*) into n from cms.entries where site = p_vault_id;
  return n;
end $$;

-- make a synced vault a site (or change its content folder or key); returns the number of entries
create or replace function cms.register_site(p_vault_id text, p_content_root text default 'content', p_key text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  select user_id into v_user from public.vault_files
  where vault_id = p_vault_id and user_id is not null
  group by user_id order by count(*) desc limit 1;
  if v_user is null then
    raise exception 'No synced files with vault id "%". Sync the vault with SupaBase Jump first.', p_vault_id;
  end if;
  insert into cms.sites (vault_id, user_id, key, content_root)
  values (p_vault_id, v_user, coalesce(nullif(cms.slugify(p_key), ''), cms.slugify(p_vault_id)), btrim(coalesce(p_content_root, ''), '/'))
  on conflict (vault_id) do update set
    user_id = excluded.user_id, content_root = excluded.content_root,
    key = case when p_key is null then cms.sites.key else excluded.key end;
  return cms.reprocess(p_vault_id);
end $$;

create or replace function cms.on_vault_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    old.deleted := true;
    perform cms.process_file(old);
  else
    perform cms.process_file(new);
  end if;
  return null;
end $$;

create trigger cms_vault_files_sync
  after insert or update or delete on public.vault_files
  for each row execute function cms.on_vault_file();

-- ---------------------------------------------------------------------------------------------
-- Access. Functions are for the database owner only. Everyone may read published entries; the
-- owner of a site (signed in) also reads its drafts and its issues.
-- ---------------------------------------------------------------------------------------------
revoke all on all functions in schema cms from public, anon, authenticated;
revoke all on all tables in schema cms from public, anon, authenticated;

alter table cms.meta enable row level security;
alter table cms.sites enable row level security;
alter table cms.entries enable row level security;
alter table cms.issues enable row level security;

grant select on cms.entries to anon, authenticated;
grant select on cms.issues to authenticated;

create policy "Published entries are public" on cms.entries for select to anon, authenticated
  using (not draft and date is not null and date <= now());
create policy "Owners read their entries" on cms.entries for select to authenticated
  using (owner = (select auth.uid()));
create policy "Owners read their issues" on cms.issues for select to authenticated
  using (owner = (select auth.uid()));

create view public.cms_entries with (security_invoker = on) as
  select site_key as site, type, slug, title, description, date, updated, draft, tags,
         image, image_alt, body, data, word_count
  from cms.entries;

create view public.cms_issues with (security_invoker = on) as
  select site, path, code, message from cms.issues;

revoke all on public.cms_entries, public.cms_issues from public, anon, authenticated;
grant select on public.cms_entries to anon, authenticated;
grant select on public.cms_issues to authenticated;

-- rebuild every registered site (a second run of this script, or an update)
select vault_id, cms.reprocess(vault_id) as entries from cms.sites;

notify pgrst, 'reload schema';
