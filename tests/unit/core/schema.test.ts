import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { locate } from '../../../src/core/location/locate';
import { ICON_IMAGE_RE, parseLink, propertyValues, unresolvedCode } from '../../../src/core/rules/links';
import { baseName, isConflictCopy, slugify } from '../../../src/core/rules/slug';
import { MEDIA_TYPES, PROPERTIES } from '../../../src/core/schema/properties';
import { SETUP_SQL } from '../../../src/core/sql/bundle';
import { validateNote } from '../../../src/core/schema/validate';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { normalizeSettings } from '../../../src/core/settings/normalize';
import type { CmsSettings } from '../../../src/core/settings/types';
import { registerSiteSql } from '../../../src/core/sql/register';

// The slug, conflict-copy, link and locate examples are mirrored in supabase/tests/010_rules.sql.

const settings: CmsSettings = normalizeSettings({
	...structuredClone(DEFAULT_SETTINGS),
	collections: {
		...structuredClone(DEFAULT_SETTINGS.collections),
		items: [
			...structuredClone(DEFAULT_SETTINGS.collections.items),
			{ name: 'audience', properties: [{ name: 'level', type: 'number' }, { name: 'since', type: 'date' }] },
		],
	},
});
const at = (path: string) => locate(path, settings);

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
	it('detects conflict copies', () => {
		expect(isConflictCopy('content/posts/My note (conflict iPhone 2026-11-20 1405).md')).toBe(true);
		expect(isConflictCopy('content/posts/My note (conflict).md')).toBe(false);
	});
});

describe('parseLink', () => {
	it.each([
		['[[Note#Head|Alias]]', { target: 'Note', heading: 'Head', label: 'Alias', size: null, embed: false }],
		['![[img one.png|A cat|300]]', { target: 'img one.png', heading: null, label: 'A cat', size: '300', embed: true }],
		['![[a.png|300x200]]', { target: 'a.png', heading: null, label: null, size: '300x200', embed: true }],
		['"[[x]]"', { target: 'x', heading: null, label: null, size: null, embed: false }],
		['[x]', { target: 'x', heading: null, label: null, size: null, embed: false }],
		['[t](../a%20b.md#Sec)', { target: '../a b.md', heading: 'Sec', label: 't', size: null, embed: false }],
		['![alt](<my img.png>)', { target: 'my img.png', heading: null, label: 'alt', size: null, embed: true }],
		['media/cover.png', { target: 'media/cover.png', heading: null, label: null, size: null, embed: false }],
	])('%s', (input, expected) => {
		expect(parseLink(input)).toEqual(expected);
	});
	it('returns URLs as such and nothing for a heading-only link', () => {
		expect(parseLink('https://e.com/x.png')).toEqual({ url: 'https://e.com/x.png' });
		expect(parseLink('[site](https://e.com)')).toEqual({ url: 'https://e.com' });
		expect(parseLink('[[#Heading]]')).toBeNull();
	});
});

describe('propertyValues', () => {
	it('reads an unquoted [[x]] (a nested list in YAML) as the link x, as the database does', () => {
		expect(propertyValues([['beginner']])).toEqual(['[[beginner]]']);
		expect(propertyValues([['Ada'], ['Grace']])).toEqual(['[[Ada]]', '[[Grace]]']);
		expect(propertyValues('[[x]]')).toEqual(['[[x]]']);
		expect(propertyValues(['a', 3, null])).toEqual(['a']);
		expect(propertyValues(null)).toEqual([]);
	});
});

describe('validateNote', () => {
	const ok = { title: 'A', date: '2026-12-19', slug: 'a', draft: false, description: 'A description that is long enough for search results.' };
	const post = at('content/posts/a.md');
	it('accepts a complete note', () => {
		expect(validateNote(ok, post, settings)).toEqual([]);
	});
	it('reports each problem by code', () => {
		const codes = validateNote({ type: 'doc', date: 'soon', expires: 'never', slug: 'Not A Slug' }, post, settings).map((i) => i.code);
		expect(codes).toEqual(['not-registered', 'missing-title', 'bad-date', 'bad-date', 'bad-slug', 'missing-description']);
	});
	it('accepts access public or members and reports anything else, which the database reads as members', () => {
		expect(validateNote({ ...ok, access: 'members' }, post, settings)).toEqual([]);
		expect(validateNote({ ...ok, access: 'public' }, post, settings)).toEqual([]);
		expect(validateNote({ title: 'Ada', access: 'members' }, at('collections/authors/ada.md'), settings)).toEqual([]);
		expect(validateNote({ ...ok, access: 'Members' }, post, settings).map((i) => i.code)).toEqual(['bad-value']);
		expect(validateNote({ ...ok, access: true }, post, settings).map((i) => i.code)).toEqual(['bad-value']);
	});
	it('checks pages and content for search engines, not collection entries', () => {
		const codes = validateNote({ title: 'x'.repeat(61), description: 'short' }, post, settings).map((i) => i.code);
		expect(codes).toEqual(['missing-date', 'title-length', 'description-length']);
		// without a title the file name counts, as in cms.process_file
		expect(validateNote({ description: 'd'.repeat(80) }, at(`pages/${'n'.repeat(61)}.md`), settings).map((i) => i.code)).toEqual(['missing-title', 'title-length']);
		expect(validateNote({ title: 'Ada' }, at('collections/authors/ada.md'), settings)).toEqual([]);
		expect(validateNote({ title: 'About' }, at('pages/about.md'), settings).map((i) => i.code)).toEqual(['missing-description']);
	});
	it('knows the properties of the area: registered link properties, typed collection properties', () => {
		// content nests by folder, so up is not a content property; menus are made in the settings, so menu is no property
		expect(validateNote({ ...ok, up: '[[Book]]' }, post, settings).map((i) => i.code)).toEqual(['not-registered']);
		expect(validateNote({ ...ok, menu: false }, post, settings).map((i) => i.code)).toEqual(['not-registered']);
		// created and updated come from the database (cms.notes, cms.revisions), so neither is a property or checked as a date
		expect(validateNote({ ...ok, updated: 'soon' }, post, settings).map((i) => i.code)).toEqual(['not-registered']);
		expect(validateNote({ ...ok, created: '2026-01-01' }, post, settings).map((i) => i.code)).toEqual(['not-registered']);
		expect(validateNote({ ...ok, up: '[[Home]]' }, at('pages/a.md'), settings)).toEqual([]);
		expect(validateNote({ ...ok, menu: false }, at('pages/a.md'), settings).map((i) => i.code)).toEqual(['not-registered']);
		expect(validateNote({ ...ok, authors: ['[[Ada]]'], category: '[[News]]' }, post, settings)).toEqual([]);
		expect(validateNote({ ...ok, authors: ['[[Ada]]'] }, at('pages/a.md'), settings).map((i) => i.code)).toEqual(['not-registered']);
		expect(validateNote({ title: 'Expert', level: 3, since: '2026-01-01', tags: ['team'] }, at('collections/audience/expert.md'), settings)).toEqual([]);
		expect(validateNote({ title: 'Expert', level: 'high', since: 'soon' }, at('collections/audience/expert.md'), settings).map((i) => i.message)).toEqual([
			'level is not a valid number value; it is left out.',
			'since is not a valid date value; it is left out.',
		]);
	});
	it('ignores properties that Obsidian and the optional plugins write', () => {
		expect(validateNote({ ...ok, cssclasses: ['wide'], cover_shape: 'circle' }, post, settings)).toEqual([]);
	});
	it('wants alternative text for images, from the note or a media note', () => {
		const fm = { ...ok, cover: '[[c.png]]' };
		const embeds = [{ target: 'a.png', label: null }, { target: 'b.png', label: 'B' }, { target: 'doc.pdf', label: null }];
		expect(validateNote(fm, post, settings, embeds).map((i) => i.message)).toEqual([
			'cover has no coverAlt.',
			'The image a.png has no alternative text (![[file|text]]).',
		]);
		expect(validateNote(fm, post, settings, embeds, () => true)).toEqual([]);
		expect(validateNote({ ...ok, cover: '[[c.png|A loaf]]' }, post, settings)).toEqual([]);
	});
	it('checks media notes by their own properties', () => {
		expect(validateNote({ file: '[[a.png]]', alt: 'A cat', width: 10, height: 10 }, at('collections/media/a.md'), settings)).toEqual([]);
	});
	it('reports only that a note outside the CMS folders is not published', () => {
		expect(validateNote({}, null, settings).map((i) => i.code)).toEqual(['not-processed']);
	});
});

describe('schema', () => {
	it('has unique, flat property names', () => {
		const names = PROPERTIES.map((p) => p.name);
		expect(new Set(names).size).toBe(names.length);
		expect(names.every((n) => /^[A-Za-z]+$/.test(n))).toBe(true);
	});
	it("describes the properties in the user's words: for example, not e.g.", () => {
		expect(PROPERTIES.filter((p) => /\be\.g\.|\bi\.e\./.test(p.description)).map((p) => p.name)).toEqual([]);
		expect(PROPERTIES.find((p) => p.name === 'lang')?.description).toBe('Language (for example en, de). Defaults to the main language in the settings.');
	});
	// The docs live in the local synced vault (gitignored), so this runs only where it exists.
	const buildingBlocks = new URL('../../../vault/pages/Docs/Architecture/Building block view.md', import.meta.url);
	it.skipIf(!existsSync(buildingBlocks))('documents every property on the Architecture page Building block view', () => {
		const doc = readFileSync(buildingBlocks, 'utf8');
		expect(PROPERTIES.filter((p) => !doc.includes(`| \`${p.name}\` |`)).map((p) => p.name)).toEqual([]);
	});
	it('treats an icon file name as an image with the same extensions as cms.add_refs', () => {
		const sql = SETUP_SQL;
		expect(sql).toContain(`p.value !~* '${ICON_IMAGE_RE.source}'`);
		expect(ICON_IMAGE_RE.test('logo.PNG')).toBe(true);
		expect(ICON_IMAGE_RE.test('photo.heic')).toBe(false);
	});

	it('reports an unresolved embed of a file as missing media and a plain link as broken, as cms.rebuild does', () => {
		expect(unresolvedCode('menu.pdf', true)).toBe('missing-media');
		expect(unresolvedCode('menu.pdf', false)).toBe('broken-link');
		expect(unresolvedCode('Nowhere', true)).toBe('broken-link');
	});

	it('has the same media types as cms.media_types in the setup SQL', () => {
		const sql = SETUP_SQL;
		const rows = [...sql.matchAll(/\('([a-z0-9]+)', '([^']+)', '(image|video|audio|document|other)'\)/g)].map((m) => [m[1], m[2], m[3]]);
		expect(rows).toEqual(Object.entries(MEDIA_TYPES).map(([ext, [mime, kind]]) => [ext, mime, kind]));
	});
});

describe('registerSiteSql', () => {
	it('quotes its arguments as SQL literals', () => {
		expect(registerSiteSql("01234567'9ab")).toBe("select cms.register_site('01234567''9ab');\n");
	});
});
