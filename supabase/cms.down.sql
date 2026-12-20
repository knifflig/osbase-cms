-- Supabase CMS: removal. Deletes everything the setup SQL (cms.sql) created, including the list of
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
end $$;

drop function if exists public.cms_resolve(text, text);
drop function if exists public.cms_api_version();
drop view if exists public.cms_paths, public.cms_relations, public.cms_entries, public.cms_issues, public.cms_links, public.cms_media,
  public.cms_menus, public.cms_site, public.cms_redirects, public.cms_tags, public.cms_collections, public.cms_logs;
drop schema if exists cms cascade;

notify pgrst, 'reload schema';
