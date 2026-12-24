-- osBase CMS: database setup (schema version 5).
--
-- Turns the files SupaBase Jump syncs into public.vault_files into a content model:
--   public.vault_files --triggers--> cms.* --> public.cms_* views (read with the anon key)
--   vault-attachments bucket ------> media used by published content can be downloaded with the anon key
--
-- What is content comes from the plugin's settings (pages, content bases, collections, menus, the
-- site), which SupaBase Jump syncs as the file <config folder>/plugins/osbase-cms/data.json when its
-- option "Sync settings, themes and plugins" is on. Without that file no note is processed.
--
-- Run it in the SQL editor after SupaBase Jump's own database setup. It is one script, safe to run
-- again, that sets up a new database and updates one of schema version 4 or later in place (one full
-- file per schema version in supabase/versions; released files never change): everything derived
-- from your notes is dropped and rebuilt; only cms.sites (which vaults are sites, and their
-- settings), cms.route_history (old addresses, for redirects), cms.logs (the plugin's log records),
-- cms.notes and cms.revisions (each note's history) and cms.shares (drafts shared with others) are
-- kept, and changed only by statements that may run again. It
-- never changes SupaBase Jump's tables; it adds two triggers to public.vault_files, one read policy
-- to storage.objects, one read policy to realtime.messages (the editors' change broadcasts) and the
-- domain public."*/*" (the XML answers) where it is missing. To remove everything again, run the removal SQL (cms.down.sql).
--
-- After this script, register a vault as a site (the plugin's settings give you this line):
--   select cms.register_site('<vault id>');

do $$ begin
  if to_regclass('public.vault_files') is null then
    raise exception 'public.vault_files does not exist. Run the database setup of SupaBase Jump first.';
  end if;
end $$;

-- The schema version of this database, if it has one: this file updates 4 and later. An older one
-- (before osBase CMS 1.0.3) is removed first; a newer one belongs to a newer plugin.
do $$ declare v text; begin
  if to_regclass('cms.meta') is not null then
    select value into v from cms.meta where key = 'schema_version';
    v := coalesce(v, '0');
  elsif to_regclass('cms.sites') is not null then
    v := '0';
  end if;
  if v is null then return; end if;
  if v !~ '^\d+$' or v::integer < 4 then
    raise exception 'This database has osBase CMS schema version %, older than 4, which this setup cannot update. Run the removal SQL (osBase CMS: Show database removal SQL), then this setup SQL again.', v;
  end if;
  if v::integer > 5 then
    raise exception 'This database has osBase CMS schema version %, newer than this setup SQL (5). Update the osBase CMS plugin and use its setup SQL.', v;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Schema. Not exposed through the Data API; the API reads the public.cms_* views below.
-- ---------------------------------------------------------------------------------------------
create schema if not exists cms;
revoke all on schema cms from public;
grant usage on schema cms to anon, authenticated, service_role;

-- everything derived is dropped and made again
drop trigger if exists cms_vault_files_sync on public.vault_files;
drop trigger if exists cms_vault_files_rebuild on public.vault_files;
do $$ begin
  if to_regclass('storage.objects') is not null then
    drop policy if exists "CMS: media of published content" on storage.objects;
  end if;
end $$;
drop view if exists public.cms_entries, public.cms_issues, public.cms_links, public.cms_media,
  public.cms_menus, public.cms_site, public.cms_redirects, public.cms_tags, public.cms_collections, public.cms_logs;
drop view if exists public.cms_paths, public.cms_relations, public.cms_revisions;
drop function if exists public.cms_resolve(text, text);
drop function if exists public.cms_share(text, text, text, timestamptz);
drop function if exists public.cms_share_link(text, text, timestamptz);
drop function if exists public.cms_unshare(uuid);
drop function if exists public.cms_shares(text);
drop function if exists public.cms_shared(text, text);
drop function if exists public.cms_api_version();
drop function if exists public.cms_shell(text);
drop function if exists public.cms_note_paths(text);
drop function if exists public.cms_site_key(text);
drop function if exists public.cms_sitemap(text, text);
drop function if exists public.cms_feed(text, text, text);
do $$ begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists "CMS: change broadcasts" on realtime.messages;
    drop policy if exists "CMS: editors receive every change" on realtime.messages;  -- its name in earlier builds of v5
  end if;
end $$;
drop table if exists cms.listings, cms.menu_items, cms.menus, cms.config_links, cms.site_info, cms.refs, cms.issues, cms.entries,
  cms.files, cms.media_types, cms.meta cascade;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'cms' loop
    execute 'drop function ' || r.sig || ' cascade';
  end loop;
end $$;

create table cms.meta (
  key   text primary key,
  value text not null
);
insert into cms.meta (key, value) values ('schema_version', '5');

-- Which synced vaults are sites, with their settings. Kept across runs.
create table if not exists cms.sites (
  vault_id     text primary key,                      -- public.vault_files.vault_id
  user_id      uuid not null,                         -- owner of the vault's rows
  key          text not null unique,                  -- public name of the site
  config       jsonb,                                 -- the plugin's data.json as synced; null: none or not valid
  created_at   timestamptz not null default now()
);

-- Every address a published entry had, so that old links keep working. Kept across runs.
create table if not exists cms.route_history (
  site      text not null references cms.sites (vault_id) on delete cascade,
  route     text not null,
  file_path text not null,                            -- the note that has (or had) this address
  last_seen timestamptz not null default now(),
  primary key (site, route)
);

-- The plugin's log records, read from its log files (cms.ingest_log). Kept across runs and when a log
-- file is deleted; rows older than the setting logging.tableDays are deleted.
create table if not exists cms.logs (
  id        bigint generated always as identity primary key,
  site      text not null references cms.sites (vault_id) on delete cascade,
  device    text not null,                            -- the device that wrote it
  session   text not null,                            -- one per start of the plugin
  seq       bigint not null,                          -- counts the records of a session from 1
  ts        timestamptz not null,
  level     text not null check (level in ('trace', 'debug', 'info', 'warning', 'error', 'fatal')),
  category  text not null,                            -- e.g. osbase-cms.notes
  message   text not null,
  props     jsonb not null default '{}',
  file_path text not null,                            -- the log file it came from
  unique (site, device, session, seq)
);
create index if not exists logs_site_ts on cms.logs (site, ts desc);

-- Every note of the CMS, under an id that stays when the note is renamed or moved (cms.move_note):
-- what its history and its shares belong to. created: when the note was written, the earlier of the
-- file's created and modified time when the CMS first saw it (a copy or a new device resets a file's
-- created time, but not its modified time). Kept across runs.
create table if not exists cms.notes (
  note_id   uuid primary key default gen_random_uuid(),
  site      text not null references cms.sites (vault_id) on delete cascade,
  file_path text not null,
  created   timestamptz not null default now(),
  unique (site, file_path)
);

-- The history of each note: one row each time what the website shows of it changed (its text or a
-- processed property) with that state; the newest 100 per note are kept. The first row's time is the
-- file's modified time, the others the time of the sync. A note's updated time is its newest row.
-- Kept across runs.
create table if not exists cms.revisions (
  id          bigint generated always as identity primary key,
  note_id     uuid not null references cms.notes (note_id) on delete cascade,
  site        text not null references cms.sites (vault_id) on delete cascade,
  at          timestamptz not null default now(),
  file_path   text not null,                        -- where the note was then
  source_hash text not null,                        -- md5 of the synced file
  hash        text not null,                        -- md5 of what the website shows (body and props)
  body        text not null,
  props       jsonb not null                        -- the processed properties: title, date, draft, data, ...
);
create index if not exists revisions_note_at on cms.revisions (note_id, at desc, id desc);

-- Drafts the site's owner shares without publishing them: one note (note_id) or every note of the site
-- (null), with one signed-in user by e-mail address (lower case; the share waits for an account that
-- does not exist yet) or with whoever has a link (token_hash: sha256 of the token, which only its
-- creator sees). expires_at: null for no end. Kept across runs; the owner manages them with
-- public.cms_share, cms_share_link, cms_unshare and cms_shares.
create table if not exists cms.shares (
  id          uuid primary key default gen_random_uuid(),
  site        text not null references cms.sites (vault_id) on delete cascade,
  note_id     uuid references cms.notes (note_id) on delete cascade,
  email       text,
  token_hash  text unique,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz,
  check ((email is null) <> (token_hash is null))
);
create index if not exists shares_site on cms.shares (site);

-- Attachments by extension. SupaBase Jump stores every upload as text/plain, so the type comes
-- from here. The same table is MEDIA_TYPES in src/core/schema/properties.ts.
create table cms.media_types (
  ext  text primary key,
  mime text not null,
  kind text not null check (kind in ('image', 'video', 'audio', 'document', 'other'))
);
insert into cms.media_types (ext, mime, kind) values
  ('png', 'image/png', 'image'), ('jpg', 'image/jpeg', 'image'), ('jpeg', 'image/jpeg', 'image'),
  ('gif', 'image/gif', 'image'), ('webp', 'image/webp', 'image'), ('avif', 'image/avif', 'image'),
  ('svg', 'image/svg+xml', 'image'), ('bmp', 'image/bmp', 'image'), ('ico', 'image/x-icon', 'image'),
  ('tif', 'image/tiff', 'image'), ('tiff', 'image/tiff', 'image'), ('heic', 'image/heic', 'image'),
  ('heif', 'image/heif', 'image'),
  ('mp4', 'video/mp4', 'video'), ('webm', 'video/webm', 'video'), ('mov', 'video/quicktime', 'video'),
  ('mkv', 'video/x-matroska', 'video'), ('ogv', 'video/ogg', 'video'),
  ('mp3', 'audio/mpeg', 'audio'), ('wav', 'audio/wav', 'audio'), ('m4a', 'audio/mp4', 'audio'),
  ('ogg', 'audio/ogg', 'audio'), ('opus', 'audio/opus', 'audio'), ('flac', 'audio/flac', 'audio'),
  ('aac', 'audio/aac', 'audio'),
  ('pdf', 'application/pdf', 'document'), ('epub', 'application/epub+zip', 'document'),
  ('zip', 'application/zip', 'other');

-- Every live file of a site's vault (notes and attachments): what links are resolved against.
-- Files in folders that start with a dot (.obsidian, .trash) are not part of it.
create table cms.files (
  file_id      text primary key,                      -- public.vault_files.id
  site         text not null references cms.sites (vault_id) on delete cascade,
  site_key     text not null,
  owner        uuid not null,
  path         text not null,
  name         text not null,                         -- file name with extension
  link_name    text not null,                         -- lower case; notes without .md: what a link names
  ext          text not null,                         -- lower case, '' if none
  is_note      boolean not null,
  storage_path text,                                  -- object in the vault-attachments bucket
  bytes        bigint,
  mime         text,
  kind         text,
  created      timestamptz
);
create index files_link_name on cms.files (site, link_name);
create index files_storage_path on cms.files (storage_path);

-- One row per note of the CMS: pages, notes of a content base, entries of a collection (media
-- notes are the entries of a collection of kind media). Which one comes from the settings (cms.locate).
create table cms.entries (
  id            bigint generated always as identity primary key,
  site          text not null references cms.sites (vault_id) on delete cascade,
  site_key      text not null,
  owner         uuid not null,
  file_id       text not null unique,                 -- public.vault_files.id
  file_path     text not null,
  area          text not null check (area in ('page', 'content', 'collection')),
  base          text not null,                        -- the content base or collection; pages for pages
  media         boolean not null default false,       -- an entry of a collection of kind media
  route_base    text,                                 -- first part of the address ('' for pages); null: no own page
  nested        boolean not null default false,       -- may sit below another entry of its base (up, folders)
  post_folder   text,                                 -- content: the folder of the multipage post it is in (vault path)
  lang          text,                                 -- as written; locale below is the effective one
  slug          text not null,
  title         text not null,
  meta_title    text,
  description   text,
  excerpt       text,
  date          timestamptz,
  updated       timestamptz,
  expires       timestamptz,
  draft         boolean not null default true,
  access        text not null default 'public' check (access in ('public', 'members')),
  featured      boolean not null default false,
  noindex       boolean not null default false,
  canonical     text,
  sort_order    numeric,
  tags          text[] not null default '{}',
  aliases       text[] not null default '{}',
  cover_alt     text,
  banner_alt    text,
  icon          text,                                 -- an emoji or icon name; an image icon is a ref
  body          text not null default '',             -- the note without its frontmatter
  data          jsonb not null default '{}',          -- the collection's typed properties (media: file, alt, ...)
  word_count    integer not null default 0,
  reading_time  integer not null default 0,           -- minutes, 200 words a minute
  content_hash  text,
  note_id       uuid,                                 -- cms.notes: the note's id across renames
  created       timestamptz,
  synced_at     timestamptz not null default now(),
  -- set by cms.rebuild from the whole site
  locale        text,
  route         text,                                 -- the entry's address, e.g. /posts/hello
  route_ok      boolean not null default false,       -- false: no address, or another entry has it
  depth         integer,
  position      integer,                              -- among siblings
  parent_id     bigint,
  post_id       bigint,                               -- content in a post folder: its start page (null: none)
  prev_id       bigint,
  next_id       bigint,
  translation_group bigint
);
create index entries_list on cms.entries (site, area, base, date desc);
create index entries_route on cms.entries (site, route);
create index entries_tags on cms.entries using gin (tags);
create index entries_data on cms.entries using gin (data jsonb_path_ops);
create index entries_parent on cms.entries (parent_id);

-- Every link out of a note: in the text, in built-in link properties (cover, up, ...) and in the
-- link properties the settings give pages and content bases (kind relation).
create table cms.refs (
  id          bigint generated always as identity primary key,
  site        text not null,
  owner       uuid not null,
  file_id     text not null references cms.entries (file_id) on delete cascade,
  kind        text not null,                          -- link, embed, relation, or the property it is in
  property    text,                                   -- relation: the property
  collection  text,                                   -- relation: the collection its entries must be in
  position    integer not null,                       -- order within the note and kind (relation: property), from 1
  target      text,                                   -- as written; null for a URL
  heading     text,                                   -- #heading or ^block
  label       text,                                   -- alias, link text or alt text
  size        text,                                   -- |300 or |300x200
  url         text,                                   -- external URL
  t_path      text,                                   -- target as a vault path, lower case
  t_rel       text,                                   -- target relative to the note's folder, lower case
  t_name      text,                                   -- what files.link_name must be
  -- set by cms.rebuild
  target_file text,                                   -- cms.files.file_id
  status      text                                    -- ok, ambiguous, broken, external
);
create index refs_file on cms.refs (file_id);
create index refs_site on cms.refs (site);
create index refs_target on cms.refs (target_file);

-- The site as the settings describe it, one row per language. Made by cms.rebuild.
create table cms.site_info (
  site        text not null references cms.sites (vault_id) on delete cascade,
  site_key    text not null,
  owner       uuid not null,
  lang        text not null,
  name        text,                                   -- the language's own name (Deutsch)
  position    int not null,                           -- its place in site.languages, from 1
  main        boolean not null,                       -- the main language: the first
  prefix      text not null default '',               -- how its addresses start: '/de', or '' (cms.lang_prefix)
  title       text,
  description text,
  url         text,
  links       jsonb not null default '[]',
  favicon     text,                                   -- an emoji or icon name; an image favicon is a config link
  cover_alt   text,
  logo_name   text,                                   -- site.logo (the same in every language); its file is a config link
  logo_alt    text,
  logo_wordmark boolean not null default false,
  theme_css   text not null default '',               -- the theme's CSS (cms.theme_css), the same in every language
  show_titles boolean not null default false,         -- pages.showTitles: pages show their title above the text
  hide_reference boolean not null default false,      -- the footer menu's hideReference: no "Built with osBase CMS"
  live        boolean not null default true,          -- the setting live: change broadcasts on (cms.broadcast)
  primary key (site, lang)
);

-- The menus of the settings (the items are in cms.config_links). Made by cms.rebuild; the view
-- public.cms_menus makes each of them per language from these items.
create table cms.menus (
  site        text not null references cms.sites (vault_id) on delete cascade,
  site_key    text not null,
  owner       uuid not null,
  menu_no     integer not null,                       -- which menu of the settings, from 1
  key         text not null,                          -- websites ask for a menu by key
  orientation text not null default 'middle',         -- where its items line up: left, middle or right
  primary key (site, menu_no)
);

-- The listings of the settings: every content base and every public collection, with the route
-- its listing page has (/<prefix>/<route>, per language in public.cms_paths). Made by cms.rebuild.
create table cms.listings (
  site        text not null references cms.sites (vault_id) on delete cascade,
  site_key    text not null,
  owner       uuid not null,
  area        text not null check (area in ('content', 'collection')),
  base        text not null,                          -- the content base or collection
  route       text not null,
  names       jsonb not null default '{}',            -- {lang: {title, description}} from the settings
  primary key (site, area, base)
);

-- The links in the settings: the items and sub-items of the menus, the site's favicon, logo, dark
-- logo and cover, the files of the custom fonts (while they are on), each language's home page.
-- Resolved like links in notes, from the vault root. Made by cms.rebuild.
create table cms.config_links (
  id          bigint generated always as identity primary key,
  site        text not null references cms.sites (vault_id) on delete cascade,
  site_key    text not null,
  owner       uuid not null,
  kind        text not null check (kind in ('menu', 'favicon', 'logo', 'logo_dark', 'cover', 'font', 'home')),
  menu_no     integer,                                -- menu: which menu of the settings, from 1
  menu        text,                                   -- menu: its key
  lang        text,                                   -- menu: the item's language, '' = every language; home: its language
  position    integer not null,                       -- menu: the item, from 1
  sub         integer,                                -- menu: the sub-item of that item, from 1; null for the item
  listing     text,                                   -- menu: a content base or public collection: its route
  item        text check (item in ('sign-in')),       -- menu: a reserved item (the Sign in item, when shown); else null
  label       text,                                   -- font: the font's name
  target      text,
  heading     text,
  url         text,
  t_path      text,
  t_name      text,
  target_file text,
  status      text
);
create index config_links_site on cms.config_links (site);
create index config_links_target on cms.config_links (target_file);

-- Why a note is not (or not quite) what its author meant. Shown to the owner in public.cms_issues.
create table cms.issues (
  id      bigint generated always as identity primary key,
  site    text not null references cms.sites (vault_id) on delete cascade,
  owner   uuid not null,
  file_id text not null,
  path    text not null,
  scope   text not null check (scope in ('note', 'site')), -- note: from the note alone; site: across notes
  code    text not null,
  message text not null
);
create index issues_site on cms.issues (site, scope);
create index issues_file on cms.issues (file_id);

-- ---------------------------------------------------------------------------------------------
-- Rules. The same rules exist in the plugin (src/core/rules and src/core/schema/validate.ts); keep them in step.
-- ---------------------------------------------------------------------------------------------

-- lower case, ä/ö/ü/ß transliterated, every other run of non [a-z0-9] becomes one hyphen
create function cms.slugify(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(
    replace(replace(replace(replace(replace(replace(replace(coalesce(t, ''),
      'Ä', 'ae'), 'Ö', 'oe'), 'Ü', 'ue'), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss')
  ), '[^a-z0-9]+', '-', 'g'), '-');
$$;

-- file name without folders and without .md
create function cms.base_name(path text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(path, '^.*/', ''), '\.md$', '', 'i');
$$;

-- folder of a path ('' at the vault root)
create function cms.folder(path text) returns text
language sql immutable set search_path = '' as $$
  select case when strpos(path, '/') > 0 then regexp_replace(path, '/[^/]*$', '') else '' end;
$$;

-- SupaBase Jump names conflict copies "<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md"
create function cms.is_conflict_copy(path text) returns boolean
language sql immutable set search_path = '' as $$
  select path ~ '\(conflict .+ \d{4}-\d{2}-\d{2} \d{4}\)\.md$';
$$;

-- SupaBase Jump keeps the quotes of quoted list items ("\"a\""): take one pair off
create function cms.unquote(t text) returns text
language sql immutable set search_path = '' as $$
  select case when btrim(t) ~ '^".*"$' or btrim(t) ~ '^''.*''$'
              then substr(btrim(t), 2, length(btrim(t)) - 2) else btrim(t) end;
$$;

-- YYYY-MM-DD, optionally with a time; anything else is null instead of an error
create function cms.to_date(t text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if t is null or btrim(t) !~ '^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$' then
    return null;
  end if;
  -- no zone in the value (the pattern allows none): UTC, whatever the session's TimeZone
  return btrim(t)::timestamp at time zone 'UTC';
exception when others then
  return null;
end $$;

-- a property that should be a date but is not one
create function cms.is_bad_date(t text) returns boolean
language sql stable set search_path = '' as $$
  select nullif(btrim(t), '') is not null and cms.to_date(t) is null;
$$;

-- the values of a property: the items of a list, or the one value (unquoted, empty ones left out)
create function cms.prop_values(fm jsonb, key text) returns table (value text, n integer)
language sql immutable set search_path = '' as $$
  select v, (row_number() over (order by o))::integer from (
    select cms.unquote(x.v) as v, x.o from jsonb_array_elements_text(fm -> key) with ordinality as x(v, o)
    where jsonb_typeof(fm -> key) = 'array'
    union all
    select cms.unquote(fm ->> key), 1 where jsonb_typeof(fm -> key) in ('string', 'number', 'boolean')
  ) y where nullif(v, '') is not null;
$$;

-- %XX escapes of a markdown link target
create function cms.url_decode(t text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  r bytea := '';
  i integer := 1;
begin
  if t is null or strpos(t, '%') = 0 then return t; end if;
  while i <= length(t) loop
    if substr(t, i, 1) = '%' and substr(t, i + 1, 2) ~ '^[0-9A-Fa-f]{2}$' then
      r := r || decode(substr(t, i + 1, 2), 'hex');
      i := i + 3;
    else
      r := r || convert_to(substr(t, i, 1), 'UTF8');
      i := i + 1;
    end if;
  end loop;
  return convert_from(r, 'UTF8');
exception when others then
  return t;
end $$;

-- a path with . and .. resolved and without empty segments
create function cms.normalize_path(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  parts text[] := '{}';
  seg text;
begin
  foreach seg in array string_to_array(coalesce(p, ''), '/') loop
    if seg = '' or seg = '.' then
      continue;
    elsif seg = '..' then
      parts := parts[1 : greatest(coalesce(array_length(parts, 1), 0) - 1, 0)];
    else
      parts := parts || seg;
    end if;
  end loop;
  return array_to_string(parts, '/');
end $$;

-- One link as Obsidian writes it: [[target#heading|label]], ![[embed|alt|300]], [label](path),
-- ![alt](path), [x] (SupaBase Jump's reading of an unquoted [[x]]), a vault path, or a URL.
-- Mirrors parseLink in src/core/rules/links.ts.
create function cms.parse_link(v text,
  out target text, out heading text, out label text, out size text, out embed boolean, out url text)
language plpgsql immutable set search_path = '' as $$
declare
  m text[];
  t text;
  part text;
  rest text;
begin
  v := cms.unquote(v);
  if v is null or v = '' then return; end if;
  embed := false;
  m := regexp_match(v, '^(!?)\[\[([^][|#^]*)(?:[#^]([^][|]*))?(?:\|([^][]*))?\]\]$');
  if m is not null then
    embed := m[1] = '!';
    target := m[2];
    heading := m[3];
    label := m[4];
  else
    m := regexp_match(v, '^(!?)\[([^][]*)\]\((?:<([^<>]+)>|([^()<>[:space:]]+))(?:[[:space:]]+"[^"]*")?\)$');
    if m is not null then
      embed := m[1] = '!';
      label := m[2];
      t := coalesce(m[3], m[4]);
      if t ~* '^[a-z][a-z0-9+.-]*:' then
        url := t;
        target := null;
        label := nullif(btrim(label), '');
        return;
      end if;
      if strpos(t, '#') > 0 then
        heading := cms.url_decode(substr(t, strpos(t, '#') + 1));
        t := left(t, strpos(t, '#') - 1);
      end if;
      target := cms.url_decode(t);
    else
      m := regexp_match(v, '^\[([^][]+)\]$');
      if m is not null then
        target := m[1];
      elsif v ~* '^[a-z][a-z0-9+.-]*:' then
        url := v;
        return;
      else
        target := v;
      end if;
    end if;
  end if;
  target := nullif(btrim(target), '');
  if target is null then
    embed := null;
    return;
  end if;
  heading := nullif(btrim(heading), '');
  if label is not null then
    foreach part in array string_to_array(label, '|') loop
      if size is null and btrim(part) ~ '^\d+(x\d+)?$' then
        size := btrim(part);
      elsif btrim(part) <> '' then
        rest := case when rest is null then btrim(part) else rest || '|' || btrim(part) end;
      end if;
    end loop;
    label := rest;
  end if;
end $$;

-- the note without its frontmatter block (only a block on the very first line counts)
create function cms.body(content text) returns text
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

-- the text without code blocks, inline code and comments: where links and words are counted
create function cms.strip_code(body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  line text;
  fence text;
  result text[] := '{}';
begin
  foreach line in array regexp_split_to_array(coalesce(body, ''), '\r?\n') loop
    if fence is not null then
      if line ~ ('^\s*' || fence) then fence := null; end if;
      continue;
    end if;
    if line ~ '^\s*(```|~~~)' then
      fence := substring(line from '^\s*(```|~~~)');
      continue;
    end if;
    result := result || regexp_replace(regexp_replace(line, '`[^`]*`', '', 'g'), '(%%.*?%%|<!--.*?-->)', '', 'g');
  end loop;
  return array_to_string(result, E'\n');
end $$;

-- the first paragraph as plain text, at most 300 characters
create function cms.excerpt(body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  para text;
begin
  for para in select p from regexp_split_to_table(cms.strip_code(body), '\n[ \t]*\n') as p loop
    para := btrim(para, E' \t\r\n');
    continue when para = '' or para ~ '^(#|!|>|\||-|\*|\+|[0-9]+\.|<|===|\$\$|\[\^)';
    para := regexp_replace(para, '\[\[[^][|]*\|([^][]*)\]\]', '\1', 'g');
    para := regexp_replace(para, '\[\[([^][|#]*)[^][]*\]\]', '\1', 'g');
    para := regexp_replace(para, '!?\[([^][]*)\]\([^()]*\)', '\1', 'g');
    para := regexp_replace(para, '(\*\*|__|\*|~~|==)', '', 'g');
    para := regexp_replace(para, '\s+', ' ', 'g');
    if length(para) > 300 then
      para := regexp_replace(left(para, 300), '\s+\S*$', '') || '…';
    end if;
    return para;
  end loop;
  return null;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Settings. The same defaults and rules are normalizeSettings, locate and valueFits in
-- src/core/settings/defaults.ts; supabase/fixtures/settings.json is the default settings as JSON.
-- ---------------------------------------------------------------------------------------------

-- the plugin's settings file: <config folder>/plugins/osbase-cms/data.json; the config folder is
-- usually .obsidian. Conflict copies ("data (conflict ...).json") do not match.
create function cms.is_settings_path(path text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(path ~ '^\.[^/]+/plugins/osbase-cms/data\.json$', false);
$$;

-- text as JSON; null instead of an error
create function cms.parse_json(t text) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  return t::jsonb;
exception when others then
  return null;
end $$;

-- the settings file of a site as synced: the parsed JSON object, null if there is none or it is not one
create function cms.read_config(p_site text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(x.j) = 'object' then x.j end from (
    select cms.parse_json(f.content) as j
    from public.vault_files f join cms.sites s on s.vault_id = f.vault_id
    where f.vault_id = p_site and cms.is_settings_path(f.path) and not coalesce(f.deleted, false)
      and not coalesce(f.is_binary, false) and f.user_id is not distinct from s.user_id
    order by coalesce(f.platform, 'all') = 'all' desc, f.updated_at desc nulls last, f.path
    limit 1
  ) x;
$$;

-- helpers that read a JSON value like the plugin does: the wrong type gives the fallback
create function cms.j_str(v jsonb, fallback text) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string' then v #>> '{}' else fallback end;
$$;

create function cms.j_bool(v jsonb, fallback boolean) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'boolean' then (v #>> '{}')::boolean else fallback end;
$$;

-- a name: a trimmed string, '' for anything else
create function cms.j_name(v jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string' then btrim(v #>> '{}', E' \t\r\n') else '' end;
$$;

create function cms.j_obj(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'object' then v else '{}'::jsonb end;
$$;

create function cms.j_list(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end;
$$;

-- a menu item's order as Number(order) reads it; missing, '' or not a number: the fallback
create function cms.j_order(v jsonb, fallback numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case jsonb_typeof(v)
    when 'number' then (v #>> '{}')::numeric
    when 'boolean' then case when (v #>> '{}')::boolean then 1 else 0 end
    when 'null' then 0
    when 'string' then case when v #>> '{}' = '' then fallback
                            when btrim(v #>> '{}', E' \t\r\n') = '' then 0
                            when btrim(v #>> '{}', E' \t\r\n') ~ '^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d{1,3})?$'
                            then btrim(v #>> '{}', E' \t\r\n')::numeric
                            else fallback end
    else fallback end;
$$;

-- a list of objects with the first of each key (k) only, in order
create function cms.j_unique(items jsonb, k text) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(y.x order by y.o), '[]') from (
    select t.x, t.o, row_number() over (partition by t.x ->> k order by t.o) as rn
    from jsonb_array_elements(cms.j_list(items)) with ordinality t(x, o)) y
  where y.rn = 1;
$$;

-- The defaults that are missing from items first, in their order, then items in their stored order.
-- A default present in items stays in its place and keeps its stored fields, unless force (then it is
-- the default as it is: its other fields are the forced ones). Mirrors withDefaults in src/core/settings/normalize.ts.
create function cms.j_with_defaults(items jsonb, defaults jsonb, k text, force boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce((select jsonb_agg(d.x order by d.o) from jsonb_array_elements(defaults) with ordinality d(x, o)
                   where not exists (select 1 from jsonb_array_elements(cms.j_list(items)) i(x) where i.x ->> k = d.x ->> k)), '[]')
      || coalesce((select jsonb_agg(case when force and d.x is not null then d.x else i.x end order by i.o)
                   from jsonb_array_elements(cms.j_list(items)) with ordinality i(x, o)
                   left join lateral (select y.x from jsonb_array_elements(defaults) y(x) where y.x ->> k = i.x ->> k limit 1) d on true), '[]');
$$;

-- a folder as the vault stores it: forward slashes, no leading, trailing or double slashes
create function cms.clean_folder(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(replace(coalesce(t, ''), '\', '/'), '/+', '/', 'g'), '^/+|/+$', '', 'g'), E' \t\r\n');
$$;

-- folders joined with /, empty ones left out
create function cms.join_path(a text, b text) returns text
language sql immutable set search_path = '' as $$
  select array_to_string(array_remove(array[a, b], ''), '/');
$$;

-- the path below a folder; the whole path for the vault root (''); null if it is not below it
create function cms.below(path text, folder text) returns text
language sql immutable set search_path = '' as $$
  select case when folder = '' then path
              when starts_with(path, folder || '/') then substr(path, length(folder) + 2) end;
$$;

-- The plugin's DEFAULT_SETTINGS (= supabase/fixtures/settings.json). A fresh install has exactly
-- these defaults, and normalize_config puts them back when they are missing: the menus header and
-- footer (always first, in that order, each with its Sign in item), the content base posts, the link
-- properties authors and category in every base, the collections authors, categories and media, the typed property links in
-- every collection.
create function cms.default_config() returns jsonb
language sql immutable set search_path = '' as $$
  select '{
    "version": 4,
    "site": {"url": "", "languages": [{"code": "en", "name": "English", "title": "", "description": "", "home": "pages/home.md"}],
             "languagePrefix": "all", "links": [],
             "favicon": "", "logo": {"name": "", "alt": "", "path": "", "wordmark": false}, "logoDark": "", "cover": "", "coverAlt": ""},
    "pages": {"folder": "pages", "attachments": "_attachments", "properties": [], "showTitles": false},
    "menus": [{"key": "header", "orientation": "middle",
               "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": false}]},
              {"key": "footer", "orientation": "middle", "hideReference": false,
               "items": [{"label": "", "target": "@sign-in", "lang": "", "items": [], "hidden": true}]}],
    "content": {"folder": "content", "bases": [
      {"name": "posts", "names": {}, "folder": "posts", "route": "posts", "attachments": "_attachments", "properties": [
        {"name": "authors", "collection": "authors", "type": "list"},
        {"name": "category", "collection": "categories", "type": "single"}]}],
      "postAttachments": {"on": false, "folder": "_attachments"}},
    "logging": {"debug": false, "levels": {"file": "debug", "view": "debug", "console": "debug"}, "areas": {},
                "fileDays": 7, "tableDays": 90},
    "features": {"multipage": false, "javascript": false},
    "collections": {"folder": "collections", "items": [
      {"name": "authors", "names": {}, "folder": "authors", "kind": "entries", "public": true, "route": "authors", "nested": false,
       "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]},
      {"name": "categories", "names": {}, "folder": "categories", "kind": "entries", "public": true, "route": "categories", "nested": true,
       "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]},
      {"name": "media", "names": {}, "folder": "media", "kind": "media", "public": false, "route": "media", "nested": false,
       "attachments": "_attachments", "properties": [{"name": "links", "type": "multitext"}]}]},
    "theme": {"preset": "default", "colors": {"background": "", "foreground": "", "muted": "", "accent": "", "link": "", "border": "",
                                              "surface": "", "primary": "", "primaryForeground": ""},
              "radius": "", "density": "comfortable",
              "fonts": {"headings": "default", "text": "default", "code": "default", "ui": "default"},
              "typeScale": {"base": null, "ratio": null}, "measure": null, "customFonts": {"enabled": false, "fonts": []},
              "customCss": "", "customCssSource": "text", "customCssFile": "", "customCssFileText": ""},
    "live": true
  }'::jsonb;
$$;

-- link properties of pages or a content base: {name, collection, type: single | list}; version 3's
-- multiple: true is a list. First of a name wins.
create function cms.link_properties(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select cms.j_unique(coalesce(jsonb_agg(jsonb_build_object('name', y.n, 'collection', cms.j_name(y.p -> 'collection'),
                                               'type', case when y.p ->> 'type' in ('single', 'list') and jsonb_typeof(y.p -> 'type') = 'string'
                                                            then y.p ->> 'type'
                                                            when cms.j_bool(y.p -> 'multiple', false) then 'list' else 'single' end)
                                         order by y.o), '[]'), 'name')
  from (select cms.j_obj(x) as p, cms.j_name(cms.j_obj(x) -> 'name') as n, o
        from jsonb_array_elements(cms.j_list(v)) with ordinality t(x, o)) y
  where y.n <> '';
$$;

-- typed properties of a collection: {name, type}; an unknown type is text; first of a name wins
create function cms.typed_properties(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select cms.j_unique(coalesce(jsonb_agg(jsonb_build_object('name', y.n, 'type',
           case when cms.j_str(y.p -> 'type', 'text') in ('text', 'multitext', 'number', 'checkbox', 'date', 'datetime')
                then cms.j_str(y.p -> 'type', 'text') else 'text' end) order by y.o), '[]'), 'name')
  from (select cms.j_obj(x) as p, cms.j_name(cms.j_obj(x) -> 'name') as n, o
        from jsonb_array_elements(cms.j_list(v)) with ordinality t(x, o)) y
  where y.n <> '';
$$;

-- listing names by language: {code: {title, description}}, codes in lower case, a language with
-- neither title nor description left out. Mirrors listNames in src/core/settings/normalize.ts.
create function cms.list_names(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(y.code, y.n), '{}')
  from (
    select distinct on (lower(btrim(k))) lower(btrim(k)) as code,
           jsonb_build_object('title', cms.j_str(cms.j_obj(x) -> 'title', ''),
                              'description', cms.j_str(cms.j_obj(x) -> 'description', '')) as n
    from jsonb_each(cms.j_obj(v)) with ordinality t(k, x, o)
    order by lower(btrim(k)), o
  ) y
  where y.code <> '' and (y.n ->> 'title' <> '' or y.n ->> 'description' <> '');
$$;

-- The default home page of a language, a vault path in the pages folder: <pages>/home.md for the
-- main language, else <pages>/home.<code>.md. Mirrors defaultHome in src/core/settings/defaults.ts.
create function cms.default_home(p_code text, p_main boolean, p_pages text default 'pages') returns text
language sql immutable set search_path = '' as $$
  select cms.join_path(coalesce(p_pages, ''), case when p_main then 'home.md' else 'home.' || p_code || '.md' end);
$$;

-- whether a note is a folder note: named exactly like the folder it is in. Mirrors isFolderNote.
create function cms.is_folder_note(path text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(strpos(path, '/') > 0
    and cms.base_name(path) = regexp_replace(cms.folder(path), '^.*/', ''), false);
$$;

-- The start of every address in a language: '/<lang>', or '' for the main language when
-- site.languagePrefix is others. c: normalised settings.
create function cms.lang_prefix(c jsonb, p_lang text) returns text
language sql immutable set search_path = '' as $$
  select case when c #>> '{site,languagePrefix}' = 'others'
                   and p_lang is not distinct from coalesce(c #>> '{site,languages,0,code}', 'en') then ''
              else '/' || coalesce(p_lang, c #>> '{site,languages,0,code}', 'en') end;
$$;

-- Settings as synced (an older version, or edited by hand) -> complete version-4 settings, every
-- field present and of the right type, every default present (a missing one in front of its list). Mirrors
-- normalizeSettings in src/core/settings/normalize.ts. Null stays null (no settings).
-- the logging block (normalizeLogging in src/core/settings/normalize.ts): unknown levels fall back,
-- unknown areas are dropped, the days are whole numbers of at least 1 (files) and 0 (rows)
create function cms.normalize_logging(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with x as (select cms.j_obj(v) as r, cms.default_config() -> 'logging' as d)
  select jsonb_build_object(
    'debug', cms.j_bool(r -> 'debug', (d ->> 'debug')::boolean),
    'levels', (select jsonb_object_agg(t, case when cms.j_obj(r -> 'levels') ->> t in ('off', 'trace', 'debug', 'info', 'warning', 'error', 'fatal')
                                                 and jsonb_typeof(cms.j_obj(r -> 'levels') -> t) = 'string'
                                               then cms.j_obj(r -> 'levels') -> t else d #> array['levels', t] end)
               from unnest(array['file', 'view', 'console']) t),
    'areas', (select coalesce(jsonb_object_agg(a, cms.j_obj(r -> 'areas') -> a), '{}')
              from unnest(array['settings', 'notes', 'structure', 'check', 'dashboard', 'setup', 'vault', 'jump', 'log', 'website']) a
              where jsonb_typeof(cms.j_obj(r -> 'areas') -> a) = 'string'
                and cms.j_obj(r -> 'areas') ->> a in ('trace', 'debug', 'info', 'warning', 'error', 'fatal')),
    'fileDays', case when jsonb_typeof(r -> 'fileDays') = 'number' and (r ->> 'fileDays')::numeric % 1 = 0 and (r ->> 'fileDays')::numeric >= 1
                     then to_jsonb((r ->> 'fileDays')::numeric::bigint) else d -> 'fileDays' end,
    'tableDays', case when jsonb_typeof(r -> 'tableDays') = 'number' and (r ->> 'tableDays')::numeric % 1 = 0 and (r ->> 'tableDays')::numeric >= 0
                      then to_jsonb((r ->> 'tableDays')::numeric::bigint) else d -> 'tableDays' end)
  from x;
$$;

-- The website's theme (normalizeTheme in src/core/settings/theme.ts; the names are
-- supabase/fixtures/theme.json): unknown names fall back, a colour or radius that is no safe CSS value
-- is '' (the preset's). A colour: hex (#, then exactly 3, 4, 6 or 8 hex digits), a name or a colour function, nothing that could end its
-- declaration or load a file; a radius: 0 or a number of px, rem or em. The fonts: a known name per
-- kind of text (headings, text, code, ui), or an earlier version's pair name (sans, serif, classic,
-- mono) read as the new shape (cms.theme_fonts). The custom CSS file is a vault path; the plugin
-- copies its text into customCssFileText, apart from the CSS written by hand (customCss).
create function cms.theme_color(v jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string'
               and btrim(v #>> '{}', E' \t\r\n') ~ '^[#a-zA-Z0-9.,%/ ()+-]{1,200}$'
               and btrim(v #>> '{}', E' \t\r\n') !~* '(url|image|src)\s*\('
               -- every # starts a hex code of exactly 3, 4, 6 or 8 digits
               and strpos(regexp_replace(btrim(v #>> '{}', E' \t\r\n'),
                                         '#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z])', '', 'g'), '#') = 0
              then btrim(v #>> '{}', E' \t\r\n') else '' end;
$$;

create function cms.theme_length(v jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string' and btrim(v #>> '{}', E' \t\r\n') ~ '^(0|[0-9]{1,3}(\.[0-9]{1,3})?(px|rem|em))$'
              then btrim(v #>> '{}', E' \t\r\n') else '' end;
$$;

-- p_custom: the normalised custom fonts' list; "custom:<name>" stays while a font of that name is in it
create function cms.theme_fonts(v jsonb, p_custom jsonb default '[]') returns jsonb
language sql immutable set search_path = '' as $$
  with x as (
    select case when jsonb_typeof(v) = 'string'
                then coalesce('{"sans":    {"headings": "system-sans",  "text": "system-sans"},
                                "serif":   {"headings": "system-serif", "text": "system-serif"},
                                "classic": {"headings": "system-serif", "text": "system-sans"},
                                "mono":    {"headings": "mono",         "text": "system-sans"}}'::jsonb -> (v #>> '{}'), '{}')
                else cms.j_obj(v) end as r)
  select jsonb_object_agg(k, case when cms.j_str(r -> k, '') in ('default', 'system-sans', 'system-serif', 'rounded', 'humanist', 'slab', 'mono')
                                  then r ->> k
                                  when left(cms.j_str(r -> k, ''), 7) = 'custom:'
                                       and exists (select 1 from jsonb_array_elements(coalesce(p_custom, '[]')) f
                                                   where f ->> 'name' = substr(r ->> k, 8))
                                  then r ->> k else 'default' end)
  from x, unnest(array['headings', 'text', 'code', 'ui']) k;
$$;

-- The CSS format() of a font file's path or address by its extension (before ? of an address); null if
-- none. Mirrors fontFormat in src/core/settings/theme.ts.
create function cms.font_format(p text) returns text
language sql immutable set search_path = '' as $$
  select '{"woff2": "woff2", "woff": "woff", "ttf": "truetype", "otf": "opentype"}'::jsonb
         ->> substring(lower(split_part(coalesce(p, ''), '?', 1)) from '\.([a-z0-9]+)$');
$$;

-- An address a custom font may load from (fontUrl): https, a host, a path ending in a font file's
-- extension, an optional query; no quotes, parentheses, backslashes, spaces or fragment, at most 500
-- characters, so it stands in url("...") as it is. Anything else is ''.
create function cms.font_url(v jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string'
               and length(btrim(v #>> '{}', E' \t\r\n')) <= 500
               and btrim(v #>> '{}', E' \t\r\n') ~ '^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/[A-Za-z0-9._~!$&*+,;=:@%/-]*(\?[A-Za-z0-9._~!$&*+,;=:@%/?-]*)?$'
               and cms.font_format(btrim(v #>> '{}', E' \t\r\n')) is not null
              then btrim(v #>> '{}', E' \t\r\n') else '' end;
$$;

-- The custom fonts (normalizeCustomFonts): {enabled, fonts: [{name, source, file, url}]}. A name is
-- letters, digits, spaces, _ and -, starting with a letter or digit, at most 60 characters (trimmed);
-- an entry without one is left out, the first of a name wins (names compared without case); a bad
-- source is file, a file that is no .woff2, .woff, .ttf or .otf (fontFormat) '', a bad address ''.
create function cms.custom_fonts(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'enabled', cms.j_bool(cms.j_obj(v) -> 'enabled', false),
    'fonts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', y.n,
               'source', case when cms.j_str(y.f -> 'source', '') in ('file', 'url') then y.f ->> 'source' else 'file' end,
               'file', case when cms.font_format(btrim(cms.j_str(y.f -> 'file', ''), E' \t\r\n')) is not null
                            then btrim(cms.j_str(y.f -> 'file', ''), E' \t\r\n') else '' end,
               'url', cms.font_url(y.f -> 'url')) order by y.o)
      from (select distinct on (lower(x.n)) x.* from (
              select cms.j_obj(e) as f, btrim(cms.j_str(cms.j_obj(e) -> 'name', ''), E' \t\r\n') as n, o
              from jsonb_array_elements(cms.j_list(cms.j_obj(v) -> 'fonts')) with ordinality t(e, o)) x
            where x.n ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,59}$'
            order by lower(x.n), x.o) y), '[]'));
$$;

-- a whole number from lo to hi as JSON, else null
create function cms.j_whole(v jsonb, lo numeric, hi numeric) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number'
              then case when (v #>> '{}')::numeric % 1 = 0 and (v #>> '{}')::numeric between lo and hi
                        then to_jsonb((v #>> '{}')::numeric::bigint) else 'null'::jsonb end
              else 'null'::jsonb end;
$$;

-- the type scale (normalizeTypeScale): base a whole number of px from 14 to 22, ratio one of 1.125,
-- 1.2, 1.25, 1.333 (written as in that list); else null
create function cms.type_scale(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'base', cms.j_whole(cms.j_obj(v) -> 'base', 14, 22),
    'ratio', coalesce((select to_jsonb(r) from unnest(array[1.125, 1.2, 1.25, 1.333]::numeric[]) r
                       where r = case when jsonb_typeof(cms.j_obj(v) -> 'ratio') = 'number' then (cms.j_obj(v) ->> 'ratio')::numeric end), 'null'::jsonb));
$$;

create function cms.normalize_theme(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with x as (select cms.j_obj(v) as r, cms.custom_fonts(cms.j_obj(v) -> 'customFonts') as cf)
  select jsonb_build_object(
    'preset', case when cms.j_str(r -> 'preset', '') in ('default', 'mono', 'forest', 'ocean', 'plum') then r ->> 'preset' else 'default' end,
    'colors', (select jsonb_object_agg(c, cms.theme_color(cms.j_obj(r -> 'colors') -> c))
               from unnest(array['background', 'foreground', 'muted', 'accent', 'link', 'border', 'surface', 'primary', 'primaryForeground']) c),
    'radius', cms.theme_length(r -> 'radius'),
    'density', case when cms.j_str(r -> 'density', '') in ('compact', 'comfortable', 'spacious') then r ->> 'density' else 'comfortable' end,
    'fonts', cms.theme_fonts(r -> 'fonts', cf -> 'fonts'),
    'typeScale', cms.type_scale(r -> 'typeScale'),
    'measure', cms.j_whole(r -> 'measure', 50, 90),
    'customFonts', cf,
    'customCss', cms.j_str(r -> 'customCss', ''),
    'customCssSource', case when cms.j_str(r -> 'customCssSource', '') in ('text', 'file') then r ->> 'customCssSource' else 'text' end,
    'customCssFile', btrim(cms.j_str(r -> 'customCssFile', ''), E' \t\r\n'),
    'customCssFileText', cms.j_str(r -> 'customCssFileText', ''))
  from x;
$$;

-- The CSS custom properties of the theme's choices, by name (without --): the website's tokens
-- (pkg/website/src/styles.css). The palette tokens (ground, ink, ...) feed the component tokens
-- (--background, --card, --link, ...), so a preset sets only those. default, comfortable: nothing.
-- font: the CSS font-family stack of a font name, a JSON string (THEME_FONT_STACKS in
-- src/core/settings/theme.ts, fontStacks in supabase/fixtures/theme.json): fonts of the reader's own
-- system only, so nothing is loaded from elsewhere; default has none.
create function cms.theme_tokens(p_kind text, p_name text) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(('{
    "preset": {
      "mono":   {"ground": "light-dark(#ffffff, #0a0a0a)", "ink": "light-dark(#0a0a0a, #fafafa)", "ink-muted": "light-dark(#525252, #a3a3a3)",
                 "signal": "light-dark(#0a0a0a, #fafafa)", "rule": "light-dark(#e5e5e5, #262626)", "raised": "light-dark(#f5f5f5, #171717)"},
      "forest": {"ground": "light-dark(#f7f8f3, #141c17)", "ink": "light-dark(#1b2a21, #eef2ea)", "ink-muted": "light-dark(#4f5e54, #a9b8ad)",
                 "signal": "light-dark(#2f6b3a, #8fd19e)", "rule": "light-dark(#dfe5d8, #33443a)", "raised": "light-dark(#eef1e8, #1d2820)"},
      "ocean":  {"ground": "light-dark(#f6f9fb, #0f1a24)", "ink": "light-dark(#102030, #e8f0f6)", "ink-muted": "light-dark(#4b5d6e, #a6b6c4)",
                 "signal": "light-dark(#0b5f8a, #7cc4ec)", "rule": "light-dark(#d6e2ea, #2b3d4d)", "raised": "light-dark(#ecf2f6, #172533)"},
      "plum":   {"ground": "light-dark(#fbf8fb, #1c1420)", "ink": "light-dark(#2a1830, #f4ecf6)", "ink-muted": "light-dark(#64516b, #bfaec5)",
                 "signal": "light-dark(#7a2e8c, #d9a1e8)", "rule": "light-dark(#eadcef, #45334c)", "raised": "light-dark(#f4edf6, #261c2b)"}},
    "density": {
      "compact":  {"gutter": "clamp(0.75rem, 0.4rem + 1.6vw, 2rem)", "grid-gap": "clamp(0.75rem, 0.6rem + 0.6vw, 1rem)",
                   "space-section": "clamp(2rem, 1.5rem + 2.2vw, 3.5rem)", "space-title": "1.5rem"},
      "spacious": {"gutter": "clamp(1.25rem, 0.6rem + 3.2vw, 4rem)", "grid-gap": "clamp(1.25rem, 1rem + 1.1vw, 2rem)",
                   "space-section": "clamp(4rem, 2.8rem + 5.6vw, 8rem)", "space-title": "3.5rem"}},
    "font": {
      "system-sans":  "ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif",
      "system-serif": "ui-serif, Charter, \"Bitstream Charter\", \"Sitka Text\", Cambria, Georgia, serif",
      "rounded":      "ui-rounded, \"Hiragino Maru Gothic ProN\", Quicksand, Comfortaa, Manjari, \"Arial Rounded MT\", \"Arial Rounded MT Bold\", Calibri, sans-serif",
      "humanist":     "Seravek, \"Gill Sans Nova\", Ubuntu, Calibri, \"DejaVu Sans\", sans-serif",
      "slab":         "Rockwell, \"Rockwell Nova\", \"Roboto Slab\", \"DejaVu Serif\", \"Sitka Small\", serif",
      "mono":         "ui-monospace, \"Cascadia Code\", \"Source Code Pro\", Menlo, Consolas, \"DejaVu Sans Mono\", monospace"}
  }'::jsonb) -> p_kind -> p_name, '{}');
$$;

-- Whether an address in custom CSS (a url() argument or a quoted string) may stay: a data: URL or a
-- relative address on the site's own host. Anything with a colon (a scheme) or starting with // or /\
-- (another host) goes; white space inside does not hide either (the URL parser drops tabs and line breaks).
create function cms.css_url_ok(u text) returns boolean
language sql immutable set search_path = '' as $$
  select x like 'data:%' or (strpos(x, ':') = 0 and left(x, 2) not in ('//', '/\'))
  from (select lower(regexp_replace(coalesce(u, ''), '\s', '', 'g')) as x) y;
$$;

-- Custom CSS as a website may load it without asking anyone else (the privacy rule). An allowlist: every
-- quoted string and every url() whose address is not a data: URL or relative (cms.css_url_ok) is
-- emptied, every @import and every cms-media: removed, again until nothing changes (a removal must not join the pieces
-- around it into a new url() or @import). Before that: control characters (tabs and line breaks too)
-- become spaces, comments become a space, backslashes (escapes could spell url or @import) and <
-- (it could close the <style> element) are removed.
create function cms.clean_css(t text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v text;
  prev text;
  n integer := 0;
begin
  v := translate(regexp_replace(coalesce(t, ''), '[\x01-\x1f\x7f]', ' ', 'g'), E'\\<', '');
  v := regexp_replace(regexp_replace(v, '/\*.*?\*/', ' ', 'g'), '/\*.*$', '');
  loop
    prev := v;
    -- token by token: "…", '…', url(…) (each possibly unterminated), or other text
    select coalesce(string_agg(case
             when left(x.m[1], 1) = '"' then case when cms.css_url_ok(btrim(x.m[1], '"')) then x.m[1] else '""' end
             when left(x.m[1], 1) = '''' then case when cms.css_url_ok(btrim(x.m[1], '''')) then x.m[1] else '''''' end
             when lower(left(x.m[1], 4)) = 'url(' and length(x.m[1]) > 1
               then case when cms.css_url_ok(btrim(regexp_replace(x.m[1], '^url\(|\)$', '', 'gi'), ' "''')) then x.m[1] else '' end
             else x.m[1] end, '' order by x.o), '')
    into v
    from regexp_matches(v, '("[^"]*"?|''[^'']*''?|url\([^)]*\)?|[^"''u]+|u)', 'gi') with ordinality x(m, o);
    v := regexp_replace(v, '@import[^;]*(;|$)', '', 'gi');
    -- cms-media: is the form of the generated @font-face only (the website signs it): never from custom CSS
    v := regexp_replace(v, 'cms-media:', '', 'gi');
    exit when v = prev;
    n := n + 1;
    if n > 20 then return ''; end if;
  end loop;
  return v;
end $$;

-- The theme as CSS: the @font-face rules of the custom fonts (each on its own line, while customFonts
-- is on: a vault file as url("cms-media:<its Storage key>"), which the website signs as it signs media,
-- the key taken from p_font_keys {font name: key} as cms.rebuild resolves the file, a file without one
-- left out; an https address as it is), then :root{<the tokens of the preset and density, the font
-- stacks (headings --font-display, text --font-body, code --font-code, menus and buttons --font-ui; a
-- custom font as "<name>", <generic family>), then the colours (link --link), the radius, the type
-- scale (--font-size-base, --type-ratio) and the line length (--measure) set over them>} and the
-- cleaned custom CSS: customCss written in the settings, or with customCssSource 'file' the copied
-- file's text customCssFileText. '' when nothing is set. t: a normalised theme. Only these generated
-- addresses reach url(): the custom CSS is cleaned on its own (cms.clean_css), which drops cms-media: too.
create function cms.theme_css(t jsonb, p_font_keys jsonb default '{}') returns text
language sql immutable set search_path = '' as $$
  with m as (
    select cms.theme_tokens('preset', t ->> 'preset') || cms.theme_tokens('density', t ->> 'density')
           || coalesce((select jsonb_object_agg(f.token, cms.theme_tokens('font', t #>> array['fonts', f.type]))
                        from (values ('headings', 'font-display'), ('text', 'font-body'), ('code', 'font-code'), ('ui', 'font-ui')) f(type, token)
                        where jsonb_typeof(cms.theme_tokens('font', t #>> array['fonts', f.type])) = 'string'), '{}')
           || coalesce((select jsonb_object_agg(f.token, to_jsonb(format('"%s", %s', substr(t #>> array['fonts', f.type], 8), f.generic)))
                        from (values ('headings', 'font-display', 'sans-serif'), ('text', 'font-body', 'sans-serif'),
                                     ('code', 'font-code', 'monospace'), ('ui', 'font-ui', 'sans-serif')) f(type, token, generic)
                        where left(t #>> array['fonts', f.type], 7) = 'custom:'
                          and coalesce((t #>> '{customFonts,enabled}')::boolean, false)
                          and exists (select 1 from jsonb_array_elements(coalesce(t #> '{customFonts,fonts}', '[]')) c
                                      where c ->> 'name' = substr(t #>> array['fonts', f.type], 8))), '{}')
           || coalesce((select jsonb_object_agg(k.token, t #> array['colors', k.name])
                        from (values ('background', 'ground'), ('foreground', 'ink'), ('muted', 'ink-muted'), ('accent', 'signal'),
                                     ('link', 'link'), ('border', 'rule'), ('surface', 'raised'), ('primary', 'primary'),
                                     ('primaryForeground', 'primary-foreground')) k(name, token)
                        where coalesce(t #>> array['colors', k.name], '') <> ''), '{}')
           || case when coalesce(t ->> 'radius', '') <> '' then jsonb_build_object('radius', t ->> 'radius') else '{}' end
           || case when jsonb_typeof(t #> '{typeScale,base}') = 'number' then jsonb_build_object('font-size-base', (t #>> '{typeScale,base}') || 'px') else '{}' end
           || case when jsonb_typeof(t #> '{typeScale,ratio}') = 'number' then jsonb_build_object('type-ratio', t #>> '{typeScale,ratio}') else '{}' end
           || case when jsonb_typeof(t -> 'measure') = 'number' then jsonb_build_object('measure', (t ->> 'measure') || 'ch') else '{}' end as tokens
  ), faces as (
    select string_agg(format('@font-face{font-family:"%s";src:url("%s") format("%s");font-display:swap}', x.name, x.src, x.fmt), E'\n' order by x.o) as css
    from (
      select f ->> 'name' as name, o,
             case when f ->> 'source' = 'file'
                  then case when length(coalesce(p_font_keys, '{}') ->> (f ->> 'name')) between 1 and 1000
                             and (p_font_keys ->> (f ->> 'name')) !~ '["\\<>\x01-\x1f\x7f]'
                            then 'cms-media:' || (p_font_keys ->> (f ->> 'name')) end
                  else nullif(f ->> 'url', '') end as src,
             cms.font_format(case when f ->> 'source' = 'file' then f ->> 'file' else f ->> 'url' end) as fmt
      from jsonb_array_elements(case when coalesce((t #>> '{customFonts,enabled}')::boolean, false)
                                     then coalesce(t #> '{customFonts,fonts}', '[]') else '[]' end) with ordinality y(f, o)
    ) x
    where x.src is not null and x.fmt is not null
  ), parts as (
    select (select css from faces) as faces,
           (select ':root{' || string_agg('--' || k || ':' || (m.tokens ->> k), ';' order by o) || '}'
            from unnest(array['ground', 'ink', 'ink-muted', 'signal', 'link', 'rule', 'raised', 'primary', 'primary-foreground', 'radius',
                              'font-body', 'font-display', 'font-code', 'font-ui', 'font-size-base', 'type-ratio', 'measure',
                              'gutter', 'grid-gap', 'space-section', 'space-title']) with ordinality u(k, o)
            where m.tokens ? k) as vars,
           nullif(btrim(cms.clean_css(case when t ->> 'customCssSource' = 'file' then t ->> 'customCssFileText' else t ->> 'customCss' end),
                        E' \t\r\n'), '') as custom
    from m
  )
  select coalesce(array_to_string(array_remove(array[faces, vars, custom], null), E'\n'), '') from parts;
$$;

-- A menu's Sign in item (target '@sign-in', as src/core/settings/normalize.ts withSignIn): a default menu
-- (p_default) has exactly one, the first keeps its place and its hidden (not a boolean: shown in the
-- header, hidden in the footer), and one that is missing is added last; any other menu has none.
create function cms.menu_sign_in(m jsonb, p_default boolean) returns jsonb
language sql immutable set search_path = '' as $$
  with items as (
    select i, o, i ->> 'target' = '@sign-in' as sign_in,
           min(o) filter (where i ->> 'target' = '@sign-in') over () as first_sign_in
    from jsonb_array_elements(m -> 'items') with ordinality t(i, o)
  )
  select m || jsonb_build_object('items',
    coalesce((select jsonb_agg(case when sign_in then i || jsonb_build_object('hidden', cms.j_bool(i -> 'hidden', m ->> 'key' = 'footer')) else i end
                               order by o)
              from items where not sign_in or (p_default and o = first_sign_in)), '[]')
    || case when p_default and not exists (select 1 from items where sign_in)
            then jsonb_build_array(jsonb_build_object('label', '', 'target', '@sign-in', 'lang', '', 'items', '[]'::jsonb,
                                                      'hidden', m ->> 'key' = 'footer'))
            else '[]' end);
$$;

create function cms.normalize_config(raw jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  d jsonb := cms.default_config();
  r jsonb := cms.j_obj(raw);
  site jsonb := cms.j_obj(r -> 'site');
  pages jsonb := cms.j_obj(r -> 'pages');
  content jsonb := cms.j_obj(r -> 'content');
  colls jsonb := cms.j_obj(r -> 'collections');
  v_main text;
  v_langs jsonb;
  v_menus jsonb;
  v_bases jsonb;
  v_items jsonb;
  v_pages text := cms.clean_folder(cms.j_str(cms.j_obj(r -> 'pages') -> 'folder', d #>> '{pages,folder}'));
  v_rename_main boolean;
begin
  if raw is null then return null; end if;
  -- every language; codes lower case, the first of a code wins. The first language is the main one.
  v_langs := cms.j_unique((
    select coalesce(jsonb_agg(jsonb_build_object('code', y.c, 'name', cms.j_str(y.l -> 'name', ''),
                                                 'title', cms.j_str(y.l -> 'title', ''),
                                                 'description', cms.j_str(y.l -> 'description', ''),
                                                 -- null while the stored language has none: filled in below by its place
                                                 'home', case when y.l ? 'home' then to_jsonb(cms.j_str(y.l -> 'home', '')) else 'null'::jsonb end)
                              order by y.o), '[]')
    from (select cms.j_obj(x) as l, lower(cms.j_name(cms.j_obj(x) -> 'code')) as c, o
          from jsonb_array_elements(cms.j_list(site -> 'languages')) with ordinality t(x, o)) y
    where y.c <> ''), 'code');
  -- earlier settings named the main language in site.mainLanguage (version 2 kept its title and
  -- description on the site, outside the list): it moves to the front
  v_main := lower(cms.j_name(site -> 'mainLanguage'));
  if v_main <> '' then
    v_langs := coalesce(
        (select l from jsonb_array_elements(v_langs) l where l ->> 'code' = v_main limit 1),
        jsonb_build_object('code', v_main, 'name', '', 'title', cms.j_str(site -> 'title', ''),
                           'description', cms.j_str(site -> 'description', '')))
      || coalesce((select jsonb_agg(l order by o) from jsonb_array_elements(v_langs) with ordinality t(l, o)
                   where l ->> 'code' <> v_main), '[]');
  end if;
  if jsonb_array_length(v_langs) = 0 then
    v_langs := jsonb_build_array(d #> '{site,languages,0}' || jsonb_build_object(
      'title', cms.j_str(site -> 'title', ''), 'description', cms.j_str(site -> 'description', '')));
  end if;
  -- a language without home gets the default page of its place
  select jsonb_agg(l || jsonb_build_object('home', coalesce(l ->> 'home', cms.default_home(l ->> 'code', o = 1, v_pages))) order by o)
  into v_langs from jsonb_array_elements(v_langs) with ordinality t(l, o);

  -- menus: {key, items[{label, target, lang, items[{label, target}]}]}, in list order. Version 3
  -- placed items by order: they are sorted by it within their menu (an item without one keeps its
  -- place, (index + 1) * 10), and its menu main is the menu header (unless one is called header).
  -- Version 2 had a menu per key and language: menus with the same key are merged (the first one's
  -- fields win, the items are appended), an item without lang takes its menu's.
  v_rename_main := not exists (select 1 from jsonb_array_elements(cms.j_list(r -> 'menus')) x
                               where cms.j_name(cms.j_obj(x) -> 'key') = 'header');
  with menus as (
    select cms.j_obj(x) as m,
           case when cms.j_name(cms.j_obj(x) -> 'key') = 'main' and v_rename_main then 'header'
                else cms.j_name(cms.j_obj(x) -> 'key') end as k, o
    from jsonb_array_elements(cms.j_list(r -> 'menus')) with ordinality t(x, o)
  ), firsts as (
    select distinct on (k) k, m, o from menus where k <> '' order by k, o
  )
  -- the first menu of a key gives the fields: orientation left, middle or right (middle by default); the
  -- footer menu also hideReference (false by default), the other menus don't have it
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', f.k,
           'orientation', case when cms.j_str(f.m -> 'orientation', '') in ('left', 'middle', 'right') then f.m ->> 'orientation' else 'middle' end)
         || case when f.k = 'footer' then jsonb_build_object('hideReference', cms.j_bool(f.m -> 'hideReference', false)) else '{}' end
         || jsonb_build_object(
           'items', (select coalesce(jsonb_agg(case when btrim(cms.j_str(cms.j_obj(i.x) -> 'target', '')) = '@sign-in'
                              -- the Sign in item: its target and hidden only (cms.menu_sign_in completes it)
                              then jsonb_build_object('label', '', 'target', '@sign-in', 'lang', '', 'items', '[]'::jsonb,
                                                      'hidden', cms.j_obj(i.x) -> 'hidden')
                              else jsonb_build_object(
                              'label', cms.j_str(cms.j_obj(i.x) -> 'label', ''),
                              'target', cms.j_str(cms.j_obj(i.x) -> 'target', ''),
                              'lang', lower(case when jsonb_typeof(cms.j_obj(i.x) -> 'lang') is distinct from 'null'
                                                      and cms.j_obj(i.x) ? 'lang'
                                                 then cms.j_name(cms.j_obj(i.x) -> 'lang')
                                                 else cms.j_name(m.m -> 'lang') end),
                              'items', (select coalesce(jsonb_agg(jsonb_build_object(
                                                 'label', cms.j_str(cms.j_obj(si.x) -> 'label', ''),
                                                 'target', cms.j_str(cms.j_obj(si.x) -> 'target', '')) order by si.o), '[]')
                                        from jsonb_array_elements(cms.j_list(cms.j_obj(i.x) -> 'items')) with ordinality si(x, o)
                                        -- a sub-item can't be the Sign in item: dropped (as normalize.ts subItems)
                                        where btrim(cms.j_str(cms.j_obj(si.x) -> 'target', '')) <> '@sign-in')) end
                            order by m.o, cms.j_order(cms.j_obj(i.x) -> 'order', i.io * 10), i.io), '[]')
                     from menus m cross join lateral jsonb_array_elements(cms.j_list(m.m -> 'items')) with ordinality i(x, io)
                     where m.k = f.k)) order by f.o), '[]')
  into v_menus from firsts f;
  -- the default menus first, header then footer; the others after them in their stored order
  v_menus := (select coalesce(jsonb_agg(coalesce((select x from jsonb_array_elements(v_menus) x where x ->> 'key' = dm ->> 'key' limit 1), dm) order by o), '[]')
              from jsonb_array_elements(d -> 'menus') with ordinality t(dm, o))
          || (select coalesce(jsonb_agg(x order by o), '[]') from jsonb_array_elements(v_menus) with ordinality t(x, o)
              where not exists (select 1 from jsonb_array_elements(d -> 'menus') dm where dm ->> 'key' = x ->> 'key'));
  -- every default menu has exactly one Sign in item, any other menu none
  v_menus := (select coalesce(jsonb_agg(cms.menu_sign_in(x, exists (select 1 from jsonb_array_elements(d -> 'menus') dm
                                                                    where dm ->> 'key' = x ->> 'key')) order by o), '[]')
              from jsonb_array_elements(v_menus) with ordinality t(x, o));

  -- content bases: posts is always there (in front if it was missing); in every base the link
  -- properties authors and category, forced to the defaults (in front if they were missing)
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', y.n,
           'names', cms.list_names(y.b -> 'names'),
           'folder', cms.clean_folder(cms.j_str(y.b -> 'folder', y.n)),
           'route', cms.clean_folder(cms.j_str(y.b -> 'route', lower(y.n))),
           -- version 3 had one attachments folder for all bases; each base now has its own
           'attachments', cms.clean_folder(cms.j_str(y.b -> 'attachments', '_attachments')),
           'properties', cms.j_with_defaults(cms.link_properties(y.b -> 'properties'), d #> '{content,bases,0,properties}', 'name', true))
         order by y.o), '[]')
  into v_bases
  from (select cms.j_obj(x) as b, cms.j_name(cms.j_obj(x) -> 'name') as n, o
        from jsonb_array_elements(cms.j_list(content -> 'bases')) with ordinality t(x, o)) y
  where y.n <> '';
  v_bases := cms.j_with_defaults(cms.j_unique(v_bases, 'name'), d #> '{content,bases}', 'name', false);

  -- collections: authors, categories and media are always there (missing ones in front); media is the
  -- one of kind media (never public); in every collection the typed property links, forced to the default
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', y.n,
           'names', cms.list_names(y.c -> 'names'),
           'folder', cms.clean_folder(cms.j_str(y.c -> 'folder', y.n)),
           'kind', case when y.n = 'media' then 'media' else 'entries' end,
           'public', case when y.n = 'media' then false else cms.j_bool(y.c -> 'public', false) end,
           'route', cms.clean_folder(cms.j_str(y.c -> 'route', lower(y.n))),
           'nested', cms.j_bool(y.c -> 'nested', false),
           'attachments', cms.clean_folder(cms.j_str(y.c -> 'attachments', '_attachments')),
           'properties', cms.j_with_defaults(cms.typed_properties(y.c -> 'properties'), d #> '{collections,items,0,properties}', 'name', true))
         order by y.o), '[]')
  into v_items
  from (select cms.j_obj(x) as c, cms.j_name(cms.j_obj(x) -> 'name') as n, o
        from jsonb_array_elements(cms.j_list(colls -> 'items')) with ordinality t(x, o)) y
  where y.n <> '';
  v_items := cms.j_with_defaults(cms.j_unique(v_items, 'name'), d #> '{collections,items}', 'name', false);

  return jsonb_build_object(
    'version', 4,
    'site', jsonb_build_object(
      'url', cms.j_str(site -> 'url', ''),
      'languages', v_langs,
      'languagePrefix', case when site ->> 'languagePrefix' in ('all', 'others') then site ->> 'languagePrefix' else 'all' end,
      'links', (select coalesce(jsonb_agg(x order by o), '[]')
                from jsonb_array_elements(cms.j_list(site -> 'links')) with ordinality t(x, o)
                where jsonb_typeof(x) = 'string'),
      -- version 3 called the favicon icon
      'favicon', cms.j_str(site -> 'favicon', cms.j_str(site -> 'icon', '')),
      'logo', jsonb_build_object(
        'name', cms.j_str(cms.j_obj(site -> 'logo') -> 'name', ''),
        'alt', cms.j_str(cms.j_obj(site -> 'logo') -> 'alt', ''),
        'path', cms.j_str(cms.j_obj(site -> 'logo') -> 'path', ''),
        'wordmark', cms.j_bool(cms.j_obj(site -> 'logo') -> 'wordmark', false)),
      'logoDark', cms.j_str(site -> 'logoDark', ''),
      'cover', cms.j_str(site -> 'cover', ''),
      'coverAlt', cms.j_str(site -> 'coverAlt', '')),
    'pages', jsonb_build_object(
      'folder', v_pages,
      'attachments', cms.clean_folder(cms.j_str(pages -> 'attachments', d #>> '{pages,attachments}')),
      'properties', cms.link_properties(pages -> 'properties'),
      'showTitles', cms.j_bool(pages -> 'showTitles', false)),
    'menus', v_menus,
    'content', jsonb_build_object(
      'folder', cms.clean_folder(cms.j_str(content -> 'folder', d #>> '{content,folder}')),
      'bases', v_bases,
      'postAttachments', jsonb_build_object(
        'on', cms.j_bool(cms.j_obj(content -> 'postAttachments') -> 'on', false),
        'folder', cms.clean_folder(cms.j_str(cms.j_obj(content -> 'postAttachments') -> 'folder', d #>> '{content,postAttachments,folder}')))),
    'collections', jsonb_build_object(
      'folder', cms.clean_folder(cms.j_str(colls -> 'folder', d #>> '{collections,folder}')),
      'items', v_items),
    'logging', cms.normalize_logging(r -> 'logging'),
    -- the optional features (src/core/features.ts): known ids only, each a boolean, default off;
    -- javascript is still to come (locked): always off
    'features', jsonb_build_object('multipage', cms.j_bool(cms.j_obj(r -> 'features') -> 'multipage', false), 'javascript', false),
    -- the website's theme (cms.normalize_theme) and its change broadcasts (cms.broadcast), on by default
    'theme', cms.normalize_theme(r -> 'theme'),
    'live', cms.j_bool(r -> 'live', true));
end $$;

-- a site's settings, normalised; null while the site has none
create function cms.cfg(p_site text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select cms.normalize_config(config) from cms.sites where vault_id = p_site;
$$;

-- Where a note belongs, by the (normalised) settings c: area page, content or collection, the name
-- of its content base or collection (pages for pages), and its path below that folder. Nothing for
-- a file that is no note of the CMS: not .md, a conflict copy, outside the three folders, in a folder
-- of the content or collections folder that is not registered, or in an attachments folder (of the
-- pages, of its base or collection, or of its multipage post). The
-- longest folder wins. For a content note also post: the folder below the base folder of the
-- multipage post it is in (the first folder of rel; null for a note directly in the base folder).
-- Mirrors locate in src/core/location/locate.ts.
create function cms.locate(c jsonb, p_path text, out area text, out name text, out rel text, out post text)
language plpgsql immutable set search_path = '' as $$
declare
  hit record;
begin
  if c is null or p_path is null or p_path !~* '\.md$' or cms.is_conflict_copy(p_path) then return; end if;
  select x.area, x.name, x.folder, x.attachments into hit from (
    select 'content' as area, b ->> 'name' as name, cms.join_path(c #>> '{content,folder}', b ->> 'folder') as folder,
           (case when coalesce(b ->> 'attachments', '') = '' then '' else cms.join_path(cms.join_path(c #>> '{content,folder}', b ->> 'folder'), b ->> 'attachments') end) as attachments, 1 as grp, o
    from jsonb_array_elements(cms.j_list(c #> '{content,bases}')) with ordinality t(b, o)
    union all
    select 'collection', i ->> 'name', cms.join_path(c #>> '{collections,folder}', i ->> 'folder'),
           (case when coalesce(i ->> 'attachments', '') = '' then '' else cms.join_path(cms.join_path(c #>> '{collections,folder}', i ->> 'folder'), i ->> 'attachments') end), 2, o
    from jsonb_array_elements(cms.j_list(c #> '{collections,items}')) with ordinality t(i, o)
    union all
    select 'page', 'pages', c #>> '{pages,folder}', (case when c #>> '{pages,attachments}' = '' then '' else cms.join_path(c #>> '{pages,folder}', c #>> '{pages,attachments}') end), 3, 1
    where coalesce(c #>> '{pages,folder}', '') <> ''
  ) x
  where cms.below(p_path, x.folder) is not null
  order by length(x.folder) desc, x.grp, x.o
  limit 1;
  if not found then return; end if;
  if hit.attachments <> '' and cms.below(p_path, hit.attachments) is not null then return; end if;
  area := hit.area;
  name := hit.name;
  rel := cms.below(p_path, hit.folder);
  -- without the feature Multipage content a note in a subfolder of a base is a single post
  post := case when area = 'content' and cms.j_bool(c #> '{features,multipage}', false) and strpos(rel, '/') > 0
               then split_part(rel, '/', 1) end;
  -- a multipage post's own attachments folder (Multipage content's "Store attachments in folder")
  if post is not null and cms.j_bool(c #> '{content,postAttachments,on}', false)
     and coalesce(c #>> '{content,postAttachments,folder}', '') <> ''
     and cms.below(rel, cms.join_path(post, c #>> '{content,postAttachments,folder}')) is not null then
    area := null; name := null; rel := null; post := null;
  end if;
end $$;

-- a number as JavaScript's Number() reads a property value (decimal notation only)
create function cms.is_number(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(btrim(t, E' \t\r\n') ~ '^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d{1,3})?$', false);
$$;

-- Does a property value fit a collection property's type? Mirrors valueFits in src/core/rules/values.ts.
create function cms.value_fits(p_type text, v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when v is null or jsonb_typeof(v) = 'null' or v = '""'::jsonb then true
    when p_type = 'text' then jsonb_typeof(v) in ('string', 'number')
    when p_type = 'multitext' then
      case when jsonb_typeof(v) = 'array'
           then not exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) not in ('string', 'number'))
           else jsonb_typeof(v) = 'string' end
    when p_type = 'number' then jsonb_typeof(v) = 'number' or (jsonb_typeof(v) = 'string' and cms.is_number(v #>> '{}'))
    when p_type = 'checkbox' then jsonb_typeof(v) = 'boolean' or (jsonb_typeof(v) = 'string' and v #>> '{}' in ('true', 'false'))
    when p_type = 'date' then jsonb_typeof(v) = 'string' and btrim(v #>> '{}', E' \t\r\n') ~ '^\d{4}-\d{2}-\d{2}$'
    when p_type = 'datetime' then jsonb_typeof(v) = 'string'
      and btrim(v #>> '{}', E' \t\r\n') ~ '^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$'
    else false
  end;
$$;

-- a fitting value as it is stored in entries.data: text as text, multitext as a list of texts (SupaBase
-- Jump's quotes taken off), number as number, checkbox as boolean, dates as trimmed text; null for empty
create function cms.typed_value(p_type text, v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when v is null or jsonb_typeof(v) = 'null' or v = '""'::jsonb then null
    when p_type = 'text' then to_jsonb(v #>> '{}')
    when p_type = 'multitext' then
      case when jsonb_typeof(v) = 'array'
           then (select coalesce(jsonb_agg(to_jsonb(cms.unquote(x #>> '{}')) order by o), '[]')
                 from jsonb_array_elements(v) with ordinality t(x, o))
           else jsonb_build_array(cms.unquote(v #>> '{}')) end
    when p_type = 'number' then to_jsonb(btrim(v #>> '{}', E' \t\r\n')::numeric)
    when p_type = 'checkbox' then to_jsonb((v #>> '{}')::boolean)
    else to_jsonb(btrim(v #>> '{}', E' \t\r\n'))
  end;
$$;

-- how a property type is named in a message
create function cms.type_label(p_type text) returns text
language sql immutable set search_path = '' as $$
  select case p_type
    when 'multitext' then 'a list of texts'
    when 'number' then 'a number'
    when 'checkbox' then 'true or false'
    when 'date' then 'a date (YYYY-MM-DD)'
    when 'datetime' then 'a date and time (YYYY-MM-DD HH:MM)'
    else 'a text' end;
$$;

-- an icon is an image only when it is written as a link, a URL or a file name
create function cms.icon_is_link(v text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(v ~ '^\s*!?\[' or v ~* '^[a-z][a-z0-9+.-]*:' or v ~* '\.(png|jpe?g|gif|webp|avif|svg|ico)$', false);
$$;

-- ---------------------------------------------------------------------------------------------
-- Visibility
-- ---------------------------------------------------------------------------------------------

-- Who may read what. Two questions, asked by every policy, view and function below, are the
-- place to add members, roles or teams later (e.g. a cms.members (site, user_id, role) table): only
-- their bodies change.
--   cms.can_edit(site):  may the caller see everything of the site (drafts, issues)? Today: the
--                        owner of the vault (the SupaBase Jump user who syncs it).
--   cms.is_member(site): may the caller read notes with `access: members`? Today: every signed-in
--                        user who is not an anonymous one (Supabase's anonymous sign-ins are
--                        authenticated too), and the editors.
create function cms.can_edit(p_site text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from cms.sites s where s.vault_id = p_site and s.user_id = auth.uid());
$$;

create function cms.is_member(p_site text) returns boolean
language sql stable security definer set search_path = '' as $$
  -- the claims as auth.jwt() reads them (not every Postgres with Supabase's roles has auth.jwt())
  select (auth.uid() is not null
          and coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'is_anonymous')::boolean, false) = false)
      or cms.can_edit(p_site);
$$;

-- The caller's e-mail address as the API's token has it (lower case), or null.
create function cms.caller_email() returns text
language sql stable set search_path = '' as $$
  select nullif(lower(btrim(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email')), '');
$$;

-- cms.can_read_draft(site, note): may the caller read this note while it is a draft, and its history?
-- The site's editors, and the signed-in users the owner shared it with (cms.shares: this note or the
-- whole site, by e-mail, not expired). Share links are read through public.cms_shared instead.
create function cms.can_read_draft(p_site text, p_note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select cms.can_edit(p_site) or exists (
    select 1 from cms.shares sh
    where sh.site = p_site and (sh.note_id is null or sh.note_id = p_note)
      and sh.email is not null and sh.email = cms.caller_email()
      and (sh.expires_at is null or sh.expires_at > now())
  );
$$;

-- Whether an entry is published. Pages and content: not a draft, has its address, published (content
-- needs a date), not expired. Entries of a collection: not a draft, published, not expired, and their
-- address if the collection is public. Media notes: see cms.media_note_is_readable.
create function cms.entry_is_published(e cms.entries) returns boolean
language sql stable set search_path = '' as $$
  select case
    when e.media then false
    when e.route_base is not null then
      not e.draft and e.route_ok
      and (e.date is not null or e.area <> 'content')
      and (e.date is null or e.date <= now())
      and (e.expires is null or e.expires > now())
    when e.area = 'collection' then
      not e.draft
      and (e.date is null or e.date <= now())
      and (e.expires is null or e.expires > now())
    else false
  end;
$$;

-- published, for everyone
create function cms.entry_is_public(e cms.entries) returns boolean
language sql stable set search_path = '' as $$
  select cms.entry_is_published(e) and e.access = 'public';
$$;

-- published, for this reader: public, or members only and the reader is a member
create function cms.entry_is_readable(e cms.entries) returns boolean
language sql stable set search_path = '' as $$
  select cms.entry_is_published(e) and (e.access = 'public' or cms.is_member(e.site));
$$;

-- A file is readable while an entry the reader may read links to or embeds it (media notes do not
-- count), or the settings make it the site's favicon, logo, dark logo, cover or a custom font's file
-- (a .woff2, .woff, .ttf or .otf file only); an editor reads every file of the site.
create function cms.is_readable_file(p_file_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from cms.refs r join cms.entries e on e.file_id = r.file_id
    where r.target_file = p_file_id and r.kind <> 'file'
      and (cms.entry_is_readable(e) or cms.can_read_draft(e.site, e.note_id))
  ) or exists (
    select 1 from cms.config_links c where c.target_file = p_file_id and c.kind in ('favicon', 'logo', 'logo_dark', 'cover')
  ) or exists (
    -- a custom font's file only while it is a font file (by the resolved file's extension)
    select 1 from cms.config_links c join cms.files f on f.file_id = c.target_file
    where c.target_file = p_file_id and c.kind = 'font' and f.ext in ('woff2', 'woff', 'ttf', 'otf')
  ) or exists (
    select 1 from cms.files f where f.file_id = p_file_id and cms.can_edit(f.site)
  );
$$;

-- the storage policy's question: may the caller read this object of vault-attachments?
create function cms.is_readable_object(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from cms.files f where f.storage_path = p_name and not f.is_note and cms.is_readable_file(f.file_id)
  );
$$;

-- a media note is readable while the file it describes is
create function cms.media_note_is_readable(p_file_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from cms.refs r where r.file_id = p_file_id and r.kind = 'file' and cms.is_readable_file(r.target_file)
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Processing, part 1: one synced file in; its rows in cms.files, cms.entries, cms.refs and its own
-- issues out. It looks at no other file and must never fail: an error here would reject the write
-- of the note itself, so every problem becomes a row in cms.issues. The settings file is the
-- exception: when it changes, the whole site is processed again at the end of the statement.
-- ---------------------------------------------------------------------------------------------
-- the public key of a site, for the owner's issue view (cms.sites itself stays private)
create function cms.site_key(p_vault_id text) returns text
language sql stable security definer set search_path = '' as $$
  select key from cms.sites where vault_id = p_vault_id;
$$;

create function cms.add_issue(s cms.sites, p_file_id text, p_path text, p_scope text, p_code text, p_message text)
returns void
language sql security definer set search_path = '' as $$
  insert into cms.issues (site, owner, file_id, path, scope, code, message)
  values (s.vault_id, s.user_id, p_file_id, p_path, p_scope, p_code, p_message);
$$;

-- the links of a note: built-in link properties, the link properties of its area (p_links), the text
create function cms.add_refs(s cms.sites, e cms.entries, fm jsonb, p_links jsonb, p_multipage boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  folder text := cms.folder(e.file_path);
  p record;
  l record;
  m text[];
  n integer;
begin
  -- built-in properties that hold links; single-valued ones use their first value
  for p in
    select k.key, v.value, v.n
    from unnest(array['cover', 'banner', 'ogImage', 'icon', 'file', 'up', 'next', 'prev', 'same', 'translationOf']) as k(key),
         cms.prop_values(fm, k.key) v
    where (k.key = 'same' or v.n = 1) and (k.key <> 'file' or e.media)
      and (k.key <> 'up' or e.area <> 'content')   -- content nests by folders (multipage posts), not by up
      and (p_multipage or k.key not in ('next', 'prev', 'same'))   -- chapter navigation: Multipage content only
  loop
    -- an icon is an image only when it is written as a link, a URL or a file name
    continue when p.key = 'icon' and p.value !~ '^\s*!?\[' and p.value !~* '^[a-z][a-z0-9+.-]*:'
                  and p.value !~* '\.(png|jpe?g|gif|webp|avif|svg|ico)$';
    insert into cms.refs (site, owner, file_id, kind, position, target, heading, label, size, url)
    select s.vault_id, s.user_id, e.file_id, p.key, p.n, x.target, x.heading, x.label, x.size, x.url
    from cms.parse_link(p.value) x where x.target is not null or x.url is not null;
  end loop;

  -- link properties from the settings: each value links to an entry of a collection
  for p in
    select x ->> 'name' as name, x ->> 'collection' as collection, x ->> 'type' = 'list' as multiple
    from jsonb_array_elements(coalesce(p_links, '[]')) x
  loop
    insert into cms.refs (site, owner, file_id, kind, property, collection, position, target, heading, label, size, url)
    select s.vault_id, s.user_id, e.file_id, 'relation', p.name, p.collection, v.n, x.target, x.heading, x.label, x.size, x.url
    from cms.prop_values(fm, p.name) v cross join lateral cms.parse_link(v.value) x
    where (p.multiple or v.n = 1) and (x.target is not null or x.url is not null);
  end loop;

  -- the text: wikilinks and markdown links outside code
  n := 0;
  for m in select regexp_matches(cms.strip_code(e.body), '!?\[\[[^][]*\]\]', 'g') loop
    n := n + 1;
    insert into cms.refs (site, owner, file_id, kind, position, target, heading, label, size, url)
    select s.vault_id, s.user_id, e.file_id, case when x.embed then 'embed' else 'link' end, n,
           x.target, x.heading, x.label, x.size, null
    from cms.parse_link(m[1]) x where x.target is not null;
  end loop;
  for m in select regexp_matches(cms.strip_code(e.body),
             '!?\[[^][]*\]\((?:<[^<>]+>|[^()<>[:space:]]+)(?:[[:space:]]+"[^"]*")?\)', 'g') loop
    select * into l from cms.parse_link(m[1]);
    continue when l.target is null;       -- URLs and anchors are not ours to resolve
    n := n + 1;
    insert into cms.refs (site, owner, file_id, kind, position, target, heading, label, size)
    values (s.vault_id, s.user_id, e.file_id, case when l.embed then 'embed' else 'link' end, n,
            l.target, l.heading, l.label, l.size);
  end loop;

  -- where each link points, as far as one note can tell: the rest is cms.rebuild's job
  update cms.refs r set
    t_path = lower(cms.normalize_path(r.target)),
    t_rel  = lower(cms.normalize_path(folder || '/' || r.target)),
    t_name = lower(regexp_replace(regexp_replace(cms.normalize_path(r.target), '^.*/', ''), '\.md$', '', 'i'))
  where r.file_id = e.file_id and r.target is not null;
end $$;

-- ---------------------------------------------------------------------------------------------
-- The plugin's log files: <config folder>/plugins/osbase-cms/logs/<day>-<device>[-<part>].jsonl,
-- one JSON object per line (FileRecord in src/log/record.ts), synced by SupaBase Jump with the
-- plugin's folder. Each line becomes a row of cms.logs once: device, session and seq identify it,
-- so a file synced again adds only its new lines.
-- ---------------------------------------------------------------------------------------------
create function cms.is_log_path(path text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(path ~ '^\.[^/]+/plugins/osbase-cms/logs/[^/]+\.jsonl$', false);
$$;

-- an ISO 8601 time as the plugin writes it (2026-12-20T10:00:00.000Z); null for anything else
create function cms.to_ts(t text) returns timestamptz
language plpgsql immutable set search_path = '' as $$
begin
  if t is null or t !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then
    return null;
  end if;
  return t::timestamptz;
exception when others then
  return null;
end $$;

-- the lines of a log file as rows of cms.logs. Never raises: lines that are no log record are counted
-- and reported as the issue bad-log of the file. A deleted file keeps its rows.
create function cms.ingest_log(s cms.sites, f public.vault_files) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_line   text;
  j        jsonb;
  v_ts     timestamptz;
  v_bad    integer := 0;
  v_days   integer := coalesce((cms.normalize_config(s.config) #>> '{logging,tableDays}')::integer,
                               (cms.default_config() #>> '{logging,tableDays}')::integer);
  v_cutoff timestamptz := case when v_days > 0 then now() - make_interval(days => v_days) end;
begin
  delete from cms.issues where file_id = f.id;
  if coalesce(f.deleted, false) or coalesce(f.is_binary, false) or f.user_id is distinct from s.user_id then
    return;
  end if;
  for v_line in select l from regexp_split_to_table(coalesce(f.content, ''), E'\n') l where btrim(l) <> '' loop
    j := cms.parse_json(v_line);
    v_ts := cms.to_ts(case when jsonb_typeof(j -> 'ts') = 'string' then j ->> 'ts' end);
    if jsonb_typeof(j) is distinct from 'object' or v_ts is null
       or jsonb_typeof(j -> 'level') is distinct from 'string'
       or j ->> 'level' not in ('trace', 'debug', 'info', 'warning', 'error', 'fatal')
       or jsonb_typeof(j -> 'seq') is distinct from 'number' or j ->> 'seq' !~ '^[1-9][0-9]{0,17}$'
       or jsonb_typeof(j -> 'device') is distinct from 'string' or j ->> 'device' = ''
       or jsonb_typeof(j -> 'session') is distinct from 'string' or j ->> 'session' = ''
       or jsonb_typeof(j -> 'category') is distinct from 'string'
       or jsonb_typeof(j -> 'message') is distinct from 'string' then
      v_bad := v_bad + 1;
      continue;
    end if;
    if v_cutoff is not null and v_ts < v_cutoff then continue; end if;
    insert into cms.logs (site, device, session, seq, ts, level, category, message, props, file_path)
    values (s.vault_id, j ->> 'device', j ->> 'session', (j ->> 'seq')::bigint, v_ts, j ->> 'level', j ->> 'category',
            j ->> 'message', case when jsonb_typeof(j -> 'props') = 'object' then j -> 'props' else '{}' end, f.path)
    on conflict (site, device, session, seq) do nothing;
  end loop;
  if v_bad > 0 then
    perform cms.add_issue(s, f.id, f.path, 'note', 'bad-log',
      case when v_bad = 1 then '1 line of this log file is not a log record and was left out.'
           else v_bad || ' lines of this log file are not log records and were left out.' end);
  end if;
  if v_cutoff is not null then
    delete from cms.logs where site = s.vault_id and ts < v_cutoff;
  end if;
end $$;

-- The note's id, history and dates (cms.notes, cms.revisions), after its entry was written. A new
-- row of history only when both the synced file and what the website shows changed: a changed
-- setting or a new version of this script reprocesses notes nobody edited, and a property that is not
-- processed changes nothing the website shows; both only refresh the newest row.
create function cms.note_history(s cms.sites, f public.vault_files, e cms.entries) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_note uuid;
  v_src  text := md5(coalesce(f.content, ''));
  v_snap jsonb;
  v_hash text;
  r      cms.revisions;
begin
  insert into cms.notes (site, file_path, created)
  values (s.vault_id, f.path, least(to_timestamp(least(f.ctime, f.mtime) / 1000.0), now()))
  on conflict (site, file_path) do nothing;
  select note_id into v_note from cms.notes where site = s.vault_id and file_path = f.path;

  v_snap := jsonb_build_object('title', e.title, 'metaTitle', e.meta_title, 'description', e.description,
    'excerpt', e.excerpt, 'date', e.date, 'expires', e.expires, 'draft', e.draft, 'access', e.access,
    'featured', e.featured, 'noindex', e.noindex, 'canonical', e.canonical, 'order', e.sort_order,
    'tags', to_jsonb(e.tags), 'aliases', to_jsonb(e.aliases), 'coverAlt', e.cover_alt,
    'bannerAlt', e.banner_alt, 'icon', e.icon, 'lang', e.lang, 'slug', e.slug, 'data', e.data);
  v_hash := md5(e.body || v_snap::text);

  select * into r from cms.revisions where note_id = v_note order by at desc, id desc limit 1;
  if r.id is null then
    insert into cms.revisions (note_id, site, at, file_path, source_hash, hash, body, props)
    values (v_note, s.vault_id, least(to_timestamp(f.mtime / 1000.0), now()), f.path, v_src, v_hash, e.body, v_snap);
  elsif r.source_hash <> v_src and r.hash <> v_hash then
    insert into cms.revisions (note_id, site, file_path, source_hash, hash, body, props)
    values (v_note, s.vault_id, f.path, v_src, v_hash, e.body, v_snap);
    delete from cms.revisions where note_id = v_note and id not in (
      select id from cms.revisions where note_id = v_note order by at desc, id desc limit 100);
  elsif r.source_hash <> v_src or r.hash <> v_hash or r.file_path <> f.path then
    update cms.revisions set source_hash = v_src, hash = v_hash, body = e.body, props = v_snap, file_path = f.path
    where id = r.id;
  end if;

  update cms.entries x set note_id = n.note_id, created = n.created,
         updated = (select max(v.at) from cms.revisions v where v.note_id = n.note_id)
  from cms.notes n where n.note_id = v_note and x.id = e.id;
end $$;

-- A renamed or moved note keeps its id, history and shares: the row the new path got when its file
-- arrived (with a copy of the same history) gives way to the old one.
create function cms.move_note(p_site text, p_from text, p_to text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old uuid;
  v_new uuid;
begin
  select note_id into v_old from cms.notes where site = p_site and file_path = p_from;
  if v_old is null then return; end if;
  select note_id into v_new from cms.notes where site = p_site and file_path = p_to;
  if v_new is not null and v_new <> v_old then
    update cms.shares set note_id = v_old where note_id = v_new;
    delete from cms.notes where note_id = v_new;
  end if;
  update cms.notes set file_path = p_to where note_id = v_old;
  update cms.entries x set note_id = n.note_id, created = n.created,
         updated = (select max(v.at) from cms.revisions v where v.note_id = n.note_id)
  from cms.notes n where n.note_id = v_old and x.site = p_site and x.file_path = p_to;
end $$;

-- Change broadcasts (Realtime Broadcast from the database, event changed), so that open pages of the
-- website update themselves: cms.process_file notes each note whose file changed with what the
-- website showed of it before (cms.note_change, in the transaction's temporary table cms_changed); at the end of
-- the statement, after cms.rebuild, cms.broadcast sends the addresses before and after:
--   topic cms:<site key>        {"paths": [...], "bases": [...]}: only addresses anyone may read (a draft
--                               or members-only address is never named; one that was public until this
--                               change is); {"all": true} after cms.reprocess. Received by anyone.
--   topic cms-edit:<site key>   the same with every changed address, drafts included. Received by the
--                               site's editors.
-- Both are private channels (clients join with config: {private: true}): the policy "CMS: change
-- broadcasts" on realtime.messages lets them receive (cms.can_receive), and no policy lets anyone send,
-- so a client cannot broadcast on them.
-- bases: the content bases and public collections whose listings changed. More than 100 addresses: all.
-- Off while the setting live is off, and where Realtime is not installed (no realtime.send). Never raises.
create function cms.note_change(p_site text, p_file_id text, old cms.entries) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- cms.reprocess sends {"all": true} instead
  if current_setting('cms.reprocessing', true) = p_site then return; end if;
  if to_regclass('pg_temp.cms_changed') is null then
    create temporary table cms_changed (site text, file_id text, old_route text, old_public boolean, old_base text) on commit drop;
  end if;
  insert into pg_temp.cms_changed values (p_site, p_file_id, old.route,
    old.id is not null and old.route_ok and cms.entry_is_public(old),
    case when old.id is not null and old.area <> 'page' and old.route_base is not null then old.base end);
end $$;

-- the changes noted for a site (cms.note_change), taken out of the transaction's table cms_changed: file
-- id, its address before, whether that was public, its listing's base before
create function cms.take_changes(p_site text)
returns table (file_id text, old_route text, old_public boolean, old_base text)
language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('pg_temp.cms_changed') is null then return; end if;
  return query
    delete from pg_temp.cms_changed c where c.site = p_site
    returning c.file_id, c.old_route, coalesce(c.old_public, false), c.old_base;
end $$;

create function cms.broadcast(p_site text, p_all boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s cms.sites;
  v_public jsonb;
  v_edit jsonb;
  v_changes jsonb;
begin
  -- taken in every case, so that they do not pile up in the transaction
  v_changes := (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from cms.take_changes(p_site) t);
  select * into s from cms.sites where vault_id = p_site;
  if not found or to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null
     or not coalesce((cms.normalize_config(s.config) ->> 'live')::boolean, true) then
    return;
  end if;
  if p_all then
    v_public := '{"all": true}';
    v_edit := v_public;
  else
    with x as (
      select c.old_route as path, c.old_public as public, c.old_base as base
      from jsonb_to_recordset(v_changes) c(file_id text, old_route text, old_public boolean, old_base text)
      where c.old_route is not null
      union all
      select e.route, e.route_ok and cms.entry_is_public(e),
             case when e.area <> 'page' and e.route_base is not null then e.base end
      from jsonb_to_recordset(v_changes) c(file_id text, old_route text, old_public boolean, old_base text)
      join cms.entries e on e.file_id = c.file_id and e.site = p_site
      where e.route is not null
    ), y as (
      select jsonb_build_object('paths', coalesce(jsonb_agg(distinct x.path) filter (where x.public), '[]'),
                                'bases', coalesce(jsonb_agg(distinct x.base) filter (where x.public and x.base is not null), '[]')) as pub,
             jsonb_build_object('paths', coalesce(jsonb_agg(distinct x.path), '[]'),
                                'bases', coalesce(jsonb_agg(distinct x.base) filter (where x.base is not null), '[]')) as edit
      from x
    )
    select case when jsonb_array_length(y.pub -> 'paths') > 100 then '{"all": true}'
                when jsonb_array_length(y.pub -> 'paths') + jsonb_array_length(y.pub -> 'bases') > 0 then y.pub end,
           case when jsonb_array_length(y.edit -> 'paths') > 100 then '{"all": true}'
                when jsonb_array_length(y.edit -> 'paths') + jsonb_array_length(y.edit -> 'bases') > 0 then y.edit end
    into v_public, v_edit from y;
  end if;
  if v_public is not null then
    execute 'select realtime.send($1, $2, $3, $4)' using v_public, 'changed', 'cms:' || s.key, true;
  end if;
  if v_edit is not null then
    execute 'select realtime.send($1, $2, $3, $4)' using v_edit, 'changed', 'cms-edit:' || s.key, true;
  end if;
exception when others then
  -- a broadcast is a courtesy to open pages: nothing of the sync may fail for it
  null;
end $$;

-- may the caller receive the messages of this Realtime topic? cms:<site key>: anyone; cms-edit:<site key>:
-- the site's editors (cms.can_edit). Asked by the policy "CMS: change broadcasts" on realtime.messages.
create function cms.can_receive(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (starts_with(p_topic, 'cms:') and exists (select 1 from cms.sites s where s.key = substr(p_topic, 5)))
    or (starts_with(p_topic, 'cms-edit:')
        and exists (select 1 from cms.sites s where s.key = substr(p_topic, 10) and cms.can_edit(s.vault_id))), false);
$$;

create function cms.process_file(f public.vault_files) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s        cms.sites;
  c        jsonb;     -- the site's settings, normalised
  loc      record;
  item     jsonb;     -- the content base or collection of the note
  v_links  jsonb := '[]';
  v_media  boolean := false;
  v_route  text;
  v_nested boolean;
  v_data   jsonb := '{}';
  v_cfg    jsonb;
  p        record;
  old      cms.entries;
  e        cms.entries;
  fm       jsonb;
  v_slug   text;
  v_title  text;
  v_body   text;
  v_plain  text;
  v_words  integer;
  v_desc   text;
  v_access text;
  v_ext    text;
  v_moved  text;
begin
  select * into s from cms.sites where vault_id = f.vault_id;
  if not found then return; end if;
  -- one writer per site: taken at the first write of a transaction, so the writes of two syncs that run at
  -- once cannot lock each other's rows before cms.rebuild (which takes the same lock) runs (deadlock)
  perform pg_advisory_xact_lock(hashtext('cms.rebuild:' || f.vault_id));

  -- the plugin's settings: when they change, the whole site is processed again (cms.on_vault_statement)
  if cms.is_settings_path(f.path) then
    v_cfg := cms.read_config(s.vault_id);
    if v_cfg is distinct from s.config then
      update cms.sites set config = v_cfg where vault_id = s.vault_id;
      perform set_config('cms.full', coalesce(current_setting('cms.full', true), '') || s.vault_id || E'\n', true);
    end if;
    return;
  end if;
  -- the plugin's log files: rows of cms.logs, never entries
  if cms.is_log_path(f.path) then
    perform cms.ingest_log(s, f);
    return;
  end if;

  delete from cms.issues where file_id = f.id and scope = 'note';
  select * into old from cms.entries where file_id = f.id;

  if coalesce(f.deleted, false)
     or coalesce(f.platform, 'all') <> 'all'
     or f.user_id is distinct from s.user_id
     or cms.is_conflict_copy(f.path)
     or f.path ~ '^\.[^/]*/'                  -- .obsidian, .trash and other hidden folders
  then
    delete from cms.files where file_id = f.id;
    if old.id is not null then
      -- a rename in SupaBase Jump: the new file (same content) arrives first, then this tombstone.
      -- The new note inherits the old addresses, so they redirect to it, and the old note's id, history
      -- and shares. Without a new file it was deleted, and its history with it.
      select x.file_path into v_moved from cms.entries x
      where x.site = s.vault_id and x.content_hash = old.content_hash and x.file_id <> f.id
      order by x.synced_at desc, x.id desc limit 1;
      if v_moved is not null then
        update cms.route_history h set file_path = v_moved
        where h.site = s.vault_id and h.file_path = old.file_path;
        perform cms.move_note(s.vault_id, old.file_path, v_moved);
      else
        delete from cms.notes where site = s.vault_id and file_path = old.file_path;
      end if;
      delete from cms.entries where file_id = f.id;
      perform cms.note_change(s.vault_id, f.id, old);
    end if;
    return;
  end if;

  v_ext := lower(coalesce(substring(f.path from '\.([^./]+)$'), ''));
  insert into cms.files as x (file_id, site, site_key, owner, path, name, link_name, ext, is_note,
                              storage_path, bytes, mime, kind, created)
  select f.id, s.vault_id, s.key, s.user_id, f.path, regexp_replace(f.path, '^.*/', ''),
         lower(case when v_ext = 'md' then cms.base_name(f.path) else regexp_replace(f.path, '^.*/', '') end),
         v_ext, v_ext = 'md', f.storage_path, f.size, t.mime, case when v_ext = 'md' then null else coalesce(t.kind, 'other') end,
         to_timestamp(f.ctime / 1000.0)
  from (select 1) one left join cms.media_types t on t.ext = v_ext
  on conflict (file_id) do update set
    site_key = excluded.site_key, owner = excluded.owner, path = excluded.path, name = excluded.name,
    link_name = excluded.link_name, ext = excluded.ext, is_note = excluded.is_note,
    storage_path = excluded.storage_path, bytes = excluded.bytes, mime = excluded.mime,
    kind = excluded.kind, created = excluded.created;

  -- which note of the CMS it is, by the settings (none: no note of the CMS)
  c := cms.normalize_config(s.config);
  select * into loc from cms.locate(c, f.path);
  if loc.area is null or coalesce(f.is_binary, false) then
    delete from cms.entries where file_id = f.id;
    if old.id is not null then perform cms.note_change(s.vault_id, f.id, old); end if;
    return;
  end if;
  if loc.area = 'page' then
    v_route := '';
    v_nested := true;
    v_links := c #> '{pages,properties}';
  elsif loc.area = 'content' then
    select x into item from jsonb_array_elements(c #> '{content,bases}') x where x ->> 'name' = loc.name limit 1;
    v_route := item ->> 'route';
    v_nested := true;
    v_links := item -> 'properties';
  else
    select x into item from jsonb_array_elements(c #> '{collections,items}') x where x ->> 'name' = loc.name limit 1;
    v_media := item ->> 'kind' = 'media';
    v_route := case when (item ->> 'public')::boolean and not v_media then item ->> 'route' end;
    v_nested := (item ->> 'nested')::boolean;
  end if;

  fm := case when jsonb_typeof(f.frontmatter) = 'object' then f.frontmatter else '{}'::jsonb end;

  v_title := nullif(btrim(fm ->> 'title'), '');
  if v_title is null then
    if not v_media then
      perform cms.add_issue(s, f.id, f.path, 'note', 'missing-title', 'title is missing; the file name is used.');
    end if;
    v_title := cms.base_name(f.path);
  end if;

  v_slug := nullif(btrim(fm ->> 'slug'), '');
  if v_slug is not null and cms.slugify(v_slug) <> v_slug then
    perform cms.add_issue(s, f.id, f.path, 'note', 'bad-slug', 'slug may only contain a-z, 0-9 and single hyphens; it was normalised.');
  end if;
  v_slug := cms.slugify(coalesce(v_slug, cms.base_name(f.path)));
  if v_slug = '' then
    perform cms.add_issue(s, f.id, f.path, 'note', 'bad-slug', 'No slug can be made from the file name; set the slug property.');
    delete from cms.entries where file_id = f.id;
    if old.id is not null then perform cms.note_change(s.vault_id, f.id, old); end if;
    return;
  end if;

  -- as validateNote in src/core/schema/validate.ts: chapter navigation needs the feature Multipage content
  if not v_media and not cms.j_bool(c #> '{features,multipage}', false) then
    perform cms.add_issue(s, f.id, f.path, 'note', 'multipage-off',
                          format('%s needs the feature Multipage content (Settings → Other features); it is ignored.', k))
    from unnest(array['next', 'prev', 'same']) k
    where exists (select 1 from cms.prop_values(fm, k) v where btrim(v.value) <> '');
  end if;

  if cms.is_bad_date(fm ->> 'date') then
    perform cms.add_issue(s, f.id, f.path, 'note', 'bad-date', 'date is not a date (YYYY-MM-DD, optionally with a time).');
  end if;
  if cms.is_bad_date(fm ->> 'expires') then
    perform cms.add_issue(s, f.id, f.path, 'note', 'bad-date', 'expires is not a date (YYYY-MM-DD, optionally with a time).');
  end if;
  -- access: public (default) or members; anything else is reported and read as members, so a typo
  -- never publishes a note. Mirrors validateNote (src/core/schema/validate.ts). Media notes have none.
  v_access := coalesce(nullif(btrim(cms.unquote(fm ->> 'access')), ''), 'public');
  if v_media then
    v_access := 'public';
  elsif v_access not in ('public', 'members') then
    perform cms.add_issue(s, f.id, f.path, 'note', 'bad-value', 'access must be public or members; the note is treated as members only.');
    v_access := 'members';
  end if;
  if loc.area = 'content' and nullif(btrim(fm ->> 'date'), '') is null then
    perform cms.add_issue(s, f.id, f.path, 'note', 'missing-date', 'A content note needs a date to be published.');
  end if;
  if loc.area in ('page', 'content') then
    if length(coalesce(nullif(btrim(fm ->> 'metaTitle'), ''), v_title)) > 60 then
      perform cms.add_issue(s, f.id, f.path, 'note', 'title-length', 'The title is longer than 60 characters; set a shorter metaTitle.');
    end if;
    v_desc := nullif(btrim(fm ->> 'description'), '');
    if v_desc is null then
      perform cms.add_issue(s, f.id, f.path, 'note', 'missing-description', 'description is missing.');
    elsif length(v_desc) not between 50 and 160 then
      perform cms.add_issue(s, f.id, f.path, 'note', 'description-length', 'description should have 50–160 characters.');
    end if;
  end if;

  -- data: the collection's typed properties; nothing else of the frontmatter is kept
  if loc.area = 'collection' then
    if v_media then
      v_data := jsonb_strip_nulls(jsonb_build_object('file', fm -> 'file', 'alt', fm -> 'alt', 'caption', fm -> 'caption',
                                                     'credit', fm -> 'credit', 'width', fm -> 'width', 'height', fm -> 'height'));
    end if;
    for p in select x ->> 'name' as name, x ->> 'type' as type from jsonb_array_elements(item -> 'properties') x loop
      continue when not fm ? p.name;
      if cms.value_fits(p.type, fm -> p.name) then
        if cms.typed_value(p.type, fm -> p.name) is not null then
          v_data := v_data || jsonb_build_object(p.name, cms.typed_value(p.type, fm -> p.name));
        end if;
      else
        perform cms.add_issue(s, f.id, f.path, 'note', 'bad-value',
          format('%s should be %s; the value was left out.', p.name, cms.type_label(p.type)));
      end if;
    end loop;
  end if;

  v_body := cms.body(f.content);
  v_plain := btrim(cms.strip_code(v_body));
  v_words := coalesce(array_length(regexp_split_to_array(nullif(v_plain, ''), '\s+'), 1), 0);

  insert into cms.entries as x
    (site, site_key, owner, file_id, file_path, area, base, media, route_base, nested, post_folder, lang, slug, title, meta_title,
     description, excerpt, date, updated, expires, draft, access, featured, noindex, canonical, sort_order, tags, aliases,
     cover_alt, banner_alt, icon, body, data, word_count, reading_time, content_hash, created, synced_at)
  values
    (s.vault_id, s.key, s.user_id, f.id, f.path, loc.area, loc.name, v_media, v_route, coalesce(v_nested, false),
     -- the multipage post's folder as a vault path: the base folder, then loc.post
     case when loc.post is not null then left(f.path, length(f.path) - length(loc.rel)) || loc.post end,
     nullif(lower(btrim(fm ->> 'lang')), ''), v_slug, v_title,
     nullif(btrim(fm ->> 'metaTitle'), ''), nullif(btrim(fm ->> 'description'), ''),
     coalesce(nullif(btrim(fm ->> 'excerpt'), ''), cms.excerpt(v_body)),
     cms.to_date(fm ->> 'date'), null, cms.to_date(fm ->> 'expires'),
     -- pages and content are drafts unless they say `draft: false`; collection entries are live unless `draft: true`
     coalesce(lower(fm ->> 'draft'), case when loc.area = 'collection' then 'false' else 'true' end) in ('true', 'yes'),
     v_access,
     coalesce(lower(fm ->> 'featured'), 'false') in ('true', 'yes'),
     coalesce(lower(fm ->> 'noindex'), 'false') in ('true', 'yes'),
     nullif(cms.unquote(fm ->> 'canonical'), ''),
     case when btrim(fm ->> 'order') ~ '^-?\d+(\.\d+)?$' then btrim(fm ->> 'order')::numeric end,
     coalesce((select array_agg(u) from (select nullif(btrim(cms.unquote(t), ' #'), '') as u from unnest(f.tags) t) y where u is not null), '{}'),
     coalesce((select array_agg(value order by n) from cms.prop_values(fm, 'aliases')), '{}'),
     nullif(btrim(fm ->> 'coverAlt'), ''), nullif(btrim(fm ->> 'bannerAlt'), ''),
     (select value from cms.prop_values(fm, 'icon') where n = 1 and not cms.icon_is_link(value)),
     v_body, v_data,
     v_words, case when v_words = 0 then 0 else ceil(v_words / 200.0)::integer end,
     md5(coalesce(f.content, '')), null, now())
  on conflict (file_id) do update set
    site_key = excluded.site_key, owner = excluded.owner, file_path = excluded.file_path, area = excluded.area,
    base = excluded.base, media = excluded.media, route_base = excluded.route_base, nested = excluded.nested,
    post_folder = excluded.post_folder,
    lang = excluded.lang, slug = excluded.slug, title = excluded.title, meta_title = excluded.meta_title,
    description = excluded.description, excerpt = excluded.excerpt, date = excluded.date,
    updated = excluded.updated, expires = excluded.expires, draft = excluded.draft, access = excluded.access,
    featured = excluded.featured, noindex = excluded.noindex, canonical = excluded.canonical,
    sort_order = excluded.sort_order, tags = excluded.tags, aliases = excluded.aliases,
    cover_alt = excluded.cover_alt, banner_alt = excluded.banner_alt, icon = excluded.icon,
    body = excluded.body, data = excluded.data, word_count = excluded.word_count,
    reading_time = excluded.reading_time, content_hash = excluded.content_hash,
    created = excluded.created, synced_at = excluded.synced_at
  returning * into e;
  -- created and updated come from the note's history, not from properties
  perform cms.note_history(s, f, e);

  delete from cms.refs where file_id = f.id;
  perform cms.add_refs(s, e, fm, v_links, cms.j_bool(c #> '{features,multipage}', false));
  -- a new note, or its file changed (text or properties) or moved: the website hears of it (cms.broadcast)
  if old.id is null or old.content_hash is distinct from e.content_hash or old.file_path is distinct from e.file_path then
    perform cms.note_change(s.vault_id, f.id, old);
  end if;
exception when others then
  begin
    insert into cms.issues (site, owner, file_id, path, scope, code, message)
    values (s.vault_id, s.user_id, f.id, f.path, 'note', 'error', sqlerrm);
  exception when others then
    null;
  end;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Processing, part 2: what needs the whole site. The site and menus of the settings are written
-- out, links are resolved, addresses and the order of pages computed, old addresses remembered and
-- the issues across notes found. Runs once at the end of every statement that changed a site's
-- files, and never fails either.
-- ---------------------------------------------------------------------------------------------

-- Where a link leads, by Obsidian's rules: the exact path (from the vault root, or relative to the
-- note's folder, for every kind of link), else among files of that name the one in the note's folder, else the
-- shortest path. The one resolver for links in notes (cms.refs) and in the settings (cms.config_links).
create function cms.resolve_link(p_site text, p_path text, p_rel text, p_name text, p_folder text,
  out file_id text, out status text)
language sql stable set search_path = '' as $$
  select c.file_id,
         case when c.file_id is null then 'broken'
              when c.n > 1 and not c.exact and not c.same_folder then 'ambiguous'
              else 'ok' end
  from (select 1) one
  left join lateral (
    select f.file_id,
           lower(f.path) in (p_path, p_path || '.md', p_rel, p_rel || '.md') as exact,
           cms.folder(f.path) = p_folder as same_folder,
           count(*) over () as n
    from cms.files f
    where p_name is not null and f.site = p_site and f.link_name = p_name
      and (strpos(p_path, '/') = 0
           or lower(f.path) in (p_path, p_path || '.md', p_rel, p_rel || '.md')
           or lower(f.path) like '%/' || p_path or lower(f.path) like '%/' || p_path || '.md')
    order by 2 desc, 3 desc, length(f.path), f.path
    limit 1
  ) c on true;
$$;

create function cms.rebuild(p_site text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s cms.sites;
  c jsonb;
  v_main text;
  v_pages text;
  v_settings_id text;
  v_settings_path text;
begin
  select * into s from cms.sites where vault_id = p_site;
  if not found then return; end if;
  perform pg_advisory_xact_lock(hashtext('cms.rebuild:' || p_site));
  delete from cms.issues where site = p_site and scope = 'site';
  c := cms.normalize_config(s.config);
  v_main := coalesce(c #>> '{site,languages,0,code}', 'en');
  v_pages := coalesce(c #>> '{pages,folder}', '');
  select f.id, f.path into v_settings_id, v_settings_path from public.vault_files f
  where f.vault_id = p_site and cms.is_settings_path(f.path) and not coalesce(f.deleted, false)
  order by coalesce(f.platform, 'all') = 'all' desc, f.updated_at desc nulls last, f.path limit 1;

  -- 0. the settings: the site per language, the menus and their extra items, the site's icon and cover
  delete from cms.site_info where site = p_site;
  delete from cms.menus where site = p_site;
  delete from cms.config_links where site = p_site;
  delete from cms.listings where site = p_site;
  if c is null then
    insert into cms.issues (site, owner, file_id, path, scope, code, message)
    values (s.vault_id, s.user_id, coalesce(v_settings_id, ''), coalesce(v_settings_path, ''), 'site', 'no-settings',
      case when v_settings_path is null
        then 'The CMS settings are not in the database, so no note is processed. In SupaBase Jump, switch on "Sync settings, themes and plugins" and let it sync.'
        else 'The CMS settings file is not valid JSON, so no note is processed. Change a setting of the plugin to save it again, and let SupaBase Jump sync it.' end);
  else
    -- one row per language of site.languages, in their order; an empty title or description is the main language's
    insert into cms.site_info (site, site_key, owner, lang, name, position, main, prefix, title, description, url, links, favicon, cover_alt,
                               logo_name, logo_alt, logo_wordmark, theme_css, show_titles, hide_reference, live)
    select s.vault_id, s.key, s.user_id, l.x ->> 'code', nullif(btrim(l.x ->> 'name'), ''), l.o::int, l.o = 1,
           cms.lang_prefix(c, l.x ->> 'code'),
           coalesce(nullif(l.x ->> 'title', ''), nullif(m.x ->> 'title', '')),
           coalesce(nullif(l.x ->> 'description', ''), nullif(m.x ->> 'description', '')),
           nullif(btrim(c #>> '{site,url}'), ''), c #> '{site,links}',
           case when not cms.icon_is_link(c #>> '{site,favicon}') then nullif(btrim(c #>> '{site,favicon}'), '') end,
           nullif(btrim(c #>> '{site,coverAlt}'), ''),
           nullif(btrim(c #>> '{site,logo,name}'), ''), nullif(btrim(c #>> '{site,logo,alt}'), ''),
           coalesce((c #>> '{site,logo,wordmark}')::boolean, false),
           -- the theme without its font files' keys: they follow once the links are resolved (step 1)
           cms.theme_css(c -> 'theme'), coalesce((c #>> '{pages,showTitles}')::boolean, false),
           coalesce((select (fm.menu ->> 'hideReference')::boolean from jsonb_array_elements(c -> 'menus') fm(menu)
                     where fm.menu ->> 'key' = 'footer' limit 1), false),
           coalesce((c ->> 'live')::boolean, true)
    from jsonb_array_elements(c #> '{site,languages}') with ordinality l(x, o)
    left join lateral (select y.x from jsonb_array_elements(c #> '{site,languages}') y(x)
                       where y.x ->> 'code' = v_main limit 1) m on true
    on conflict (site, lang) do nothing;

    -- the favicon (an image; an emoji or icon name is in site_info), the logo's file, the dark logo's and the cover
    insert into cms.config_links (site, site_key, owner, kind, position, label, target, heading, url)
    select s.vault_id, s.key, s.user_id, k.kind, 1, x.label, x.target, x.heading, x.url
    from (values ('favicon', c #>> '{site,favicon}'), ('logo', c #>> '{site,logo,path}'), ('logo_dark', c #>> '{site,logoDark}'),
                 ('cover', c #>> '{site,cover}')) k(kind, v)
    cross join lateral cms.parse_link(k.v) x
    where (x.target is not null or x.url is not null) and (k.kind <> 'favicon' or cms.icon_is_link(k.v));

    -- the files of the custom fonts, while they are on (a vault path of a font file, as normalised; an
    -- address is in the theme). Only a resolved file with a font's extension is readable (is_readable_file).
    insert into cms.config_links (site, site_key, owner, kind, position, label, target, heading)
    select s.vault_id, s.key, s.user_id, 'font', f.o::int, f.font ->> 'name', pl.target, pl.heading
    from jsonb_array_elements(case when coalesce((c #>> '{theme,customFonts,enabled}')::boolean, false)
                                   then c #> '{theme,customFonts,fonts}' else '[]' end) with ordinality f(font, o)
    cross join lateral cms.parse_link(f.font ->> 'file') pl
    where f.font ->> 'source' = 'file' and pl.target is not null;

    -- each language's home page (a note; a URL is ignored)
    insert into cms.config_links (site, site_key, owner, kind, lang, position, target, heading)
    select s.vault_id, s.key, s.user_id, 'home', l.x ->> 'code', l.o::int, x.target, x.heading
    from jsonb_array_elements(c #> '{site,languages}') with ordinality l(x, o)
    cross join lateral cms.parse_link(l.x ->> 'home') x
    where x.target is not null;

    insert into cms.listings (site, site_key, owner, area, base, route, names)
    select s.vault_id, s.key, s.user_id, 'content', y ->> 'name', y ->> 'route', y -> 'names'
    from jsonb_array_elements(c #> '{content,bases}') y where y ->> 'route' <> ''
    union all
    select s.vault_id, s.key, s.user_id, 'collection', y ->> 'name', y ->> 'route', y -> 'names'
    from jsonb_array_elements(c #> '{collections,items}') y
    where (y ->> 'public')::boolean and y ->> 'kind' = 'entries' and y ->> 'route' <> ''
    on conflict do nothing;

    insert into cms.menus (site, site_key, owner, menu_no, key, orientation)
    select s.vault_id, s.key, s.user_id, m.o, m.x ->> 'key', coalesce(m.x ->> 'orientation', 'middle')
    from jsonb_array_elements(c -> 'menus') with ordinality m(x, o);

    -- the Sign in item of each menu while it is shown (a hidden one gives no row): no target; its label
    -- is always 'Sign in' (cms_menus.label is never null; a website shows its own words there)
    insert into cms.config_links (site, site_key, owner, kind, menu_no, menu, lang, position, item, label)
    select s.vault_id, s.key, s.user_id, 'menu', m.o, m.x ->> 'key', '', i.o::int, 'sign-in', 'Sign in'
    from jsonb_array_elements(c -> 'menus') with ordinality m(x, o)
    cross join lateral jsonb_array_elements(m.x -> 'items') with ordinality i(x, o)
    where i.x ->> 'target' = '@sign-in' and not coalesce((i.x ->> 'hidden')::boolean, false);

    -- the other items and sub-items of the menus, in list order. A target is a content base (its name: the
    -- base's listing), a public collection (its name: its listing; a collection that is not public is
    -- left out), a URL or a note (vault path, wikilink or name; resolved below). An item without a
    -- target is left out, and so are its sub-items. A sub-item has its item's language.
    with entries as (
      select m.o as menu_no, m.x ->> 'key' as menu, i.x ->> 'lang' as lang, i.o::int as position, null::int as sub,
             i.x ->> 'label' as label, i.x ->> 'target' as target
      from jsonb_array_elements(c -> 'menus') with ordinality m(x, o)
      cross join lateral jsonb_array_elements(m.x -> 'items') with ordinality i(x, o)
      union all
      select m.o, m.x ->> 'key', i.x ->> 'lang', i.o::int, si.o::int, si.x ->> 'label', si.x ->> 'target'
      from jsonb_array_elements(c -> 'menus') with ordinality m(x, o)
      cross join lateral jsonb_array_elements(m.x -> 'items') with ordinality i(x, o)
      cross join lateral jsonb_array_elements(cms.j_list(i.x -> 'items')) with ordinality si(x, o)
      where nullif(btrim(i.x ->> 'target'), '') is not null and i.x ->> 'target' <> '@sign-in'
    )
    insert into cms.config_links (site, site_key, owner, kind, menu_no, menu, lang, position, sub, listing,
                                  label, target, heading, url)
    select s.vault_id, s.key, s.user_id, 'menu', i.menu_no, i.menu, i.lang, i.position, i.sub,
           coalesce(b.route, col.route),
           -- a listing without a label gets its title in the menu's language (public.cms_menus)
           coalesce(nullif(btrim(i.label), ''), case when b.name is null and col.name is null then coalesce(l.label, l.url) end),
           case when b.name is null and col.name is null then l.target end,
           case when b.name is null and col.name is null then l.heading end,
           case when b.name is null and col.name is null then l.url end
    from entries i
    left join lateral (select y ->> 'name' as name, y ->> 'route' as route from jsonb_array_elements(c #> '{content,bases}') y
                       where y ->> 'name' = btrim(i.target) limit 1) b on true
    left join lateral (select y ->> 'name' as name, y ->> 'route' as route, (y ->> 'public')::boolean and y ->> 'kind' = 'entries' as public
                       from jsonb_array_elements(c #> '{collections,items}') y
                       where b.name is null and y ->> 'name' = btrim(i.target) limit 1) col on true
    left join lateral cms.parse_link(i.target) l on true
    where nullif(btrim(i.target), '') is not null and i.target <> '@sign-in'
      and (col.name is null or col.public)
      and (b.name is not null or col.name is not null or l.target is not null or l.url is not null);

    update cms.config_links set
      t_path = lower(cms.normalize_path(target)),
      t_name = lower(regexp_replace(regexp_replace(cms.normalize_path(target), '^.*/', ''), '\.md$', '', 'i'))
    where site = p_site and target is not null;
  end if;

  -- 1. links, by Obsidian's rules (cms.resolve_link); links in the settings from the vault root
  update cms.refs r set target_file = x.file_id, status = x.status
  from (
    select r2.id, l.file_id, case when r2.url is not null then 'external' else l.status end as status
    from cms.refs r2
    join cms.entries e on e.file_id = r2.file_id
    cross join lateral cms.resolve_link(r2.site, r2.t_path, r2.t_rel, r2.t_name, cms.folder(e.file_path)) l
    where r2.site = p_site
  ) x
  where r.id = x.id;
  update cms.config_links k set target_file = x.file_id, status = x.status
  from (
    select k2.id, l.file_id,
           case when k2.url is not null then 'external' when k2.target is null then null else l.status end as status
    from cms.config_links k2
    cross join lateral cms.resolve_link(k2.site, k2.t_path, k2.t_path, k2.t_name, '') l
    where k2.site = p_site
  ) x
  where k.id = x.id;
  -- the theme again, now with the Storage keys of the custom fonts' files (by font name)
  if c is not null then
    update cms.site_info set theme_css = cms.theme_css(c -> 'theme', coalesce((
      select jsonb_object_agg(k.label, f.storage_path) from cms.config_links k
      join cms.files f on f.file_id = k.target_file and not f.is_note and f.storage_path is not null
                       and f.ext in ('woff2', 'woff', 'ttf', 'otf')
      where k.site = p_site and k.kind = 'font' and k.status in ('ok', 'ambiguous')), '{}'))
    where site = p_site;
  end if;

  -- 2. parents, neighbours and translations from the first link of up, prev, next, translationOf
  update cms.entries e set
    parent_id = l.up, prev_id = l.prev, next_id = l.next,
    translation_group = coalesce(l.tr, e.id)
  from (
    select x.id,
           max(t.id) filter (where r.kind = 'up') as up,
           max(t.id) filter (where r.kind = 'prev') as prev,
           max(t.id) filter (where r.kind = 'next') as next,
           max(t.id) filter (where r.kind = 'translationOf') as tr
    from cms.entries x
    left join cms.refs r on r.file_id = x.file_id and r.position = 1
                        and r.kind in ('up', 'prev', 'next', 'translationOf') and r.status in ('ok', 'ambiguous')
    left join cms.entries t on t.file_id = r.target_file and t.id <> x.id
    where x.site = p_site
    group by x.id
  ) l
  where e.id = l.id;
  -- multipage posts: a folder below a base folder with a note named like it (posts/P/P.md, a folder
  -- note) is one post, and that note its start page. Every other note in the folder hangs below the
  -- folder note of the nearest folder above it that has one (a subfolder with a folder note is a
  -- section); a folder note below the one of the folder above. up does not count for content.
  update cms.entries e set parent_id = null, post_id = null where e.site = p_site and e.area = 'content';
  update cms.entries e set post_id = sp.id
  from cms.entries sp
  where e.site = p_site and e.area = 'content' and e.post_folder is not null
    and sp.site = p_site and sp.area = 'content' and sp.base = e.base and sp.post_folder = e.post_folder
    and cms.folder(sp.file_path) = sp.post_folder and cms.is_folder_note(sp.file_path);
  update cms.entries e set parent_id = (
    select p.id from cms.entries p
    where p.site = e.site and p.area = 'content' and p.base = e.base and p.post_folder = e.post_folder
      and p.id <> e.id and cms.is_folder_note(p.file_path)
      and starts_with(case when cms.is_folder_note(e.file_path) then cms.folder(cms.folder(e.file_path))
                           else cms.folder(e.file_path) end || '/', cms.folder(p.file_path) || '/')
    order by length(cms.folder(p.file_path)) desc, p.id limit 1)
  where e.site = p_site and e.area = 'content' and e.post_id is not null and e.post_id <> e.id;
  -- pages without up: below the folder note of the nearest folder above them (in the pages folder) that
  -- has one
  update cms.entries e set parent_id = (
    select p.id from cms.entries p
    where p.site = e.site and p.area = 'page' and p.id <> e.id and cms.is_folder_note(p.file_path)
      and starts_with(cms.folder(p.file_path), case when v_pages = '' then '' else v_pages || '/' end)
      and starts_with(case when cms.is_folder_note(e.file_path) then cms.folder(cms.folder(e.file_path))
                           else cms.folder(e.file_path) end || '/', cms.folder(p.file_path) || '/')
    order by length(cms.folder(p.file_path)) desc, p.id limit 1)
  where e.site = p_site and e.area = 'page'
    and not exists (select 1 from cms.refs r where r.file_id = e.file_id and r.kind = 'up');

  -- implied edges: A next B means B prev A, and the other way round
  update cms.entries e set prev_id = p.id
  from cms.entries p where e.site = p_site and e.prev_id is null and p.next_id = e.id;
  update cms.entries e set next_id = n.id
  from cms.entries n where e.site = p_site and e.next_id is null and n.prev_id = e.id;

  -- 3. languages: notes without lang are in the main language of the settings
  update cms.entries e set locale = coalesce(e.lang, v_main) where e.site = p_site;

  -- 4. addresses: /<slug> for pages, /<route>/<slug> for content and public collections; entries
  -- nest below their parent of the same base (pages: up or folder notes, content: the folders of a
  -- multipage post, nested collections: up); a language's home page (site.languages[].home, a page in
  -- that language) has the language's own address; a language's prefix comes first (cms.lang_prefix).
  -- A note in a post folder without a start page has none.
  update cms.entries e set route = null, route_ok = false, depth = null where e.site = p_site;
  with recursive homes as (
    select h.id from cms.entries h
    join cms.config_links k on k.site = p_site and k.kind = 'home' and k.target_file = h.file_id and k.lang = h.locale
    where h.site = p_site and h.area = 'page'
  ), tree as (
    select e.id, e.area, e.base,
           case when e.id in (select id from homes) then coalesce(nullif(lp.p, ''), '/')
                else lp.p || case when e.route_base = '' then '' else '/' || e.route_base end || '/' || e.slug
           end as route,
           0 as depth,
           array[e.id] as seen
    from cms.entries e
    cross join lateral (select cms.lang_prefix(c, e.locale) as p) lp
    where e.site = p_site and e.route_base is not null
      and not (e.area = 'content' and e.post_folder is not null and e.post_id is null)
      and (e.id in (select id from homes)
           or not (e.nested and exists (select 1 from cms.entries p
                                        where p.id = e.parent_id and p.area = e.area and p.base = e.base)))
    union all
    select c.id, c.area, c.base,
           case when t.route = '/' then '' else t.route end || '/' || c.slug,
           t.depth + 1,
           t.seen || c.id
    from tree t join cms.entries c on c.parent_id = t.id and c.area = t.area and c.base = t.base and c.nested
    where c.id <> all (t.seen) and t.depth < 32 and c.id not in (select id from homes)
  )
  update cms.entries e set route = t.route, depth = t.depth
  from tree t where e.id = t.id;
  -- one address, one entry: published notes first, then the oldest file, then the one known longest
  update cms.entries e set route_ok = true
  from (
    select x.id, row_number() over (partition by x.route order by x.draft, x.created nulls last, x.id) as rank
    from cms.entries x where x.site = p_site and x.route is not null
  ) r
  where e.id = r.id and r.rank = 1;

  -- 5. order among siblings of a base: order property (none = 0), then next/prev chains, then title
  with recursive chain as (
    select e.id, e.title as head, 0 as idx, array[e.id] as seen
    from cms.entries e
    where e.site = p_site and not e.media
      and not exists (select 1 from cms.entries p
                      where p.id = e.prev_id and p.parent_id is not distinct from e.parent_id
                        and p.area = e.area and p.base = e.base)
    union all
    select n.id, c.head, c.idx + 1, c.seen || n.id
    from chain c
    join cms.entries cur on cur.id = c.id
    join cms.entries n on n.id = cur.next_id and n.parent_id is not distinct from cur.parent_id
                      and n.area = cur.area and n.base = cur.base
    where n.id <> all (c.seen) and c.idx < 1000
  ),
  ranked as (
    select e.id, row_number() over (
             partition by e.area, e.base, e.parent_id, e.locale
             order by coalesce(e.sort_order, 0), ch.head nulls last, ch.idx nulls last, e.title, e.file_path) as pos
    from cms.entries e
    left join (select distinct on (id) id, head, idx from chain order by id, idx) ch on ch.id = e.id
    where e.site = p_site and not e.media
  )
  update cms.entries e set position = r.pos from ranked r where e.id = r.id;

  -- 6. remember every address a published entry has, for redirects when it changes. Not while an
  -- entry that nests with an up link is not nested under it: files arrive (and are restored) one
  -- by one, and a child that comes before its parent is briefly at the top.
  insert into cms.route_history (site, route, file_path, last_seen)
  select e.site, e.route, e.file_path, now() from cms.entries e
  where e.site = p_site and e.route_ok and cms.entry_is_published(e)
    and (e.depth > 0 or not e.nested or e.area = 'content'
         or not exists (select 1 from cms.refs r where r.file_id = e.file_id and r.kind = 'up'))
  on conflict (site, route) do update set file_path = excluded.file_path, last_seen = excluded.last_seen;

  -- 7. issues across notes
  insert into cms.issues (site, owner, file_id, path, scope, code, message)
  select s.vault_id, s.user_id, e.file_id, e.file_path, 'site', i.code, i.message
  from cms.entries e
  cross join lateral (
    -- links that lead nowhere (a link property's value: see unknown-entry)
    select case when r.kind in ('cover', 'banner', 'ogImage', 'icon', 'file')
                  or (r.kind = 'embed' and r.target ~* '\.[a-z0-9]+$' and r.target !~* '\.md$')
                then 'missing-media' else 'broken-link' end as code,
           format('"%s" (%s) does not exist.', r.target, r.kind) as message
    from cms.refs r where r.file_id = e.file_id and r.status = 'broken' and r.kind <> 'relation'
    union all
    select 'ambiguous-link', format('"%s" (%s) matches several files; write its path.', r.target, coalesce(r.property, r.kind))
    from cms.refs r where r.file_id = e.file_id and r.status = 'ambiguous'
    -- image properties that point to a note
    union all
    select 'missing-media', format('%s "%s" is a note, not an attachment.', r.kind, r.target)
    from cms.refs r join cms.files f on f.file_id = r.target_file
    where r.file_id = e.file_id and r.kind in ('cover', 'banner', 'ogImage', 'icon', 'file') and f.is_note
    -- link properties: every value must be an entry of the property's collection
    union all
    select 'unknown-entry', format('%s "%s" is not an entry of the collection %s; it is left out.',
                                   r.property, coalesce(r.target, r.url), r.collection)
    from cms.refs r left join cms.entries t on t.file_id = r.target_file
    where r.file_id = e.file_id and r.kind = 'relation'
      and (t.id is null or t.area <> 'collection' or t.base is distinct from r.collection)
    -- images without alternative text (a media note's alt counts)
    union all
    select 'missing-alt', format('%s %s has no alternative text.', r.kind, coalesce(r.target, r.url))
    from cms.refs r left join cms.files f on f.file_id = r.target_file
    where r.file_id = e.file_id
      and ((r.kind = 'cover' and e.cover_alt is null and r.label is null)
           or (r.kind = 'banner' and e.banner_alt is null and r.label is null)
           or (r.kind = 'embed' and f.kind = 'image' and r.label is null))
      and (r.url is not null or f.kind = 'image')
      and not exists (select 1 from cms.refs mr join cms.entries m on m.file_id = mr.file_id
                      where mr.kind = 'file' and mr.target_file = r.target_file and m.media
                        and nullif(btrim(m.data ->> 'alt'), '') is not null)
    -- addresses
    union all
    select 'path-taken', format('Another note already has the address %s; change the slug.', e.route)
    where e.route is not null and not e.route_ok
    union all
    select 'up-cycle', 'up leads in a circle; the note has no address.'
    where e.route_base is not null and e.route is null and e.post_folder is null
    union all
    select 'missing-start-page', format('The post folder %s has no start page %s.md; the note has no address.',
                                        e.post_folder, regexp_replace(e.post_folder, '^.*/', ''))
    where e.post_folder is not null and e.post_id is null
  ) i
  where e.site = p_site;

  -- the links in the settings
  insert into cms.issues (site, owner, file_id, path, scope, code, message)
  select s.vault_id, s.user_id, coalesce(v_settings_id, ''), coalesce(v_settings_path, ''), 'site',
         case when k.status = 'ambiguous' then 'ambiguous-link' when k.kind in ('menu', 'home') then 'broken-link' else 'missing-media' end,
         case when k.kind = 'menu' then format('Menu %s, item %s: ', k.menu, k.position || coalesce('.' || k.sub, ''))
              when k.kind = 'home' then format('Home page (%s): ', k.lang)
              when k.kind = 'logo_dark' then 'Site dark logo: ' when k.kind = 'font' then format('Font %s: ', k.label)
              else format('Site %s: ', k.kind) end
         || case when k.status = 'ambiguous' then format('"%s" matches several files; write its path.', k.target)
                 else format('"%s" does not exist.', k.target) end
  from cms.config_links k where k.site = p_site and k.status in ('broken', 'ambiguous')
  union all
  select s.vault_id, s.user_id, coalesce(v_settings_id, ''), coalesce(v_settings_path, ''), 'site', 'missing-media',
         format('%s: "%s" is a note, not an attachment.',
                case k.kind when 'logo_dark' then 'Site dark logo' when 'font' then 'Font ' || k.label else 'Site ' || k.kind end, k.target)
  from cms.config_links k join cms.files f on f.file_id = k.target_file
  where k.site = p_site and k.kind in ('favicon', 'logo', 'logo_dark', 'cover', 'font') and f.is_note
  -- a home page must be a page in its language; the language then uses the main language's home page
  union all
  select s.vault_id, s.user_id, coalesce(v_settings_id, ''), coalesce(v_settings_path, ''), 'site', 'bad-home',
         format('Home page (%s): "%s" is not a page in %s; the main language''s home page is used.', k.lang, k.target, k.lang)
  from cms.config_links k left join cms.entries h on h.file_id = k.target_file
  where k.site = p_site and k.kind = 'home' and k.status in ('ok', 'ambiguous')
    and (h.id is null or h.area <> 'page' or h.locale is distinct from k.lang)
  -- the main language must have a home page
  union all
  select s.vault_id, s.user_id, coalesce(v_settings_id, ''), coalesce(v_settings_path, ''), 'site', 'missing-home',
         'The main language has no home page: set Website → Home page.'
  where c is not null and nullif(btrim(c #>> '{site,languages,0,home}'), '') is null;
exception when others then
  begin
    insert into cms.issues (site, owner, file_id, path, scope, code, message)
    values (s.vault_id, s.user_id, '', '', 'site', 'error', sqlerrm);
  exception when others then
    null;
  end;
end $$;

-- rebuild a site from its synced files and settings; returns the number of entries (media notes not counted)
create function cms.reprocess(p_vault_id text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  f public.vault_files;
  n integer;
begin
  update cms.sites set config = cms.read_config(p_vault_id) where vault_id = p_vault_id;
  delete from cms.entries where site = p_vault_id;
  delete from cms.files where site = p_vault_id;
  delete from cms.issues where site = p_vault_id;
  -- every note is new here: no change is noted one by one (cms.note_change), the broadcast says all
  perform set_config('cms.reprocessing', p_vault_id, true);
  for f in select * from public.vault_files where vault_id = p_vault_id order by path loop
    perform cms.process_file(f);
  end loop;
  perform set_config('cms.reprocessing', '', true);
  perform cms.rebuild(p_vault_id);
  perform cms.broadcast(p_vault_id, true);
  select count(*) into n from cms.entries where site = p_vault_id and not media;
  return n;
end $$;

-- make a synced vault a site (or change its key); returns the number of entries
create function cms.register_site(p_vault_id text, p_key text default null)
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
  insert into cms.sites (vault_id, user_id, key)
  values (p_vault_id, v_user, coalesce(nullif(cms.slugify(p_key), ''), cms.slugify(p_vault_id)))
  on conflict (vault_id) do update set
    user_id = excluded.user_id,
    key = case when p_key is null then cms.sites.key else excluded.key end;
  return cms.reprocess(p_vault_id);
end $$;

-- The reverse of register_site: forgets the site and everything derived from it (its rows in every cms
-- table go with it, on delete cascade). The synced files in public.vault_files stay. Used by
-- scripts/cleanup.sh for a development session's site. Never raises: an unknown vault id returns false.
-- ---------------------------------------------------------------------------------------------
-- Sharing drafts. The owner of a site (cms.can_edit) shares one note, by its address, or the whole
-- site (address null) with a signed-in user by e-mail, or with a link; anyone else is refused.
-- ---------------------------------------------------------------------------------------------

-- the site (vault id) of a public site key, if the caller may edit it; else an error
create function cms.owned_site(p_site text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v text;
begin
  select vault_id into v from cms.sites where key = p_site;
  if v is null or not cms.can_edit(v) then
    raise exception 'Only the owner of the site % may share its notes.', p_site using errcode = '42501';
  end if;
  return v;
end $$;

-- the note at an address of a site (null: the whole site); an error if no note has it
create function cms.note_at(p_vault text, p_path text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid;
begin
  if p_path is null then return null; end if;
  select note_id into v from cms.entries where site = p_vault and route = p_path and note_id is not null
  order by route_ok desc, id limit 1;
  if v is null then
    raise exception 'No note has the address %. Use the address the note has on the website.', p_path using errcode = 'P0002';
  end if;
  return v;
end $$;

-- share a note (p_path: its address) or the whole site (null) with a signed-in user; returns the share's id
create function public.cms_share(p_site text, p_path text, p_email text, p_expires_at timestamptz default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_site text := cms.owned_site(p_site);
  v_email text := nullif(lower(btrim(p_email)), '');
  v_id uuid;
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+$' then
    raise exception 'Give the e-mail address of the person to share with.' using errcode = '22023';
  end if;
  insert into cms.shares (site, note_id, email, expires_at)
  values (v_site, cms.note_at(v_site, p_path), v_email, p_expires_at)
  returning id into v_id;
  return v_id;
end $$;

-- share a note (p_path: its address) or the whole site (null) with a link; returns the link's token,
-- which is not stored and cannot be shown again
create function public.cms_share_link(p_site text, p_path text, p_expires_at timestamptz default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_site text := cms.owned_site(p_site);
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into cms.shares (site, note_id, token_hash, expires_at)
  values (v_site, cms.note_at(v_site, p_path), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), p_expires_at);
  return v_token;
end $$;

-- end a share; false if there is no such share
create function public.cms_unshare(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_site text;
begin
  select site into v_site from cms.shares where id = p_id;
  if v_site is null then return false; end if;
  perform cms.owned_site(cms.site_key(v_site));
  delete from cms.shares where id = p_id;
  return true;
end $$;

-- the shares of a site, newest first: path null for the whole site, link true for a share link
create function public.cms_shares(p_site text)
returns table (id uuid, path text, title text, email text, link boolean, created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_site text := cms.owned_site(p_site);
begin
  return query
    select sh.id, e.route, e.title, sh.email, sh.token_hash is not null, sh.created_at, sh.expires_at
    from cms.shares sh
    left join cms.entries e on e.site = sh.site and e.note_id = sh.note_id and sh.note_id is not null
    where sh.site = v_site
    order by sh.created_at desc, sh.id;
end $$;

-- What a share link shows, for anyone who has its token: {"kind": "entry", "site", "entry", "links"}
-- like cms_resolve, for the shared note (p_path is not needed) or, for a shared site, the note at
-- p_path; {"kind": "not-found"} for an unknown or expired token or an address outside the share.
-- Never raises. The attachments of a draft that nothing published uses stay private (the storage
-- policy has no token to check).
create function public.cms_shared(p_token text, p_path text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sh cms.shares;
  e cms.entries;
  v_row jsonb;
begin
  select * into sh from cms.shares
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and (expires_at is null or expires_at > now());
  if sh.id is null then return jsonb_build_object('kind', 'not-found'); end if;
  if sh.note_id is not null then
    select * into e from cms.entries where site = sh.site and note_id = sh.note_id order by id limit 1;
  else
    select * into e from cms.entries where site = sh.site and route = p_path and route_base is not null
    order by route_ok desc, id limit 1;
  end if;
  if e.id is null or e.route_base is null then return jsonb_build_object('kind', 'not-found'); end if;
  select to_jsonb(x) into v_row from public.cms_entries x
  where x.site = e.site_key and x.path is not distinct from e.route and x.slug = e.slug and x.area = e.area
    and x.base = e.base limit 1;
  if v_row is null then return jsonb_build_object('kind', 'not-found'); end if;
  return jsonb_build_object('kind', 'entry', 'site', e.site_key, 'lang', v_row ->> 'lang', 'entry', v_row,
    'links', (select coalesce(jsonb_agg(to_jsonb(l) order by l.position), '[]'::jsonb)
              from public.cms_links l where l.site = e.site_key and l.source = e.route));
exception when others then
  return jsonb_build_object('kind', 'not-found');
end $$;

revoke all on function public.cms_share(text, text, text, timestamptz), public.cms_share_link(text, text, timestamptz),
  public.cms_unshare(uuid), public.cms_shares(text), public.cms_shared(text, text) from public, anon, authenticated;
grant execute on function public.cms_share(text, text, text, timestamptz), public.cms_share_link(text, text, timestamptz),
  public.cms_unshare(uuid), public.cms_shares(text) to authenticated;
grant execute on function public.cms_shared(text, text) to anon, authenticated;

create function cms.unregister_site(p_vault_id text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from cms.sites where vault_id = p_vault_id;
  return found;
end $$;

-- per row: process the file and note its site; per statement: process the sites whose settings
-- changed again, and rebuild the other noted sites once
create function cms.on_vault_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_site text;
begin
  if tg_op = 'DELETE' then
    old.deleted := true;
    perform cms.process_file(old);
    v_site := old.vault_id;
  else
    perform cms.process_file(new);
    v_site := new.vault_id;
  end if;
  if exists (select 1 from cms.sites where vault_id = v_site) then
    perform set_config('cms.dirty', coalesce(current_setting('cms.dirty', true), '') || v_site || E'\n', true);
  end if;
  return null;
end $$;

create function cms.on_vault_statement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dirty text := coalesce(current_setting('cms.dirty', true), '');
  changed text := coalesce(current_setting('cms.full', true), '');
  v_site text;
begin
  if dirty = '' and changed = '' then return null; end if;
  perform set_config('cms.dirty', '', true);
  perform set_config('cms.full', '', true);
  for v_site in select distinct x from unnest(string_to_array(changed, E'\n')) x where x <> '' loop
    perform cms.reprocess(v_site);
  end loop;
  for v_site in select distinct x from unnest(string_to_array(dirty, E'\n')) x
                where x <> '' and x <> all (string_to_array(changed, E'\n')) loop
    perform cms.rebuild(v_site);
    perform cms.broadcast(v_site);
  end loop;
  perform set_config('cms.full', '', true);
  return null;
end $$;

create trigger cms_vault_files_sync
  after insert or update or delete on public.vault_files
  for each row execute function cms.on_vault_file();
create trigger cms_vault_files_rebuild
  after insert or update or delete on public.vault_files
  for each statement execute function cms.on_vault_statement();

-- ---------------------------------------------------------------------------------------------
-- Access. Functions are for the database owner, except the ones that policies and views call.
-- Everyone may read what is published for everyone; members (cms.is_member) also read what is
-- published for members; editors (cms.can_edit) also read drafts and issues.
-- ---------------------------------------------------------------------------------------------
revoke all on all functions in schema cms from public, anon, authenticated;
revoke all on all tables in schema cms from public, anon, authenticated;
grant execute on function cms.can_edit(text), cms.is_member(text), cms.can_read_draft(text, uuid), cms.entry_is_published(cms.entries),
  cms.entry_is_public(cms.entries), cms.entry_is_readable(cms.entries), cms.is_readable_file(text),
  cms.is_readable_object(text), cms.media_note_is_readable(text), cms.slugify(text) to anon, authenticated;
grant execute on function cms.site_key(text) to authenticated;

alter table cms.meta enable row level security;
alter table cms.sites enable row level security;
alter table cms.route_history enable row level security;
alter table cms.media_types enable row level security;
alter table cms.files enable row level security;
alter table cms.entries enable row level security;
alter table cms.refs enable row level security;
alter table cms.site_info enable row level security;
alter table cms.menus enable row level security;
alter table cms.listings enable row level security;
alter table cms.config_links enable row level security;
alter table cms.issues enable row level security;
alter table cms.logs enable row level security;
alter table cms.notes enable row level security;
alter table cms.revisions enable row level security;
alter table cms.shares enable row level security;

grant select on cms.entries, cms.files, cms.refs, cms.site_info, cms.menus, cms.listings, cms.config_links, cms.route_history to anon, authenticated;
grant select on cms.issues, cms.logs to authenticated;

create policy "Published entries are readable" on cms.entries for select to anon, authenticated
  using (cms.entry_is_readable(entries) or (media and cms.media_note_is_readable(file_id)));
create policy "Editors read every entry" on cms.entries for select to authenticated
  using (cms.can_edit(site));
create policy "Shared drafts are readable" on cms.entries for select to authenticated
  using (cms.can_read_draft(site, note_id));
create policy "Media of readable entries are readable" on cms.files for select to anon, authenticated
  using (not is_note and cms.is_readable_file(file_id));
create policy "Editors read every file" on cms.files for select to authenticated
  using (cms.can_edit(site));
create policy "Links of visible entries are visible" on cms.refs for select to anon, authenticated
  using (exists (select 1 from cms.entries e where e.file_id = refs.file_id));
create policy "The site is public" on cms.site_info for select to anon, authenticated
  using (true);
create policy "Menus are public" on cms.menus for select to anon, authenticated
  using (true);
create policy "Listings are public" on cms.listings for select to anon, authenticated
  using (true);
create policy "Menus and site links are public" on cms.config_links for select to anon, authenticated
  using (true);
drop policy if exists "Old addresses are public" on cms.route_history;
create policy "Old addresses are public" on cms.route_history for select to anon, authenticated
  using (true);
create policy "Editors read the issues" on cms.issues for select to authenticated
  using (cms.can_edit(site));
drop policy if exists "Editors read the logs" on cms.logs;
create policy "Editors read the logs" on cms.logs for select to authenticated
  using (cms.can_edit(site));
grant select on cms.notes, cms.revisions to authenticated;
drop policy if exists "Who may read a draft reads its note" on cms.notes;
create policy "Who may read a draft reads its note" on cms.notes for select to authenticated
  using (cms.can_read_draft(site, note_id));
drop policy if exists "Who may read a draft reads its history" on cms.revisions;
create policy "Who may read a draft reads its history" on cms.revisions for select to authenticated
  using (cms.can_read_draft(site, note_id));

-- The bucket stays private: an object is readable while content the caller may read uses it, and
-- by the site's editors (download: /storage/v1/object/authenticated/vault-attachments/<key>, resize:
-- /storage/v1/render/image/authenticated/vault-attachments/<key>?width=800, with the anon key).
do $$ begin
  if to_regclass('storage.objects') is not null then
    create policy "CMS: media of published content" on storage.objects for select to anon, authenticated
      using (bucket_id = 'vault-attachments' and cms.is_readable_object(name));
  end if;
end $$;

-- The change broadcasts (cms.broadcast) go to private topics: this policy lets anyone receive cms:<site key>
-- and the site's editors cms-edit:<site key> (cms.can_receive); no policy of ours lets anyone send. Our own
-- policy next to SupaBase Jump's (which stay untouched); where Realtime is not installed, none.
grant execute on function cms.can_receive(text) to anon, authenticated;
do $$ begin
  if to_regclass('realtime.messages') is not null and to_regprocedure('realtime.topic()') is not null then
    create policy "CMS: change broadcasts" on realtime.messages for select to anon, authenticated
      using (extension = 'broadcast' and cms.can_receive((select realtime.topic())));
  end if;
exception when others then
  raise warning 'osBase CMS: the change broadcasts are off, the policy on realtime.messages could not be made: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------------------------
-- The Data API. Addresses (path) are how entries refer to each other; media are storage keys.
-- ---------------------------------------------------------------------------------------------

-- the alternative text a media note gives a file (the first media note by path that the reader can see)
create function cms.media_alt(p_file_id text) returns text
language sql stable set search_path = '' as $$
  select nullif(btrim(me.data ->> 'alt'), '') from cms.refs mr
  join cms.entries me on me.file_id = mr.file_id and me.media
  where mr.kind = 'file' and mr.target_file = p_file_id
  order by me.file_path limit 1;
$$;
grant execute on function cms.media_alt(text) to anon, authenticated;

-- the first link of a kind out of an entry, as an address (entries) or a storage key / URL (media)
create view cms.first_refs with (security_invoker = on) as
  select r.file_id, r.kind,
         t.route as path,
         coalesce(f.storage_path, r.url) as media,
         coalesce(r.label, cms.media_alt(f.file_id)) as label
  from cms.refs r
  left join cms.entries t on t.file_id = r.target_file and t.route_ok
  left join cms.files f on f.file_id = r.target_file and not f.is_note
  where r.position = 1;

-- entries with their own page: pages, content, entries of public collections
create view public.cms_entries with (security_invoker = on) as
  select e.site_key as site, e.area, e.base, e.locale as lang, e.slug, e.route as path,
         e.title, e.meta_title, e.description, e.excerpt,
         e.date, e.created, e.updated, e.expires, e.draft, e.featured, e.noindex, e.canonical,
         -- access: public or members; published: false for what only an editor sees (a draft, a scheduled
         -- or an expired note), for a preview banner
         e.access, cms.entry_is_published(e) as published,
         e.sort_order as "order", e.position, e.depth, e.tags,
         cover.media as cover, coalesce(e.cover_alt, cover.label) as cover_alt,
         banner.media as banner, coalesce(e.banner_alt, banner.label) as banner_alt,
         coalesce(og.media, cover.media) as og_image,
         coalesce(icon.media, e.icon) as icon,
         p.route as parent, pv.route as prev, nx.route as next,
         -- content: the post it belongs to (its start page; a single post or a start page: itself)
         case when e.area = 'content' then case when e.post_folder is null or e.post_id = e.id then e.route else sp.route end end as post,
         case when e.area = 'content' then case when e.post_folder is null or e.post_id = e.id then e.title else sp.title end end as post_title,
         (select array_agg(t.route order by r.position) from cms.refs r
            join cms.entries t on t.file_id = r.target_file and t.route_ok
            where r.file_id = e.file_id and r.kind = 'same') as same,
         -- link properties: {property: [{path, slug, title}, ...]}, only entries of the property's collection
         coalesce((select jsonb_object_agg(x.property, x.items) from (
             select r.property, jsonb_agg(jsonb_build_object('path', case when t.route_ok then t.route end,
                                                             'slug', t.slug, 'title', t.title) order by r.position) as items
             from cms.refs r
             join cms.entries t on t.file_id = r.target_file and t.area = 'collection' and t.base = r.collection
             where r.file_id = e.file_id and r.kind = 'relation'
             group by r.property) x), '{}'::jsonb) as relations,
         (select jsonb_object_agg(t.locale, t.route) from cms.entries t
            where t.translation_group = e.translation_group and t.id <> e.id and t.route_ok and t.locale is not null) as translations,
         e.body, e.data, e.word_count, e.reading_time
  from cms.entries e
  left join cms.first_refs cover on cover.file_id = e.file_id and cover.kind = 'cover'
  left join cms.first_refs banner on banner.file_id = e.file_id and banner.kind = 'banner'
  left join cms.first_refs og on og.file_id = e.file_id and og.kind = 'ogImage'
  left join cms.first_refs icon on icon.file_id = e.file_id and icon.kind = 'icon'
  left join cms.entries p on p.id = e.parent_id and p.route_ok
  left join cms.entries sp on sp.id = e.post_id and sp.route_ok
  left join cms.entries pv on pv.id = e.prev_id and pv.route_ok
  left join cms.entries nx on nx.id = e.next_id and nx.route_ok
  where e.route_base is not null;

-- every entry of every collection (media notes: see cms_media), with or without its own page
create view public.cms_collections with (security_invoker = on) as
  select e.site_key as site, e.base as collection, e.locale as lang, e.slug, e.title,
         case when e.route_ok then e.route end as path,
         e.description, e.data, e.sort_order as "order", e.position, p.slug as parent_slug, e.draft
  from cms.entries e
  left join cms.entries p on p.id = e.parent_id and p.area = 'collection' and p.base = e.base and e.nested
  where e.area = 'collection' and not e.media;

-- every link in the text of an entry, with what it points to (null if that is not published):
-- the site replaces [[target]] / ![[target]] in body with these
create view public.cms_links with (security_invoker = on) as
  select e.site_key as site, e.route as source, r.kind, r.position,
         r.target, r.heading,
         case when r.kind = 'embed' then coalesce(r.label, cms.media_alt(f.file_id)) else r.label end as label, r.size,
         t.route as path, f.storage_path as media, r.url
  from cms.refs r
  join cms.entries e on e.file_id = r.file_id
  left join cms.entries t on t.file_id = r.target_file and t.route_ok
  left join cms.files f on f.file_id = r.target_file and not f.is_note
  where e.route_base is not null and r.kind in ('link', 'embed');

-- media used by published content; alt, caption, credit and size from a media note if there is one
create view public.cms_media with (security_invoker = on) as
  select f.site_key as site, f.storage_path as key, f.name, f.mime, f.kind, f.bytes,
         nullif(btrim(m.data ->> 'alt'), '') as alt,
         nullif(btrim(m.data ->> 'caption'), '') as caption,
         nullif(btrim(m.data ->> 'credit'), '') as credit,
         case when m.data ->> 'width' ~ '^\d+$' then (m.data ->> 'width')::integer end as width,
         case when m.data ->> 'height' ~ '^\d+$' then (m.data ->> 'height')::integer end as height,
         'storage/v1/object/authenticated/vault-attachments/' || f.storage_path as download,
         case when f.kind = 'image' and f.ext not in ('svg', 'ico')
              then 'storage/v1/render/image/authenticated/vault-attachments/' || f.storage_path end as render,
         -- changes when the file changes: for caches (the object's ETag, else its last update)
         (select coalesce(o.metadata ->> 'eTag', o.updated_at::text) from storage.objects o
          where o.bucket_id = 'vault-attachments' and o.name = f.storage_path limit 1) as version
  from cms.files f
  left join lateral (
    select me.data from cms.refs mr join cms.entries me on me.file_id = mr.file_id and me.media
    where mr.kind = 'file' and mr.target_file = f.file_id
    order by me.file_path limit 1
  ) m on true
  where not f.is_note and f.storage_path is not null;

-- The menus, made for each language of the site, from exactly the items in the settings: each item
-- (depth 0) with its sub-items (depth 1) below it, in list order. Items for every language or this
-- one; a sub-item has its item's language. An item that links a note links its translation in the
-- menu's language where there is one, else the note itself (target_lang then says it is in another
-- language). An item whose note the reader cannot see, or that does not exist, is left out, and with
-- it its sub-items. position counts from 1 per menu and language; parent is the position of the item
-- above; target_lang: the language of the page an item leads to (null for a URL). An item for a
-- listing without a label shows the listing's title in the menu's language (see public.cms_paths).
-- kind (API 2.5): 'sign-in' for the Sign in item while it is shown (label 'Sign in'; no path, url or
-- target_lang: the website puts its sign-in or account button there); null for every other item. label
-- is never null.
create view public.cms_menus with (security_invoker = on) as
  with langs as (
    select m.site, m.site_key, m.menu_no, m.key as menu, i.lang, i.prefix, mi.lang as main_lang
    from cms.menus m join cms.site_info i on i.site = m.site
    join cms.site_info mi on mi.site = m.site and mi.main
  ), nodes as (
    select l.site, l.site_key, l.menu_no, l.menu, l.lang, k.position, k.sub,
           coalesce(k.label, t.title,
                    nullif(lst.names #>> array[l.lang, 'title'], ''), nullif(lst.names #>> array[l.main_lang, 'title'], ''), lst.base) as label,
           case when k.listing is not null then l.prefix || '/' || k.listing else t.route end as path,
           k.url, case when k.url is null and k.item is null then coalesce(t.locale, l.lang) end as target_lang, k.item
    from langs l
    join cms.config_links k on k.site = l.site and k.kind = 'menu' and k.menu_no = l.menu_no and k.lang in ('', l.lang)
    left join cms.entries n on n.file_id = k.target_file and k.listing is null and k.url is null
    -- a listing: its title in the menu's language, else the main language's, else its name
    left join lateral (select x.base, x.names from cms.listings x where x.site = l.site and x.route = k.listing
                       order by x.area limit 1) lst on k.listing is not null
    -- the note's translation in the menu's language, if the reader may read it; else the note
    left join lateral (
      select x.* from cms.entries x
      where n.id is not null and x.route_ok and cms.entry_is_readable(x)
        and (x.id = n.id or (x.translation_group = n.translation_group and x.locale = l.lang))
      order by x.locale = l.lang desc, x.id = n.id desc limit 1
    ) t on true
    where k.listing is not null or k.url is not null or t.id is not null or k.item is not null
  ), shown as (
    -- a sub-item only below an item that is shown
    select n.* from nodes n
    where n.sub is null
       or exists (select 1 from nodes p where p.site = n.site and p.menu_no = n.menu_no and p.lang = n.lang
                                         and p.position = n.position and p.sub is null)
  ), numbered as (
    select s.*, row_number() over (partition by s.site, s.menu_no, s.lang order by s.position, coalesce(s.sub, 0))::integer as pos
    from shown s
  )
  select n.site_key as site, n.lang, n.menu, n.pos as position, case when n.sub is null then 0 else 1 end as depth,
         p.pos as parent, n.label, n.path, n.url, n.target_lang, n.item as kind
  from numbered n
  left join numbered p on n.sub is not null and p.sub is null and p.site = n.site and p.menu_no = n.menu_no
                      and p.lang = n.lang and p.position = n.position;

-- a language's own home page as the reader may read it: the page its Home page setting links to, if it
-- is a page in that language (null: none, or the reader may not read it)
create function cms.home_route(p_site text, p_lang text) returns text
language sql stable security invoker set search_path = '' as $$
  select h.route from cms.config_links k
  join cms.entries h on h.file_id = k.target_file and h.area = 'page' and h.locale = k.lang and h.route_ok
  where k.site = p_site and k.kind = 'home' and k.lang = p_lang and cms.entry_is_readable(h)
  limit 1;
$$;

-- the site from the settings, one row per language of site.languages (position: its place in the list;
-- main: the first, the main language; prefix: how its addresses start, '/de' or ''; home_path: its
-- home page, else the main language's, as far as the reader may read them)
create view public.cms_site with (security_invoker = on) as
  select i.site_key as site, i.lang, i.name, i.position, i.main, i.prefix, i.title, i.description, i.url, i.links,
         coalesce(favicon.media, i.favicon) as favicon,
         logo.media as logo, coalesce(i.logo_alt, logo.label) as logo_alt, i.logo_name, i.logo_wordmark,
         cover.media as cover, coalesce(i.cover_alt, cover.label) as cover_alt,
         coalesce(cms.home_route(i.site, i.lang), (select cms.home_route(m.site, m.lang) from cms.site_info m
                                                    where m.site = i.site and m.main)) as home_path,
         logo_dark.media as logo_dark, i.show_titles, i.hide_reference
  from cms.site_info i
  left join lateral (
    select coalesce(f.storage_path, k.url) as media, coalesce(k.label, cms.media_alt(f.file_id)) as label
    from cms.config_links k left join cms.files f on f.file_id = k.target_file and not f.is_note
    where k.site = i.site and k.kind = 'favicon'
  ) favicon on true
  left join lateral (
    select coalesce(f.storage_path, k.url) as media, coalesce(k.label, cms.media_alt(f.file_id)) as label
    from cms.config_links k left join cms.files f on f.file_id = k.target_file and not f.is_note
    where k.site = i.site and k.kind = 'logo'
  ) logo on true
  left join lateral (
    select coalesce(f.storage_path, k.url) as media, coalesce(k.label, cms.media_alt(f.file_id)) as label
    from cms.config_links k left join cms.files f on f.file_id = k.target_file and not f.is_note
    where k.site = i.site and k.kind = 'cover'
  ) cover on true
  left join lateral (
    select coalesce(f.storage_path, k.url) as media
    from cms.config_links k left join cms.files f on f.file_id = k.target_file and not f.is_note
    where k.site = i.site and k.kind = 'logo_dark'
  ) logo_dark on true;

-- old addresses (slug changes, renames) and aliases, each to the entry's current address (lang: its language)
create view public.cms_redirects with (security_invoker = on) as
  select x.site, x.from_path, x.to_path, 301 as status, x.lang
  from (
    select e.site_key as site, h.route as from_path, e.route as to_path, e.locale as lang
    from cms.route_history h
    join cms.entries e on e.site = h.site and e.file_path = h.file_path and e.route_ok
    where h.route is distinct from e.route
    union
    select e.site_key, case when a.alias like '/%' then a.alias
                            else regexp_replace(e.route, '[^/]*$', cms.slugify(a.alias)) end, e.route, e.locale
    from cms.entries e cross join unnest(e.aliases) as a(alias)
    where e.route_ok and e.route_base is not null
  ) x
  where x.from_path is distinct from x.to_path
    and not exists (select 1 from cms.entries o where o.site_key = x.site and o.route = x.from_path and o.route_ok)
    -- a language's own address belongs to its home page (see cms_site.home_path), never to an old one
    and not exists (select 1 from cms.site_info i where i.site_key = x.site and coalesce(nullif(i.prefix, ''), '/') = x.from_path);

create view public.cms_tags with (security_invoker = on) as
  select e.site_key as site, e.locale as lang, t.tag, count(*)::integer as entries
  from cms.entries e cross join unnest(e.tags) as t(tag)
  where e.area in ('page', 'content')
  group by e.site_key, e.locale, t.tag;

-- the link properties of pages and content (authors, category, ...) as rows, for both directions: an
-- author's page lists the posts with source where target is the author. Only values that are
-- entries of the property's collection, both ends with an address the reader may open.
create view public.cms_relations with (security_invoker = on) as
  select e.site_key as site, e.locale as lang, e.route as source, r.property, r.position, t.route as target
  from cms.refs r
  join cms.entries e on e.file_id = r.file_id and e.route_ok
  join cms.entries t on t.file_id = r.target_file and t.route_ok and t.area = 'collection' and t.base = r.collection
  where r.kind = 'relation';

create view public.cms_issues with (security_invoker = on) as
  select cms.site_key(site) as site, path, scope, code, message from cms.issues;

-- The plugin's log records, newest first, for the site's editors (cms.ingest_log).
create view public.cms_logs with (security_invoker = on) as
  select cms.site_key(site) as site, ts, level, category, message, props, device, session, seq, file_path
  from cms.logs order by ts desc, seq desc;

-- The history of the notes the reader may read as drafts (cms.revisions), newest first: path is the
-- note's address now (null: none), file_path where the note was at the time, props its processed
-- properties then (title, date, draft, data, ...).
create view public.cms_revisions with (security_invoker = on) as
  select cms.site_key(r.site) as site, e.route as path, r.file_path, r.at, r.props ->> 'title' as title,
         r.body, r.props
  from cms.revisions r
  join cms.notes n on n.note_id = r.note_id
  left join cms.entries e on e.site = n.site and e.file_path = n.file_path
  order by r.at desc, r.id desc;

revoke all on public.cms_entries, public.cms_collections, public.cms_links, public.cms_media, public.cms_menus,
  public.cms_site, public.cms_redirects, public.cms_tags, public.cms_relations, public.cms_issues, public.cms_logs,
  public.cms_revisions from public, anon, authenticated;
grant select on cms.first_refs to anon, authenticated;
grant select on public.cms_entries, public.cms_collections, public.cms_links, public.cms_media, public.cms_menus,
  public.cms_site, public.cms_redirects, public.cms_tags, public.cms_relations to anon, authenticated;
grant execute on function cms.home_route(text, text) to anon, authenticated;
grant select on public.cms_issues, public.cms_logs, public.cms_revisions to authenticated;

-- Every address the reader may open: the entries with their own page, and per language the
-- listing of every content base and public collection. For a static build (generateStaticParams)
-- and sitemaps; what a reader sees depends on who reads (anon: public; members: also members only;
-- editors: also drafts).
-- title and description: an entry's own; a listing's from the settings in the language, else the main
-- language's (title: else the name of the content base or collection).
create view public.cms_paths with (security_invoker = on) as
  select e.site_key as site, e.locale as lang, e.route as path, 'entry' as kind, e.area, e.base, e.access,
         e.title, e.description
  from cms.entries e
  where e.route_base is not null and e.route_ok
  union all
  select l.site_key, i.lang, i.prefix || '/' || l.route, 'listing', l.area, l.base, 'public',
         coalesce(nullif(l.names #>> array[i.lang, 'title'], ''), nullif(l.names #>> array[m.lang, 'title'], ''), l.base),
         coalesce(nullif(l.names #>> array[i.lang, 'description'], ''), nullif(l.names #>> array[m.lang, 'description'], ''))
  from cms.listings l join cms.site_info i on i.site = l.site
  join cms.site_info m on m.site = l.site and m.main;
grant select on public.cms_paths to anon, authenticated;

-- For the site's editors (cms.can_edit): every note of the site that has an address, with its file in
-- the vault (supabase.rpc('cms_note_paths', {p_site})). Pages, content entries and the entries of a
-- collection with their own page, drafts included, as cms_paths has them; lang is the note's language.
-- Lets the plugin's website preview follow the open note and a website go back from a page to its
-- note. Anyone else, and an unknown site: no rows. Never raises.
create function public.cms_note_paths(p_site text)
returns table (file_path text, path text, lang text)
language sql stable security definer set search_path = '' as $$
  select e.file_path, e.route, e.locale
  from cms.sites s
  join cms.entries e on e.site = s.vault_id
  where s.key = p_site and cms.can_edit(s.vault_id) and e.route_base is not null and e.route_ok
  order by e.file_path, e.route;
$$;
revoke all on function public.cms_note_paths(text) from public, anon, authenticated;
grant execute on function public.cms_note_paths(text) to anon, authenticated;

-- For the site's owner (cms.can_edit): the key the site of a synced vault is registered under
-- (supabase.rpc('cms_site_key', {p_vault})). A site may have a key of its own (cms.register_site(vault,
-- key)), so the plugin asks with SupaBase Jump's vault id instead of assuming the key made from it.
-- Only the owner, as cms_note_paths: vault ids are not public, and nobody else needs to map one to a
-- site. Anyone else, a vault that is no site and a null: null. Never raises. The mapping is cms.site_key's.
create function public.cms_site_key(p_vault text) returns text
language sql stable security definer set search_path = '' as $$
  select cms.site_key(p_vault) where cms.can_edit(p_vault);
$$;
revoke all on function public.cms_site_key(text) from public, anon, authenticated;
grant execute on function public.cms_site_key(text) to anon, authenticated;

-- whether a published members-only entry has this address, or had it (an old address or an alias):
-- lets cms_resolve tell a reader who is not a member to sign in. Says nothing else about the entry.
-- (security definer: it sees every redirect, also those a non-member's cms_redirects hides)
create function cms.members_only_at(p_site text, p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from cms.entries e
    where e.site_key = p_site and e.access = 'members' and cms.entry_is_published(e)
      and (e.route = p_path
           or e.route = (select r.to_path from public.cms_redirects r where r.site = p_site and r.from_path = p_path limit 1)));
$$;
grant execute on function cms.members_only_at(text, text) to anon, authenticated;

-- The version of the website API: the public.cms_* views and functions, their columns and the
-- answers of cms_resolve. MAJOR.MINOR: an addition raises MINOR, a change that breaks a website
-- (a rename, a removal, a new meaning) raises MAJOR. A website checks MAJOR when it builds.
-- supabase/tests/050_contract.sql pins the API to this version.
create function public.cms_api_version() returns text
language sql immutable set search_path = '' as $$ select '2.5' $$;
grant execute on function public.cms_api_version() to anon, authenticated;

-- What is at an address, in one call (supabase.rpc('cms_resolve', {p_site, p_path})). The address is
-- normalised (lower case, a leading slash, no trailing slash). The answer, as the reader may see it:
--   {"kind": "entry", "lang", "entry": <the cms_entries row>, "links": [<its cms_links rows by position>],
--    "media": [<the cms_media rows of the files it uses: cover, banner, social image, icon, embeds, links>]}
--   {"kind": "listing", "lang", "area", "base", "title", "description"}
--   {"kind": "redirect", "to_path", "status"}   old addresses and aliases (301); a language's address
--                                               without its own home page: to the main one's (302)
--   {"kind": "login-required"}   a members-only note, and the reader is not a member
--   {"kind": "not-found"}        also for a bad input: it never raises
-- Checked first: PostgREST serves views and functions with the caller's rights, which covers this;
-- an Edge Function would be a second thing to deploy beside this SQL script, so there is none.
create function public.cms_resolve(p_site text, p_path text) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_path text;
  v_row jsonb;
begin
  v_path := lower(btrim(coalesce(p_path, '')));
  if p_site is null or v_path = '' then return jsonb_build_object('kind', 'not-found'); end if;
  if left(v_path, 1) <> '/' then v_path := '/' || v_path; end if;
  v_path := coalesce(nullif(rtrim(v_path, '/'), ''), '/');

  select to_jsonb(x) into v_row from public.cms_entries x where x.site = p_site and x.path = v_path limit 1;
  if v_row is not null then
    return jsonb_build_object('kind', 'entry', 'lang', v_row ->> 'lang', 'entry', v_row,
      'links', (select coalesce(jsonb_agg(to_jsonb(l) order by l.position), '[]'::jsonb)
                from public.cms_links l where l.site = p_site and l.source = v_path),
      'media', (select coalesce(jsonb_agg(to_jsonb(m) order by m.key), '[]'::jsonb)
                from public.cms_media m
                where m.site = p_site and m.key in (
                  select l.media from public.cms_links l where l.site = p_site and l.source = v_path and l.media is not null
                  union select v_row ->> 'cover' union select v_row ->> 'banner'
                  union select v_row ->> 'og_image' union select v_row ->> 'icon')));
  end if;
  select jsonb_build_object('kind', 'listing', 'lang', p.lang, 'area', p.area, 'base', p.base,
                            'title', p.title, 'description', p.description) into v_row
  from public.cms_paths p where p.site = p_site and p.path = v_path and p.kind = 'listing' limit 1;
  if v_row is not null then return v_row; end if;
  select jsonb_build_object('kind', 'redirect', 'to_path', r.to_path, 'status', r.status) into v_row
  from public.cms_redirects r where r.site = p_site and r.from_path = v_path limit 1;
  if v_row is not null then return v_row; end if;
  -- a language's own address, and it has no home page the reader may read: the main language's
  select jsonb_build_object('kind', 'redirect', 'to_path', x.home_path, 'status', 302) into v_row
  from public.cms_site x
  where x.site = p_site and coalesce(nullif(x.prefix, ''), '/') = v_path and x.home_path is not null
    and x.home_path <> v_path
  limit 1;
  if v_row is not null then return v_row; end if;
  if cms.members_only_at(p_site, v_path) then return jsonb_build_object('kind', 'login-required'); end if;
  return jsonb_build_object('kind', 'not-found');
exception when others then
  return jsonb_build_object('kind', 'not-found');
end $$;
grant execute on function public.cms_resolve(text, text) to anon, authenticated;

-- Everything a website needs to start, in one call (supabase.rpc('cms_shell', {p_site})), as the reader
-- may see it:
--   {"sites": [<the cms_site rows, main language first>], "menus": [<the cms_menus rows>],
--    "menu_orientation": {<menu key>: "left" | "middle" | "right", for every menu of the settings},
--    "theme_css": <the theme as CSS (cms.theme_css), '' for none>, "live": <change broadcasts on>,
--    "api_version": <cms_api_version()>}
-- theme_css may start with @font-face rules whose src is url("cms-media:<Storage key>"): the website
-- signs each key as it signs media (cms_media.key) before it uses the CSS.
-- An unknown site: empty lists and object, '' and false. Never raises.
create function public.cms_shell(p_site text) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  return jsonb_build_object(
    'sites', coalesce((select jsonb_agg(to_jsonb(x) order by x.main desc, x.position) from public.cms_site x where x.site = p_site), '[]'),
    'menus', coalesce((select jsonb_agg(to_jsonb(m) order by m.lang, m.menu, m.position) from public.cms_menus m where m.site = p_site), '[]'),
    'menu_orientation', coalesce((select jsonb_object_agg(m.key, m.orientation order by m.menu_no) from cms.menus m where m.site_key = p_site), '{}'),
    'theme_css', coalesce((select i.theme_css from cms.site_info i where i.site_key = p_site and i.main limit 1), ''),
    'live', coalesce((select i.live from cms.site_info i where i.site_key = p_site and i.main limit 1), false),
    'api_version', public.cms_api_version());
exception when others then
  return jsonb_build_object('sites', '[]'::jsonb, 'menus', '[]'::jsonb, 'menu_orientation', '{}'::jsonb, 'theme_css', '', 'live', false,
                            'api_version', public.cms_api_version());
end $$;
grant execute on function public.cms_shell(text) to anon, authenticated;

-- XML answers. PostgREST answers a function whose result is a domain named "*/*" for any Accept header
-- (crawlers do not ask for XML), with the Content-Type the function sets in response.headers. The key
-- travels in the query string (?apikey=, which the gateway reads), so the functions take an apikey
-- argument they ignore: PostgREST refuses unknown arguments.
-- Made only where it is missing and never dropped on an update: another API of the database may use it too.
do $$ begin
  if to_regtype('public."*/*"') is null then
    create domain public."*/*" as bytea;
  end if;
end $$;

-- text for an XML element or attribute: escaped, without the characters XML 1.0 does not allow
create function cms.xml(t text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(replace(
           regexp_replace(coalesce(t, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]', '', 'g'),
           '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&apos;');
$$;

-- the answer: the document as UTF-8, with its Content-Type and ten minutes of caching
create function cms.xml_answer(p_xml text, p_type text) returns public."*/*"
language plpgsql volatile set search_path = '' as $$
begin
  perform set_config('response.headers',
                     jsonb_build_array(jsonb_build_object('Content-Type', p_type || '; charset=utf-8'),
                                       jsonb_build_object('Cache-Control', 'public, max-age=600'))::text, true);
  return convert_to(p_xml, 'UTF8')::public."*/*";
end $$;

-- The sitemap of a site (GET /rest/v1/rpc/cms_sitemap?site=<site>&apikey=<key>): every address anyone may
-- read that search engines may index: the published, public entries without noindex and without a
-- canonical address elsewhere, and the listings; absolute (cms_site.url + the address, as the website's
-- canonical; none without a URL; a language's home page is its language's address), with lastmod
-- (updated) and the translations as hreflang alternates, x-default on the main language's. Read once from
-- the tables (with the reader's rights), so a large site stays one pass. Never raises.
create function public.cms_sitemap(site text, apikey text default null) returns public."*/*"
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  v_site text := $1;
  v_base text;
  v_main text;
  v_urls text;
begin
  select rtrim(btrim(i.url), '/'), i.lang into v_base, v_main from cms.site_info i where i.site_key = v_site and i.main limit 1;
  if coalesce(v_base, '') <> '' then
    with u as materialized (
      -- grp: the translations of an entry, or the listings of one base in every language
      select e.locale as lang, e.route as path, coalesce(e.updated, e.date, e.created) as lastmod, 'e' || e.translation_group as grp
      from cms.entries e
      where e.site_key = v_site and e.route_base is not null and e.route_ok and e.locale is not null
        and cms.entry_is_public(e) and not e.noindex and e.canonical is null
      union all
      select i.lang, i.prefix || '/' || l.route, null, 'l' || l.area || ':' || l.base
      from cms.listings l join cms.site_info i on i.site = l.site
      where l.site_key = v_site
    ), alt as (
      select distinct on (u.grp, u.lang) u.grp, u.lang, u.path from u order by u.grp, u.lang, u.path
    ), links as (
      select a.grp,
             string_agg('<xhtml:link rel="alternate" hreflang="' || cms.xml(a.lang) || '" href="' || cms.xml(v_base || a.path) || '"/>', ''
                        order by a.lang)
             || coalesce(max(case when a.lang = v_main
                                  then '<xhtml:link rel="alternate" hreflang="x-default" href="' || cms.xml(v_base || a.path) || '"/>' end), '')
             as x
      from alt a group by a.grp having count(*) > 1
    )
    select string_agg('<url><loc>' || cms.xml(v_base || u.path) || '</loc>'
                      || coalesce('<lastmod>' || to_char(u.lastmod at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || '</lastmod>', '')
                      || coalesce(k.x, '') || '</url>', E'\n' order by u.path)
    into v_urls
    from u left join links k on k.grp = u.grp;
  end if;
  return cms.xml_answer('<?xml version="1.0" encoding="UTF-8"?>' || E'\n'
    || '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' || E'\n'
    || coalesce(v_urls || E'\n', '') || '</urlset>' || E'\n', 'application/xml');
exception when others then
  return cms.xml_answer('<?xml version="1.0" encoding="UTF-8"?>' || E'\n'
    || '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>' || E'\n', 'application/xml');
end $$;

-- The RSS 2.0 feed of a site's content in one language (GET /rest/v1/rpc/cms_feed?site=<site>&lang=<code>
-- &apikey=<key>): the newest 50 published, public posts without noindex (single posts and the start
-- pages of multipage posts), newest first, with absolute links (no items without cms_site.url). An
-- unknown site or language: a channel without items. Never raises.
create function public.cms_feed(site text, lang text, apikey text default null) returns public."*/*"
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  v_site text := $1;
  v_lang text := lower(btrim(coalesce($2, '')));
  v_base text;
  i record;
  v_known boolean;
  v_items text;
  v_last timestamptz;
begin
  select rtrim(btrim(m.url), '/') into v_base from cms.site_info m where m.site_key = v_site and m.main limit 1;
  select x.title, x.name, x.description, x.prefix into i from cms.site_info x where x.site_key = v_site and x.lang = v_lang;
  v_known := found;
  select string_agg('<item><title>' || cms.xml(f.title) || '</title>'
                    || '<link>' || cms.xml(v_base || f.path) || '</link>'
                    || '<guid isPermaLink="true">' || cms.xml(v_base || f.path) || '</guid>'
                    || '<pubDate>' || to_char(f.date at time zone 'UTC', 'Dy, DD Mon YYYY HH24:MI:SS') || ' +0000</pubDate>'
                    || coalesce('<description>' || cms.xml(coalesce(f.description, f.excerpt)) || '</description>', '')
                    || '</item>', E'\n' order by f.date desc, f.path),
         max(coalesce(f.updated, f.date))
  into v_items, v_last
  from (
    -- single posts and start pages of multipage posts (cms_entries.post = path), read from the table
    select e.title, e.route as path, e.date, e.updated, e.description, e.excerpt
    from cms.entries e
    where e.site_key = v_site and e.locale = v_lang and e.area = 'content' and e.route_base is not null and e.route_ok
      and (e.post_folder is null or e.post_id = e.id)
      and cms.entry_is_public(e) and not e.noindex and e.date is not null
      and v_base is not null and v_base <> '' and v_known
    order by e.date desc, e.route limit 50
  ) f;
  return cms.xml_answer('<?xml version="1.0" encoding="UTF-8"?>' || E'\n' || '<rss version="2.0"><channel>'
    || '<title>' || cms.xml(coalesce(i.title, i.name, v_site)) || '</title>'
    -- the language's own address (the website sends it on to the home page; sitemaps list the home page itself)
    || '<link>' || cms.xml(coalesce(v_base, '') || coalesce(nullif(i.prefix, ''), '/')) || '</link>'
    || '<description>' || cms.xml(i.description) || '</description>'
    || '<language>' || cms.xml(v_lang) || '</language>'
    || coalesce('<lastBuildDate>' || to_char(v_last at time zone 'UTC', 'Dy, DD Mon YYYY HH24:MI:SS') || ' +0000</lastBuildDate>', '')
    || coalesce(E'\n' || v_items, '') || E'\n</channel></rss>\n', 'application/rss+xml');
exception when others then
  return cms.xml_answer('<?xml version="1.0" encoding="UTF-8"?>' || E'\n'
    || '<rss version="2.0"><channel><title></title><link></link><description></description></channel></rss>' || E'\n',
    'application/rss+xml');
end $$;
grant execute on function public.cms_sitemap(text, text), public.cms_feed(text, text, text) to anon, authenticated;
grant execute on function cms.xml(text), cms.xml_answer(text, text) to anon, authenticated;

-- rebuild every registered site (a second run of this script, or an update)
select vault_id, cms.reprocess(vault_id) as entries from cms.sites;

notify pgrst, 'reload schema';
