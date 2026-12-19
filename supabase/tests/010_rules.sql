-- The pure rules. The examples mirror tests/schema.test.ts (the plugin's side of the same rules).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select plan(21);

select is(cms.slugify('Hello World'), 'hello-world', 'slugify: spaces');
select is(cms.slugify('  Über Größe & Maß  '), 'ueber-groesse-mass', 'slugify: umlauts');
select is(cms.slugify('a__b--c'), 'a-b-c', 'slugify: runs');
select is(cms.slugify('2026 Review!'), '2026-review', 'slugify: digits');
select is(cms.slugify('Çà et là'), 'et-l', 'slugify: other letters are dropped');

select is(cms.base_name('content/posts/My Note.md'), 'My Note', 'base_name');
select ok(cms.is_conflict_copy('content/posts/My note (conflict iPhone 2026-11-20 1405).md'), 'conflict copy');
select ok(not cms.is_conflict_copy('content/posts/My note (conflict).md'), 'not a conflict copy');

select is(cms.resolve_type('Page', 'posts/a.md'), 'page', 'type property wins');
select is(cms.resolve_type('doc', 'posts/a.md'), null, 'unknown type property');
select is(cms.resolve_type(null, 'posts/2026/a.md'), 'post', 'type from the posts folder');
select is(cms.resolve_type('', 'about.md'), 'page', 'type defaults to page');
select is(cms.resolve_type(null, 'misc/a.md'), 'page', 'other folders are pages');

select is(cms.unquote('"[[a.png]]"'), '[[a.png]]', 'unquote: double quotes');
select is(cms.unquote(' plain '), 'plain', 'unquote: nothing to take off');

select is(cms.to_date('2026-12-19'), '2026-12-19 00:00:00+00'::timestamptz, 'date');
select is(cms.to_date('soon'), null, 'not a date');
select is(cms.to_date('2026-13-45'), null, 'impossible date');

select is(cms.body(E'---\ntitle: A\n---\nHello\n\n---\n\nrule'), E'Hello\n\n---\n\nrule', 'body: frontmatter off, a later rule stays');
select is(cms.body(E'Hello\n---\nnot frontmatter\n---\n'), E'Hello\n---\nnot frontmatter\n---\n', 'body: frontmatter only on line one');
select is(cms.body(E'---\r\ntitle: A\r\n---\r\nHello'), 'Hello', 'body: CRLF');

select * from finish();
rollback;
