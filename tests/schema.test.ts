import { describe, expect, it } from 'vitest';
import { registerSiteSql } from '../src/register';
import { PROPERTIES } from '../src/schema/properties';
import { baseName, contentPath, isConflictCopy, resolveType, slugify, validateNote } from '../src/schema/validate';

// The slug, type and conflict-copy examples are mirrored in supabase/tests/010_rules.sql.

describe('slugify', () => {
	it.each([
		['Hello World', 'hello-world'],
		['  Über Größe & Maß  ', 'ueber-groesse-mass'],
		['a__b--c', 'a-b-c'],
		['2026 Review!', '2026-review'],
		['Çà et là', 'et-l'],
	])('%s → %s', (input, expected) => {
		expect(slugify(input)).toBe(expected);
	});
});

describe('paths', () => {
	it('strips folders and extension', () => {
		expect(baseName('content/posts/My Note.md')).toBe('My Note');
	});
	it('is relative to the content root', () => {
		expect(contentPath('content/posts/a.md', 'content')).toBe('posts/a.md');
		expect(contentPath('contents/a.md', 'content')).toBeNull();
		expect(contentPath('a.md', '')).toBe('a.md');
	});
	it('detects conflict copies', () => {
		expect(isConflictCopy('content/posts/My note (conflict iPhone 2026-11-20 1405).md')).toBe(true);
		expect(isConflictCopy('content/posts/My note (conflict).md')).toBe(false);
	});
});

describe('resolveType', () => {
	it('prefers a valid type property', () => {
		expect(resolveType('Page', 'content/posts/a.md', 'content')).toBe('page');
	});
	it('rejects an unknown type property', () => {
		expect(resolveType('doc', 'content/posts/a.md', 'content')).toBeNull();
	});
	it('defaults from the folder, then to page', () => {
		expect(resolveType(undefined, 'content/posts/2026/a.md', 'content')).toBe('post');
		expect(resolveType(undefined, 'content/about.md', 'content')).toBe('page');
		expect(resolveType(undefined, 'content/misc/a.md', 'content')).toBe('page');
		expect(resolveType(undefined, 'notes/a.md', 'content')).toBeNull();
	});
});

describe('validateNote', () => {
	const ok = { title: 'A', date: '2026-12-19', slug: 'a', draft: false };
	it('accepts a complete note', () => {
		expect(validateNote(ok, 'content/posts/a.md', 'content')).toEqual([]);
	});
	it('reports each problem by code', () => {
		const codes = validateNote({ type: 'doc', date: 'soon', slug: 'Not A Slug' }, 'content/posts/a.md', 'content').map((i) => i.code);
		expect(codes).toEqual(['unknown-type', 'missing-title', 'bad-date', 'bad-slug']);
	});
	it('reports only the location for a note outside the content folder', () => {
		expect(validateNote({}, 'notes/a.md', 'content').map((i) => i.code)).toEqual(['not-in-content-root']);
	});
});

describe('schema', () => {
	it('has unique, flat property names', () => {
		const names = PROPERTIES.map((p) => p.name);
		expect(new Set(names).size).toBe(names.length);
		expect(names.every((n) => /^[A-Za-z]+$/.test(n))).toBe(true);
	});
});

describe('registerSiteSql', () => {
	it('quotes its arguments as SQL literals', () => {
		expect(registerSiteSql('0123456789ab', "it's/content")).toBe("select cms.register_site('0123456789ab', 'it''s/content');\n");
	});
});
