-- The website API as a contract: every public.cms_* view with its columns, every public.cms_*
-- function with its arguments and result, and the version they make up (public.cms_api_version).
-- A change here is a change of the API: raise the version in the latest supabase/versions/cms.vN.sql (MINOR for an addition, MAJOR
-- for a rename, a removal or a new meaning) and update this file with it.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(19);

select is(public.cms_api_version(), '2.5', 'the API version this file pins');

select set_eq($$select table_name::text from information_schema.views where table_schema = 'public' and table_name like 'cms\_%'$$,
  array['cms_collections', 'cms_entries', 'cms_issues', 'cms_links', 'cms_logs', 'cms_media', 'cms_menus', 'cms_paths', 'cms_redirects',
        'cms_relations', 'cms_revisions', 'cms_site', 'cms_tags'],
  'the views of the API');
select set_eq($$select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') ' || pg_get_function_result(p.oid)
               from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'cms\_%'$$,
  array['cms_api_version() text', 'cms_resolve(p_site text, p_path text) jsonb',
        'cms_share(p_site text, p_path text, p_email text, p_expires_at timestamp with time zone) uuid',
        'cms_share_link(p_site text, p_path text, p_expires_at timestamp with time zone) text',
        'cms_shared(p_token text, p_path text) jsonb',
        'cms_shares(p_site text) TABLE(id uuid, path text, title text, email text, link boolean, created_at timestamp with time zone, expires_at timestamp with time zone)',
        'cms_unshare(p_id uuid) boolean', 'cms_shell(p_site text) jsonb',
        'cms_note_paths(p_site text) TABLE(file_path text, path text, lang text)', 'cms_site_key(p_vault text) text',
        'cms_sitemap(site text, apikey text) "*/*"', 'cms_feed(site text, lang text, apikey text) "*/*"'],
  'the functions of the API');

select columns_are('public', 'cms_collections', array['site', 'collection', 'lang', 'slug', 'title', 'path', 'description', 'data', 'order',
  'position', 'parent_slug', 'draft'], 'cms_collections');
select columns_are('public', 'cms_entries', array['site', 'area', 'base', 'lang', 'slug', 'path', 'title', 'meta_title', 'description',
  'excerpt', 'date', 'created', 'updated', 'expires', 'draft', 'featured', 'noindex', 'canonical', 'access', 'published', 'order', 'position',
  'depth', 'tags', 'cover', 'cover_alt', 'banner', 'banner_alt', 'og_image', 'icon', 'parent', 'prev', 'next', 'post', 'post_title',
  'same', 'relations', 'translations', 'body', 'data', 'word_count', 'reading_time'], 'cms_entries');
select columns_are('public', 'cms_issues', array['site', 'path', 'scope', 'code', 'message'], 'cms_issues');
select columns_are('public', 'cms_logs', array['site', 'ts', 'level', 'category', 'message', 'props', 'device', 'session', 'seq',
  'file_path'], 'cms_logs');
select columns_are('public', 'cms_links', array['site', 'source', 'kind', 'position', 'target', 'heading', 'label', 'size', 'path',
  'media', 'url'], 'cms_links');
select columns_are('public', 'cms_media', array['site', 'key', 'name', 'mime', 'kind', 'bytes', 'alt', 'caption', 'credit', 'width',
  'height', 'download', 'render', 'version'], 'cms_media');
select columns_are('public', 'cms_menus', array['site', 'lang', 'menu', 'position', 'depth', 'parent', 'label', 'path', 'url',
  'target_lang', 'kind'], 'cms_menus');
select columns_are('public', 'cms_paths', array['site', 'lang', 'path', 'kind', 'area', 'base', 'access', 'title', 'description'], 'cms_paths');
select columns_are('public', 'cms_redirects', array['site', 'from_path', 'to_path', 'status', 'lang'], 'cms_redirects');
select columns_are('public', 'cms_relations', array['site', 'lang', 'source', 'property', 'position', 'target'], 'cms_relations');
select columns_are('public', 'cms_revisions', array['site', 'path', 'file_path', 'at', 'title', 'body', 'props'], 'cms_revisions');
select columns_are('public', 'cms_site', array['site', 'lang', 'name', 'position', 'main', 'prefix', 'title', 'description', 'url',
  'links', 'favicon', 'logo', 'logo_alt', 'logo_name', 'logo_wordmark', 'cover', 'cover_alt', 'home_path', 'logo_dark', 'show_titles',
  'hide_reference'], 'cms_site');
select columns_are('public', 'cms_tags', array['site', 'lang', 'tag', 'entries'], 'cms_tags');

-- the answers of cms_resolve that need no data
select is(public.cms_resolve('nowhere', '/'), '{"kind": "not-found"}', 'cms_resolve: not-found for an unknown site');
select is(public.cms_shell('nowhere'), '{"sites": [], "menus": [], "menu_orientation": {}, "theme_css": "", "live": false, "api_version": "2.5"}',
  'cms_shell: empty for an unknown site');
select is(public.cms_site_key('nowhere'), null, 'cms_site_key: null for a vault that is no site');

select * from finish();
rollback;
