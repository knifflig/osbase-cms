-- Supabase CMS: removal. Deletes everything the setup SQL (cms.sql) created, including the list of
-- registered sites. SupaBase Jump's tables and your synced notes stay untouched. Safe to run twice.

do $$ begin
  if to_regclass('public.vault_files') is not null then
    drop trigger if exists cms_vault_files_sync on public.vault_files;
  end if;
end $$;

drop view if exists public.cms_entries;
drop view if exists public.cms_issues;
drop schema if exists cms cascade;

notify pgrst, 'reload schema';
