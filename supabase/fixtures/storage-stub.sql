-- Test fixture only. In a Supabase project the Storage service creates these objects; the bare
-- database image used by scripts/db-test.sh does not have them. Just enough of storage.buckets,
-- storage.objects and storage.foldername for SupaBase Jump's setup SQL and cms_media's version to run.
create table if not exists storage.buckets (
  id     text primary key,
  name   text not null,
  public boolean default false
);
create table if not exists storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name      text,
  owner     uuid,
  metadata  jsonb,                      -- as in Supabase Storage: eTag, mimetype, size, ...
  updated_at timestamptz default now()
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[]
language sql immutable as $$
  select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1];
$$;
-- as in a Supabase project: the API roles reach storage.objects, row level security decides what they see
grant usage on schema storage to anon, authenticated;
grant select on storage.objects to anon, authenticated;
