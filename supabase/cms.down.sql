-- osBase CMS: removal. Deletes everything the setup SQL (supabase/versions/cms.vN.sql, any version) created, including the list of
-- registered sites, the address history and the plugin's log records. SupaBase Jump's tables, its
-- storage policy and your synced notes and attachments stay untouched. Safe to run twice.

do $$ begin
  if to_regclass('public.vault_files') is not null then
    drop trigger if exists cms_vault_files_sync on public.vault_files;
    drop trigger if exists cms_vault_files_rebuild on public.vault_files;
  end if;
  if to_regclass('storage.objects') is not null then
    drop policy if exists "CMS: media of published content" on storage.objects;
  end if;
  if to_regclass('realtime.messages') is not null then
    drop policy if exists "CMS: change broadcasts" on realtime.messages;
    drop policy if exists "CMS: editors receive every change" on realtime.messages;
  end if;
end $$;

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
drop view if exists public.cms_paths, public.cms_relations, public.cms_entries, public.cms_issues, public.cms_links, public.cms_media,
  public.cms_menus, public.cms_site, public.cms_redirects, public.cms_tags, public.cms_collections, public.cms_logs, public.cms_revisions;
drop schema if exists cms cascade;
-- the media type of cms_sitemap and cms_feed, unless something else uses it too
do $$ begin
  if to_regtype('public."*/*"') is not null
     and not exists (select 1 from pg_depend d where d.refobjid = to_regtype('public."*/*"')::oid and d.deptype = 'n') then
    drop domain public."*/*";
  end if;
end $$;

notify pgrst, 'reload schema';
