-- The website's API 2.5: cms_shell (everything a site needs to start, as the reader may see it), the
-- theme (normalising as src/core/settings/theme.ts, the CSS, its cleaning), cms_sitemap and cms_feed
-- (XML; drafts, members-only and noindex never appear) and the change broadcasts (the public topic
-- never names what only editors or members read; the editors' topic and its policy; the setting live;
-- a sync never fails for a broadcast). Realtime is the stub of supabase/fixtures/realtime-stub.sql.
-- Rolls everything back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(111);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'member@example.test');

create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user::text, true);
$$;
create function pg_temp.sign_out() returns void language sql as $$
  select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
$$;
create function pg_temp.put(p_path text, p_frontmatter jsonb, p_content text default '') returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, frontmatter, mtime, ctime, size, user_id)
  values ('w1::' || p_path, 'w1', p_path, E'---\n' || p_frontmatter::text || E'\n---\n' || p_content, p_frontmatter,
          0, 0, 0, '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content, frontmatter = excluded.frontmatter, deleted = false;
$$;
create function pg_temp.settings(p jsonb) returns void language sql as $$
  insert into public.vault_files (id, vault_id, path, content, mtime, ctime, size, user_id)
  values ('w1::data', 'w1', '.obsidian/plugins/osbase-cms/data.json', p::text, 0, 0, 0, '00000000-0000-0000-0000-0000000000a1')
  on conflict (id) do update set content = excluded.content;
$$;
-- the site's settings: the defaults with a URL, two languages, a header menu and a theme
create function pg_temp.config() returns jsonb language sql as $$
  select jsonb_set(jsonb_set(jsonb_set(jsonb_set(pg_read_file('/work/fixtures/settings.json')::jsonb,
    '{site,url}', '"https://crumb.example/"'),
    '{site,languages}', '[{"code": "en", "name": "English", "title": "Crumb & Co", "description": "Bread", "home": "pages/home.md"},
                          {"code": "de", "name": "Deutsch", "title": "Krume", "description": "Brot", "home": ""}]'),
    '{menus}', '[{"key": "header", "items": [{"label": "", "target": "pages/About.md", "lang": "", "items": []},
                                             {"label": "", "target": "pages/Members.md", "lang": "", "items": []}]},
                 {"key": "footer", "items": []}]'),
    '{theme}', '{"preset": "forest", "radius": "4px", "colors": {"accent": "#a63d12"},
                 "customCss": "@import url(https://fonts.example/a.css); h1 { color: red; background: url(https://img.example/x.png) }"}');
$$;
-- the payloads sent to a topic (without the id realtime.send adds), oldest first
create function pg_temp.sent(p_topic text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(payload - 'id' order by inserted_at, id), '[]') from realtime.messages where topic = p_topic;
$$;
create function pg_temp.last(p_topic text) returns jsonb language sql as $$
  select payload - 'id' from realtime.messages where topic = p_topic order by inserted_at desc, id desc limit 1;
$$;
create function pg_temp.count(p_topic text) returns bigint language sql as $$
  select count(*) from realtime.messages where topic = p_topic;
$$;
create function pg_temp.text(b bytea) returns text language sql as $$ select convert_from(b, 'UTF8') $$;

select pg_temp.settings(pg_temp.config());
select pg_temp.put('pages/home.md', '{"title": "Home", "draft": false}');
select pg_temp.put('pages/About.md', '{"title": "About", "draft": false}');
select pg_temp.put('pages/Ueber.md', '{"title": "Über", "draft": false, "lang": "de", "translationOf": "[[About]]"}');
select pg_temp.put('pages/Draft.md', '{"title": "Draft"}');
select pg_temp.put('pages/Members.md', '{"title": "Members", "draft": false, "access": "members"}');
select pg_temp.put('pages/Hidden.md', '{"title": "Hidden", "draft": false, "noindex": true}');
select pg_temp.put('content/posts/Hello.md', '{"title": "Hello & welcome", "date": "2026-01-02", "draft": false, "description": "The first post <b>"}');
select pg_temp.put('content/posts/Older.md', '{"title": "Older", "date": "2025-01-01", "draft": false}');
select pg_temp.put('content/posts/Wip.md', '{"title": "Wip", "date": "2025-06-01"}');
select pg_temp.put('content/posts/Club.md', '{"title": "Club", "date": "2025-06-02", "draft": false, "access": "members"}');
select pg_temp.put('content/posts/Quiet.md', '{"title": "Quiet", "date": "2025-06-03", "draft": false, "noindex": true}');
select pg_temp.put('content/posts/Later.md', '{"title": "Later", "date": "2999-01-01", "draft": false}');
select is(cms.register_site('w1', 'web'), 12, 'the site is registered');

-- ---------------------------------------------------------------------------------------------
-- the theme
-- ---------------------------------------------------------------------------------------------
select is((select count(*) from jsonb_array_elements(pg_read_file('/work/fixtures/theme-cases.json')::jsonb) c
           where cms.normalize_theme(c -> 'in') is distinct from c -> 'out'), 0::bigint,
  'the theme is normalised case by case as src/core/settings/theme.ts (supabase/fixtures/theme-cases.json)');
select is((select count(*) from jsonb_array_elements(pg_read_file('/work/fixtures/theme-cases.json')::jsonb) c
           where cms.normalize_config(jsonb_build_object('theme', c -> 'in')) -> 'theme' is distinct from c -> 'out'), 0::bigint,
  'and so is it in the settings');
select is((select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'presets') p
           where cms.normalize_theme(jsonb_build_object('preset', p)) ->> 'preset' = p
             and (p = 'default') = (cms.theme_tokens('preset', p) = '{}')),
          (select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'presets') p),
  'every preset of supabase/fixtures/theme.json is known, and only default has no tokens');
select is((select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'densities') p
           where cms.normalize_theme(jsonb_build_object('density', p)) ->> 'density' = p
             and (p = 'comfortable') = (cms.theme_tokens('density', p) = '{}')),
          (select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'densities') p),
  'so is every density');
select is((select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'fonts') p
           where cms.normalize_theme(jsonb_build_object('fonts', jsonb_build_object('headings', p, 'text', p, 'code', p, 'ui', p))) -> 'fonts'
                 = jsonb_build_object('headings', p, 'text', p, 'code', p, 'ui', p)
             and (p = 'default' or cms.theme_tokens('font', p) = pg_read_file('/work/fixtures/theme.json')::jsonb -> 'fontStacks' -> p)
             and (p = 'default') = (jsonb_typeof(cms.theme_tokens('font', p)) <> 'string')),
          (select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'fonts') p),
  'and every font, for every kind of text, with the stack of supabase/fixtures/theme.json (default has none)');
select is((select array_agg(f ->> 'type' order by f ->> 'type') from jsonb_array_elements(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'fontTypes') f),
          (select array_agg(k order by k) from jsonb_object_keys(cms.normalize_theme(null) -> 'fonts') k),
  'the kinds of text are those of supabase/fixtures/theme.json');
select is((select count(*) from jsonb_array_elements(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'fontTypes') f
           where cms.theme_css(cms.normalize_theme(jsonb_build_object('fonts', jsonb_build_object(f ->> 'type', 'slab'))))
                 <> ':root{--' || (f ->> 'token') || ':' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,slab}') || '}'), 0::bigint,
  'each kind of text sets its own token of supabase/fixtures/theme.json, and only it');
select is(cms.theme_css(cms.normalize_theme('{"fonts": {"headings": "system-serif", "text": "humanist", "code": "mono", "ui": "rounded"}}')),
  ':root{--font-body:' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,humanist}')
  || ';--font-display:' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,system-serif}')
  || ';--font-code:' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,mono}')
  || ';--font-ui:' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,rounded}') || '}',
  'the fonts become --font-display, --font-body, --font-code and --font-ui');
select is(cms.theme_css(cms.normalize_theme('{"fonts": "classic"}')),
  ':root{--font-body:' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,system-sans}')
  || ';--font-display:' || (pg_read_file('/work/fixtures/theme.json')::jsonb #>> '{fontStacks,system-serif}') || '}',
  'an earlier version''s font pair still sets headings and text');
select is((select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'cssSources') p
           where cms.normalize_theme(jsonb_build_object('customCssSource', p)) ->> 'customCssSource' = p),
          (select array_agg(p order by p) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'cssSources') p),
  'every source of the custom CSS is known');
select is((select array_agg(c order by c) from jsonb_object_keys(cms.normalize_theme(null) -> 'colors') c),
          (select array_agg(c order by c) from jsonb_array_elements_text(pg_read_file('/work/fixtures/theme.json')::jsonb -> 'colors') c),
  'the colours are those of supabase/fixtures/theme.json');
select is(cms.theme_css(cms.normalize_theme(null)), '', 'the default theme is no CSS: the website''s own look');
select is((select array_agg(c ->> 'why') from jsonb_array_elements(pg_read_file('/work/fixtures/theme-css-cases.json')::jsonb) c
           where cms.theme_css(cms.normalize_theme(c -> 'in'), coalesce(c -> 'files', '{}')) is distinct from c ->> 'out'), null,
  'the theme becomes CSS case by case as src/core/settings/theme-css.ts (supabase/fixtures/theme-css-cases.json)');
select is(cms.theme_css(cms.normalize_theme('{"radius": "0", "colors": {"background": "#fff", "primaryForeground": "white"}}')),
  ':root{--ground:#fff;--primary-foreground:white;--radius:0}', 'colours and the radius become the website''s tokens');
select is(cms.theme_css(cms.normalize_theme('{"customCss": "h1 { color: red }", "customCssSource": "file", "customCssFile": "site.css", "customCssFileText": "h2 { url(https://x.example/a.png) }"}')),
  'h2 {  }', 'from a file, the copied file''s text is the custom CSS, cleaned; the CSS written by hand is kept for later');
select is(cms.theme_css(cms.normalize_theme('{"customCss": "h1 { color: red }", "customCssSource": "text", "customCssFileText": "h2 { margin: 0 }"}')),
  'h1 { color: red }', 'written in the settings, the custom CSS is customCss, whatever text a file left');
select is(cms.clean_css($c$@import "https://a.example/x.css";
a { background: url( 'https://b.example/i.png' ); mask: URL(//c.example/m.svg); list-style: url(data:image/png;base64,AA); cursor: url(/own.png) }
b { background: image-set("https://d.example/i.png" 1x); content: "\2014" } /* note */ i { color: red }
c { background: u\72 l(https://e.example/i.png) } </style><script>
@IMPORT url(https://f.example/y.css)$c$),
  ' a { background: ; mask: ; list-style: url(data:image/png;base64,AA); cursor: url(/own.png) }'
  || ' b { background: image-set("" 1x); content: "2014" }   i { color: red }'
  || ' c { background: u72 l(https://e.example/i.png) } /style>script> ',
  'custom CSS loses @import, url() and quoted addresses to other hosts, comments, backslashes, < and line breaks');
-- what is left must not reach another host: control characters inside a string, the other quote
-- inside a string, a removal that joins the pieces of a new @import or url()
select is((select array_agg(c order by c) from unnest(array[
    E'a { background: url("ht\ttps://evil.example/x") }',
    E'a { background: url("/\t/evil.example/x") }',
    E'a { background: url("\x01//evil.example/x") }',
    E'a { background: url(\n//evil.example/x) }',
    $c$a { background: image-set('https://evil.example/a"b.png' 1x) }$c$,
    $c$a { background: image-set("https://evil.example/a'b.png" 1x) }$c$,
    $c$@impurl(//x)ort 'https://evil.example/a"c.css';$c$,
    $c$a { background: ur@import x;l(//evil.example/x) }$c$,
    $c$a { background: url(HTTPS://evil.example/x) }$c$,
    $c$a { background: url(/\/evil.example/x) }$c$,
    $c$a { background: "//evil.example/x" }$c$,
    $c$@import url(/own.css);$c$]) c
  where cms.clean_css(c) ~* 'evil|@import'), null,
  'no trick brings back an address of another host or an @import');
select is(cms.clean_css($c$a { background: url("/img/a.png"), url('data:image/svg+xml;utf8,<svg/>'), url(i.png) } b::before { content: "x" }$c$),
  $c$a { background: url("/img/a.png"), url('data:image/svg+xml;utf8,svg/>'), url(i.png) } b::before { content: "x" }$c$,
  'addresses on the same site and data: are kept');

-- ---------------------------------------------------------------------------------------------
-- cms_shell
-- ---------------------------------------------------------------------------------------------
set local role anon;
select is((select array_agg(k order by k) from jsonb_object_keys(public.cms_shell('web')) k),
  array['api_version', 'live', 'menu_orientation', 'menus', 'sites', 'theme_css'], 'cms_shell: one object with the sites, menus, their orientation, theme, live and the version');
select is((select array_agg(x ->> 'lang' order by o) from jsonb_array_elements(public.cms_shell('web') -> 'sites') with ordinality t(x, o)),
  array['en', 'de'], 'every language, the main one first');
select is(public.cms_shell('web') #>> '{sites,0,title}', 'Crumb & Co', 'as cms_site has them');
select is((select array_agg(x ->> 'path' order by x ->> 'lang') from jsonb_array_elements(public.cms_shell('web') -> 'menus') x
           where x ->> 'menu' = 'header' and x ->> 'kind' is null),
  array['/de/ueber', '/en/about'], 'the menus as an anonymous reader may see them (the members-only page is left out)');
select ok(public.cms_shell('web') ->> 'theme_css' like ':root{--ground:light-dark(#f7f8f3, #141c17);%--signal:#a63d12;%--radius:4px}%',
  'the theme: the preset''s tokens, the colours and the radius over them');
select ok(public.cms_shell('web') ->> 'theme_css' like '%h1 { color: red; background:  }%'
          and public.cms_shell('web') ->> 'theme_css' not like '%example%',
  'and the custom CSS, without anything from another host');
select is(public.cms_shell('web') -> 'live', 'true', 'live updates are on by default');
select is(public.cms_shell('web') ->> 'api_version', '2.5', 'with the API version');
select is(public.cms_shell('nowhere'), '{"sites": [], "menus": [], "menu_orientation": {}, "theme_css": "", "live": false, "api_version": "2.5"}',
  'an unknown site: empty');
select is(public.cms_shell('web') -> 'menu_orientation', '{"header": "middle", "footer": "middle"}', 'every menu in the middle by default');
select is((select array_agg(x ->> 'show_titles' || ',' || (x ->> 'hide_reference') || ',' || coalesce(x ->> 'logo_dark', 'null'))
           from jsonb_array_elements(public.cms_shell('web') -> 'sites') x),
  array['false,false,null', 'false,false,null'], 'no page titles, the plugin reference shown, no dark logo by default');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is((select count(*) from jsonb_array_elements(public.cms_shell('web') -> 'menus') x where x ->> 'menu' = 'header' and x ->> 'kind' is null), 4::bigint,
  'a member''s menus also have the members-only page (row level security applies)');
reset role;
select pg_temp.sign_out();

-- ---------------------------------------------------------------------------------------------
-- API 2.5: the Sign in item of the menus (cms_menus.kind)
-- ---------------------------------------------------------------------------------------------
set local role anon;
select is((select jsonb_agg(jsonb_build_object('lang', x -> 'lang', 'position', x -> 'position', 'kind', x -> 'kind') order by x ->> 'lang')
           from jsonb_array_elements(public.cms_shell('web') -> 'menus') x where x ->> 'menu' = 'header' and x -> 'kind' <> 'null'),
  '[{"lang": "de", "position": 2, "kind": "sign-in"}, {"lang": "en", "position": 2, "kind": "sign-in"}]',
  'the header''s Sign in item, added last, is a row of kind sign-in in every language, after the items the reader may see');
select is((select count(*) from public.cms_menus where site = 'web' and menu = 'footer'), 0::bigint,
  'the footer''s Sign in item is hidden by default: no row');
select is((select jsonb_agg(to_jsonb(m) - 'site' - 'lang' order by m.position) from public.cms_menus m where m.site = 'web' and m.lang = 'en' and m.menu = 'header'),
  '[{"menu": "header", "position": 1, "depth": 0, "parent": null, "label": "About", "path": "/en/about", "url": null, "target_lang": "en", "kind": null},
    {"menu": "header", "position": 2, "depth": 0, "parent": null, "label": "Sign in", "path": null, "url": null, "target_lang": null, "kind": "sign-in"}]',
  'a Sign in row is labelled Sign in and has no path, url or target language');
select is((select count(*) from public.cms_menus where label is null), 0::bigint, 'cms_menus never has a null label');
select is((select count(*) from jsonb_array_elements(public.cms_shell('web') -> 'menus') x where jsonb_typeof(x -> 'label') is distinct from 'string'), 0::bigint,
  'and neither have the shell''s menus');
reset role;
-- read as the owner (pg_read_file); the row is the one anon gets
select is((select to_jsonb(m) - 'site' from public.cms_menus m where m.site = 'web' and m.lang = 'en' and m.kind = 'sign-in'),
  pg_read_file('/work/fixtures/cms-menus-sign-in.json')::jsonb,
  'the Sign in row is exactly supabase/fixtures/cms-menus-sign-in.json, the row the websites'' parsers are tested with');
-- moved to the front of the header and hidden; shown in the middle of the footer
select pg_temp.settings(jsonb_set(pg_temp.config(), '{menus}',
  '[{"key": "header", "items": [{"target": "@sign-in", "hidden": true}, {"label": "", "target": "pages/About.md", "lang": "", "items": []}]},
    {"key": "footer", "items": [{"target": "pages/About.md"}, {"target": "@sign-in", "hidden": false}, {"target": "https://crumb.example/x"}]}]'));
set local role anon;
select is((select count(*) from public.cms_menus where site = 'web' and kind is not null and menu = 'header'), 0::bigint,
  'a hidden Sign in item gives no row');
select is((select array_agg(coalesce(kind, label) order by position) from public.cms_menus where site = 'web' and lang = 'en' and menu = 'footer'),
  array['About', 'sign-in', 'https://crumb.example/x'], 'a shown one is a row at its place in the menu');
reset role;
select is((select count(*) from public.cms_issues where site = 'web' and message like 'Menu%'), 0::bigint, 'the Sign in item is never a broken link');
select pg_temp.settings(pg_temp.config());

-- ---------------------------------------------------------------------------------------------
-- API 2.4: page titles, menu orientation, the plugin reference, the dark logo, custom fonts
-- ---------------------------------------------------------------------------------------------
create function pg_temp.attach(p_path text) returns text language sql as $$
  insert into public.vault_files (id, vault_id, path, is_binary, storage_path, mtime, ctime, size, user_id)
  values ('w1::' || p_path, 'w1', p_path, true, '00000000-0000-0000-0000-0000000000a1/w1/' || md5(p_path) || regexp_replace(p_path, '^.*(\.[^.]+)$', '\1'),
          0, 0, 10, '00000000-0000-0000-0000-0000000000a1');
  insert into storage.objects (bucket_id, name)
  values ('vault-attachments', '00000000-0000-0000-0000-0000000000a1/w1/' || md5(p_path) || regexp_replace(p_path, '^.*(\.[^.]+)$', '\1'));
  select '00000000-0000-0000-0000-0000000000a1/w1/' || md5(p_path) || regexp_replace(p_path, '^.*(\.[^.]+)$', '\1');
$$;
create function pg_temp.attach_key(p_path text) returns text language sql immutable as $$
  select '00000000-0000-0000-0000-0000000000a1/w1/' || md5(p_path) || regexp_replace(p_path, '^.*(\.[^.]+)$', '\1');
$$;
select pg_temp.attach('pages/_attachments/Lora.woff2');
select pg_temp.attach('pages/_attachments/logo-dark.svg');
select pg_temp.attach('pages/_attachments/Unused.woff2');
select pg_temp.attach('pages/_attachments/secret.pdf');
select pg_temp.settings(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(pg_temp.config(),
  '{pages,showTitles}', 'true'),
  '{site,logoDark}', '"[[logo-dark.svg]]"'),
  '{menus}', '[{"key": "header", "orientation": "right", "items": []}, {"key": "footer", "hideReference": true, "items": []},
               {"key": "side", "orientation": "left", "items": []}]'),
  '{theme,customFonts}', '{"enabled": true, "fonts": [{"name": "Lora", "source": "file", "file": "pages/_attachments/Lora.woff2"},
                                                      {"name": "DM Sans", "source": "url", "url": "https://fonts.example.com/dm-sans.woff2"},
                                                      {"name": "Gone", "source": "file", "file": "pages/_attachments/Gone.woff2"},
                                                      {"name": "Note", "source": "file", "file": "pages/About.md"},
                                                      {"name": "Secret", "source": "file", "file": "pages/_attachments/secret.pdf"}]}'),
  '{theme,fonts}', '{"headings": "custom:Lora", "text": "custom:DM Sans", "code": "custom:Gone"}'));
set local role anon;
select is(public.cms_shell('web') -> 'menu_orientation', '{"header": "right", "footer": "middle", "side": "left"}', 'each menu''s orientation, by key');
select is((select array_agg(x ->> 'show_titles' || ',' || (x ->> 'hide_reference')) from jsonb_array_elements(public.cms_shell('web') -> 'sites') x),
  array['true,true', 'true,true'], 'page titles on and the plugin reference hidden, in every language');
select is(public.cms_shell('web') #>> '{sites,0,logo_dark}', pg_temp.attach_key('pages/_attachments/logo-dark.svg'), 'the dark logo: its Storage key, as logo has');
select is(split_part(public.cms_shell('web') ->> 'theme_css', E'\n', 1),
  '@font-face{font-family:"Lora";src:url("cms-media:' || pg_temp.attach_key('pages/_attachments/Lora.woff2') || '") format("woff2");font-display:swap}',
  'a vault font: an @font-face with its Storage key for the website to sign');
select is(split_part(public.cms_shell('web') ->> 'theme_css', E'\n', 2),
  '@font-face{font-family:"DM Sans";src:url("https://fonts.example.com/dm-sans.woff2") format("woff2");font-display:swap}',
  'a web font: its address as it is; a missing file and a note are left out');
select ok(split_part(public.cms_shell('web') ->> 'theme_css', E'\n', 3) like ':root{%--font-body:"DM Sans", sans-serif;--font-display:"Lora", sans-serif;--font-code:"Gone", monospace}',
  'the kinds of text name the families');
select is((select array_agg(o.name order by o.name) from storage.objects o where cms.is_readable_object(o.name)
           and o.name in (pg_temp.attach_key('pages/_attachments/Lora.woff2'), pg_temp.attach_key('pages/_attachments/logo-dark.svg'),
                          pg_temp.attach_key('pages/_attachments/Unused.woff2'))),
  (select array_agg(k order by k) from unnest(array[pg_temp.attach_key('pages/_attachments/Lora.woff2'), pg_temp.attach_key('pages/_attachments/logo-dark.svg')]) k),
  'anyone may download the font file and the dark logo the settings name, not another font file');
select is(cms.is_readable_object(pg_temp.attach_key('pages/_attachments/secret.pdf')), false,
  'a .pdf named as a font file, with custom fonts on, is not readable');
reset role;
-- and should a font link ever reach a file that is no font file, it stays unreadable (the resolved file's extension)
insert into cms.config_links (site, site_key, owner, kind, position, label, target, target_file, status)
select s.vault_id, s.key, s.user_id, 'font', 99, 'Secret', 'pages/_attachments/secret.pdf', 'w1::pages/_attachments/secret.pdf', 'ok'
from cms.sites s where s.vault_id = 'w1';
set local role anon;
select is(cms.is_readable_object(pg_temp.attach_key('pages/_attachments/secret.pdf')), false,
  'a font link to a file that is no .woff2, .woff, .ttf or .otf does not make it readable');
reset role;
delete from cms.config_links where site = 'w1' and position = 99 and kind = 'font';
select is((select array_agg(message order by message) from public.cms_issues where site = 'web' and (message like 'Font%' or message like '%dark logo%')),
  array['Font Gone: "pages/_attachments/Gone.woff2" does not exist.'],
  'a font file that is missing is an issue; a note or a .pdf named as a font file is no font file at all (its file is '''')');
-- custom fonts off: no @font-face, no family, and the font file is no longer readable for that
select pg_temp.settings(jsonb_set(jsonb_set(pg_temp.config(),
  '{theme,customFonts}', '{"enabled": false, "fonts": [{"name": "Lora", "source": "file", "file": "pages/_attachments/Lora.woff2"}]}'),
  '{theme,fonts}', '{"headings": "custom:Lora"}'));
set local role anon;
select ok(public.cms_shell('web') ->> 'theme_css' not like '%font-face%' and public.cms_shell('web') ->> 'theme_css' not like '%Lora%',
  'custom fonts off: no @font-face and no custom family');
select is(cms.is_readable_object(pg_temp.attach_key('pages/_attachments/Lora.woff2')), false, 'and the font file is not readable for it');
reset role;
select pg_temp.settings(pg_temp.config());

-- ---------------------------------------------------------------------------------------------
-- cms_sitemap, cms_feed
-- ---------------------------------------------------------------------------------------------
create temp table xml_out (name text primary key, body text) on commit drop;
grant all on xml_out to anon, authenticated;
set local role anon;
insert into xml_out values ('sitemap', pg_temp.text(public.cms_sitemap('web')));
select is(current_setting('response.headers')::jsonb,
  '[{"Content-Type": "application/xml; charset=utf-8"}, {"Cache-Control": "public, max-age=600"}]',
  'cms_sitemap answers application/xml, cached for ten minutes');
select ok((select body from xml_out where name = 'sitemap') like
  E'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n%</urlset>\n',
  'a sitemap document');
select ok((select body from xml_out where name = 'sitemap') like '%<url><loc>https://crumb.example/en/about</loc><lastmod>____-__-__T__:__:__Z</lastmod>%',
  'with absolute addresses and lastmod');
select ok((select body from xml_out where name = 'sitemap') like
  '%<loc>https://crumb.example/en/about</loc>%<xhtml:link rel="alternate" hreflang="de" href="https://crumb.example/de/ueber"/><xhtml:link rel="alternate" hreflang="en" href="https://crumb.example/en/about"/><xhtml:link rel="alternate" hreflang="x-default" href="https://crumb.example/en/about"/></url>%',
  'translations as hreflang alternates, x-default on the main language''s');
select ok((select body from xml_out where name = 'sitemap') like
  '%<loc>https://crumb.example/de/posts</loc><xhtml:link rel="alternate" hreflang="de" href="https://crumb.example/de/posts"/><xhtml:link rel="alternate" hreflang="en" href="https://crumb.example/en/posts"/><xhtml:link rel="alternate" hreflang="x-default" href="https://crumb.example/en/posts"/></url>%',
  'and a listing''s other languages');
select ok((select body from xml_out where name = 'sitemap') like '%<loc>https://crumb.example/en/posts</loc>%'
          and (select body from xml_out where name = 'sitemap') like '%<loc>https://crumb.example/de/posts</loc>%'
          and (select body from xml_out where name = 'sitemap') like '%<loc>https://crumb.example/en/posts/hello</loc>%',
  'the listings and the posts');
select is((select array_agg(w order by w) from unnest(array['/en/draft', '/en/members', '/en/hidden', '/en/posts/wip', '/en/posts/club',
                                                          '/en/posts/quiet', '/en/posts/later']) w
           where (select body from xml_out where name = 'sitemap') like '%' || w || '<%'),
  null, 'no draft, members-only, noindex or scheduled address');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select ok(pg_temp.text(public.cms_sitemap('web', 'a-key')) not like '%/en/draft<%', 'also not when the editor asks');
reset role;
select pg_temp.sign_out();
set local role anon;
select is(cms.xml(E'a\x01b\x0bc\x1fd\uffffe\tf\ng'), E'abcde\tf\ng', 'text in XML loses the characters XML 1.0 does not allow');
select is(pg_temp.text(public.cms_sitemap('nowhere')),
  E'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n</urlset>\n',
  'an unknown site: an empty sitemap');

insert into xml_out values ('feed', pg_temp.text(public.cms_feed('web', 'en', null)));
select is(current_setting('response.headers')::jsonb,
  '[{"Content-Type": "application/rss+xml; charset=utf-8"}, {"Cache-Control": "public, max-age=600"}]',
  'cms_feed answers application/rss+xml');
select ok((select body from xml_out where name = 'feed') like
  E'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Crumb &amp; Co</title><link>https://crumb.example/en</link><description>Bread</description><language>en</language><lastBuildDate>%',
  'an RSS channel with the site''s title in the language');
select ok((select body from xml_out where name = 'feed') like
  '%<item><title>Hello &amp; welcome</title><link>https://crumb.example/en/posts/hello</link><guid isPermaLink="true">https://crumb.example/en/posts/hello</guid><pubDate>Fri, 02 Jan 2026 00:00:00 +0000</pubDate><description>The first post &lt;b&gt;</description></item>%<title>Older</title>%',
  'the posts, newest first, escaped');
select is((select array_agg(w order by w) from unnest(array['Wip', 'Club', 'Quiet', 'Later', 'About']) w
           where (select body from xml_out where name = 'feed') like '%<title>' || w || '</title>%'),
  null, 'no draft, members-only, noindex, scheduled post, and no page');
select ok(pg_temp.text(public.cms_feed('web', 'de')) not like '%<item>%', 'a language without posts: no items');
select ok(pg_temp.text(public.cms_feed('nowhere', 'en')) not like '%<item>%', 'an unknown site: no items');
reset role;

-- ---------------------------------------------------------------------------------------------
-- change broadcasts
-- ---------------------------------------------------------------------------------------------
select is(pg_temp.last('cms:web'), '{"all": true}', 'registering a site tells its readers that everything changed');
select is((select private from realtime.messages where topic = 'cms:web' order by inserted_at desc limit 1), true,
  'on the public topic, as a private message: only the database sends on it');
select is((select private from realtime.messages where topic = 'cms-edit:web' order by inserted_at desc limit 1), true,
  'and on the editors'' private topic');

delete from realtime.messages;
select pg_temp.put('pages/About.md', '{"title": "About us", "draft": false}');
select is(pg_temp.sent('cms:web'), '[{"paths": ["/en/about"], "bases": []}]', 'a changed public page: its address, to everyone');
select is(pg_temp.sent('cms-edit:web'), '[{"paths": ["/en/about"], "bases": []}]', 'and to the editors');

delete from realtime.messages;
select pg_temp.put('pages/Draft.md', '{"title": "Draft 2"}');
select pg_temp.put('pages/Members.md', '{"title": "Members 2", "draft": false, "access": "members"}');
select pg_temp.put('content/posts/Wip.md', '{"title": "Wip 2", "date": "2025-06-01"}');
select is(pg_temp.count('cms:web'), 0::bigint, 'a draft or members-only change is never sent to everyone');
select is(pg_temp.sent('cms-edit:web'),
  '[{"paths": ["/en/draft"], "bases": []}, {"paths": ["/en/members"], "bases": []}, {"paths": ["/en/posts/wip"], "bases": ["posts"]}]',
  'the editors hear of each, with the listing that changed');

delete from realtime.messages;
select pg_temp.put('content/posts/Hello.md', '{"title": "Hello again", "date": "2026-01-02", "draft": false, "description": "The first post <b>"}');
select is(pg_temp.sent('cms:web'), '[{"paths": ["/en/posts/hello"], "bases": ["posts"]}]', 'a changed post: its address and its listing');
delete from realtime.messages;
select pg_temp.put('pages/About.md', '{"title": "About us", "draft": true}');
select is(pg_temp.sent('cms:web'), '[{"paths": ["/en/about"], "bases": []}]',
  'a page that is no longer published: its address, which everyone could read until now');
delete from realtime.messages;
update public.vault_files set deleted = true where id = 'w1::pages/Hidden.md';
select is(pg_temp.sent('cms:web'), '[{"paths": ["/en/hidden"], "bases": []}]', 'a deleted page: its old address');
delete from realtime.messages;
update public.vault_files set mtime = 1 where id = 'w1::pages/Ueber.md';
select is(pg_temp.count('cms-edit:web'), 0::bigint, 'a file synced again unchanged: nothing is sent');

-- the editors' topic: our policy on realtime.messages
insert into realtime.messages (topic, extension, payload, event, private) values ('cms-edit:web', 'broadcast', '{}', 'changed', true);
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local realtime.topic to 'cms-edit:web';
set local role authenticated;
select is((select count(*) from realtime.messages where topic = 'cms-edit:web'), 1::bigint, 'the site''s editor receives the editors'' topic');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is((select count(*) from realtime.messages where topic = 'cms-edit:web'), 0::bigint, 'another signed-in user does not');
reset role;
select ok(cms.can_receive('cms:web') and not cms.can_receive('cms:nowhere') and not cms.can_receive('cms-edit:nowhere')
          and not cms.can_receive('other:web') and not cms.can_receive(null),
  'the policy covers only the topics of existing sites');
select pg_temp.sign_out();
insert into realtime.messages (topic, extension, payload, event, private) values ('cms:web', 'broadcast', '{}', 'changed', true);
set local realtime.topic to 'cms:web';
set local role anon;
select ok((select count(*) from realtime.messages where topic = 'cms:web') > 0, 'anyone receives the public topic');
reset role;
set local realtime.topic to 'cms-edit:web';
set local role anon;
select is((select count(*) from realtime.messages where topic = 'cms-edit:web'), 0::bigint, 'but not the editors''');
reset role;
reset realtime.topic;
select is((select array_agg(cmd::text) from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname like 'CMS%'),
  array['SELECT'], 'receive only: nobody may send on the CMS topics but the database');

-- the changes of a transaction are noted in a temporary table, not in a setting that grows with each file
select is(current_setting('cms.changed', true), null, 'no setting cms.changed');
select ok(to_regclass('pg_temp.cms_changed') is not null and not exists (select 1 from pg_temp.cms_changed),
  'but the transaction''s table cms_changed, emptied by the broadcast');
delete from realtime.messages;
select cms.reprocess('w1');
select is(pg_temp.sent('cms:web'), '[{"all": true}]', 'a rebuild notes no single change: it sends that everything changed');

-- cms_note_paths: from a note to its address, for the site's editors only
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select set_has($$select file_path, path, lang from public.cms_note_paths('web')$$,
  $$values ('pages/About.md', '/en/about', 'en'), ('content/posts/Hello.md', '/en/posts/hello', 'en'),
           ('pages/Ueber.md', '/de/ueber', 'de'), ('pages/Draft.md', '/en/draft', 'en')$$,
  'cms_note_paths: the editor gets the address of a page, a content entry, a German note and a draft');
select is((select count(*) from public.cms_note_paths('web') where file_path not like 'pages/%' and file_path not like 'content/%'),
  0::bigint, 'cms_note_paths: only notes with an address');
select is((select count(*) from public.cms_note_paths('nowhere')), 0::bigint, 'cms_note_paths: an unknown site has no rows');
select is((select count(*) from public.cms_note_paths('w1')), 0::bigint, 'cms_note_paths: the vault id is not the site key: no rows');
reset role;
-- a collection with its own pages (authors, public) and one without (audience, not public)
select pg_temp.settings(jsonb_set(pg_temp.config(), '{collections,items}', (pg_temp.config() #> '{collections,items}') ||
  '[{"name": "audience", "folder": "audience", "kind": "entries", "public": false, "route": "audience", "nested": false, "properties": []}]'));
select pg_temp.put('collections/authors/Ada.md', '{"title": "Ada", "draft": false}');
select pg_temp.put('collections/audience/Beginner.md', '{"title": "Beginner", "draft": false}');
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select results_eq($$select file_path from public.cms_note_paths('web') where file_path like 'collections/%'$$,
  $$values ('collections/authors/Ada.md')$$,
  'cms_note_paths: a collection entry with its own page is listed, one without (route_base null) is not');
reset role;
select pg_temp.sign_out();
update public.vault_files set deleted = true where path in ('collections/authors/Ada.md', 'collections/audience/Beginner.md');
select pg_temp.settings(pg_temp.config());
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is((select count(*) from public.cms_note_paths('web')), 0::bigint, 'cms_note_paths: a member who is not an editor gets none');
reset role;
select pg_temp.sign_out();
set local role anon;
select is((select count(*) from public.cms_note_paths('web')), 0::bigint, 'cms_note_paths: anyone not signed in gets none');
select lives_ok($$select * from public.cms_note_paths('nowhere') union all select * from public.cms_note_paths(null)$$,
  'cms_note_paths: an unknown site is no error');
reset role;

-- cms_site_key: the key a vault is registered under (w1 is the site 'web', not 'w1'), for its owner only
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000a1');
set local role authenticated;
select is(public.cms_site_key('w1'), 'web', 'cms_site_key: the owner gets the key the vault is registered under');
select is(public.cms_site_key('w9'), null, 'cms_site_key: a vault that is not registered has none');
select lives_ok($$select public.cms_site_key(null)$$, 'cms_site_key: a null is no error');
reset role;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
set local role authenticated;
select is(public.cms_site_key('w1'), null, 'cms_site_key: another user gets nothing for the vault');
reset role;
select pg_temp.sign_out();
set local role anon;
select is(public.cms_site_key('w1'), null, 'cms_site_key: anyone not signed in gets nothing');
reset role;
select matches(pg_get_functiondef('public.cms_site_key(text)'::regprocedure), 'cms\.site_key\(p_vault\)',
  'cms_site_key: the mapping is cms.site_key''s (one mapping in SQL)');

-- live off: nothing is sent, also not when the settings change
delete from realtime.messages;
select pg_temp.settings(jsonb_set(pg_temp.config(), '{live}', 'false'));
select pg_temp.put('pages/About.md', '{"title": "About", "draft": false}');
select is((select count(*) from realtime.messages), 0::bigint, 'with live off nothing is sent');
select is((select live from cms.site_info where site = 'w1' and main), false, 'and cms_shell says so');
select pg_temp.settings(pg_temp.config());
select is(pg_temp.last('cms:web'), '{"all": true}', 'live on again: changed settings change everything');

-- a sync never fails for a broadcast: realtime.send failing or missing
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
language plpgsql as $$ begin raise exception 'broken'; end $$;
select lives_ok($$select pg_temp.put('pages/About.md', '{"title": "About (failing realtime)", "draft": false}')$$,
  'a failing realtime.send does not fail the sync');
select is((select title from cms.entries where file_path = 'pages/About.md' and site = 'w1'), 'About (failing realtime)', 'the note is processed');
drop function realtime.send(jsonb, text, text, boolean);
select lives_ok($$select pg_temp.put('pages/About.md', '{"title": "About (no realtime)", "draft": false}')$$,
  'without realtime.send the sync works');
select lives_ok($$select cms.reprocess('w1')$$, 'and so does a rebuild');
select is((select count(*) from cms.issues where site = 'w1' and code = 'error'), 0::bigint, 'and nothing is reported as an error');

select * from finish();
rollback;
