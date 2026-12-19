import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { attachmentsFolder, cleanFolder, codeProblem, configuredFolders, DEFAULT_SETTINGS, homeFolder, isDefault, isFolderNote, languageName, locate, mainLanguage, nameProblem, newBase, newCollection, newLanguage, newMenu, normalizeSettings, valueFits } from '../src/config';

// The locate examples are mirrored in supabase/tests/010_rules.sql (cms.locate).

describe('normalizeSettings', () => {
	it('gives the defaults for no settings and for version 1 ({ contentRoot })', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(normalizeSettings({ contentRoot: 'content' })).toEqual(DEFAULT_SETTINGS);
	});
	it('matches supabase/fixtures/settings.json, the defaults the database tests use', () => {
		const fixture: unknown = JSON.parse(readFileSync(new URL('../supabase/fixtures/settings.json', import.meta.url), 'utf8'));
		expect(fixture).toEqual(DEFAULT_SETTINGS);
	});
	it('installs exactly the defaults', () => {
		const s = DEFAULT_SETTINGS;
		expect(s.site.languages.map((l) => l.code)).toEqual(['en']);
		expect(s.menus).toEqual([{ key: 'main', pages: true, items: [] }]);
		expect(s.content.bases.map((b) => [b.name, b.properties.map((p) => p.name)])).toEqual([['posts', ['authors', 'category']]]);
		expect(s.collections.items.map((c) => [c.name, c.kind, c.properties.map((p) => p.name)])).toEqual([
			['authors', 'entries', ['links']], ['categories', 'entries', ['links']], ['media', 'media', ['links']],
		]);
		expect(s.pages.properties).toEqual([]);
	});
	it('puts deleted defaults back and forces their fixed fields', () => {
		const s = normalizeSettings({
			menus: [{ key: 'footer' }],
			content: { bases: [{ name: 'news' }, { name: 'posts', properties: [{ name: 'audience', collection: 'audience' }, { name: 'category', collection: 'x', multiple: true }] }] },
			collections: { items: [{ name: 'audience', properties: [{ name: 'links', type: 'number' }] }] },
		});
		expect(s.menus.map((m) => m.key)).toEqual(['main', 'footer']);
		// the user's order stays; missing defaults go in front
		expect(s.content.bases.map((b) => b.name)).toEqual(['news', 'posts']);
		expect(s.content.bases[1]?.properties).toEqual([
			{ name: 'authors', collection: 'authors', multiple: true },
			{ name: 'audience', collection: 'audience', multiple: false },
			{ name: 'category', collection: 'categories', multiple: false },
		]);
		expect(s.collections.items.map((c) => c.name)).toEqual(['authors', 'categories', 'media', 'audience']);
		expect(s.collections.items[3]?.properties).toEqual([{ name: 'links', type: 'multitext' }]);
	});
	it('keeps what is valid and repairs the rest', () => {
		const s = normalizeSettings({
			pages: { folder: '/site//pages/', properties: [{ name: ' audience ', collection: 'audience' }, { name: '' }] },
			menus: [{ key: 'main', items: [{ target: '[[Home]]', order: 5 }, { target: 'https://e.com', order: 'x' }] }, { key: '' }],
			collections: { items: [{ name: 'audience', properties: [{ name: 'level', type: 'weird' }] }, { name: 'media', kind: 'entries', public: true }, { name: 'tags', kind: 'media' }] },
		});
		expect(s.pages.folder).toBe('site/pages');
		expect(s.pages.properties).toEqual([{ name: 'audience', collection: 'audience', multiple: false }]);
		expect(s.menus).toEqual([{ key: 'main', pages: true, items: [{ label: '', target: '[[Home]]', order: 5, lang: '' }, { label: '', target: 'https://e.com', order: 20, lang: '' }] }]);
		expect(s.collections.items.find((c) => c.name === 'audience')).toMatchObject({ kind: 'entries', public: false, properties: [{ name: 'links', type: 'multitext' }, { name: 'level', type: 'text' }] });
		// only the collection named media is the media collection
		expect(s.collections.items.find((c) => c.name === 'media')).toMatchObject({ kind: 'media', public: false });
		expect(s.collections.items.find((c) => c.name === 'tags')).toMatchObject({ kind: 'entries' });
	});
	it('migrates version 2: the site title becomes the main language entry, menu items get an order', () => {
		const s = normalizeSettings({
			version: 2,
			site: { title: 'Demo', description: 'A demo', mainLanguage: 'EN', languages: [{ code: 'De', title: 'Demo DE' }] },
			menus: [{ key: 'main', lang: 'de', items: [{ target: '[[Home]]', level: 0 }, { label: 'Blog', target: 'posts', level: 1 }] }],
		});
		expect(s.version).toBe(3);
		expect(mainLanguage(s)).toBe('en');
		expect(s.site.languages).toEqual([{ code: 'en', name: '', title: 'Demo', description: 'A demo' }, { code: 'de', name: '', title: 'Demo DE', description: '' }]);
		expect(s.menus[0]?.items).toEqual([{ label: '', target: '[[Home]]', order: 10, lang: 'de' }, { label: 'Blog', target: 'posts', order: 20, lang: 'de' }]);
	});
	it('gives a base or collection without a route its name in lower case as route, as newBase does', () => {
		const s = normalizeSettings({ content: { bases: [{ name: 'Recipes' }] }, collections: { items: [{ name: 'Audience', public: true }] } });
		expect(s.content.bases.find((b) => b.name === 'Recipes')?.route).toBe('recipes');
		expect(s.collections.items.find((c) => c.name === 'Audience')?.route).toBe('audience');
	});
	it('makes the first language the main one, whichever it is', () => {
		const s = normalizeSettings({ site: { languages: [{ code: 'FR', name: 'Français' }, { code: 'de', name: 3 }] } });
		expect(s.site.languages).toEqual([{ code: 'fr', name: 'Français', title: '', description: '' }, { code: 'de', name: '', title: '', description: '' }]);
		expect(mainLanguage(s)).toBe('fr');
		expect(isDefault(s, 'language', 'fr')).toBe(true);
		expect(isDefault(s, 'language', 'de')).toBe(false);
		expect('mainLanguage' in s.site).toBe(false);
	});
	it('moves an earlier mainLanguage to the front, and adds it if it has no entry', () => {
		const s = normalizeSettings({ site: { mainLanguage: 'DE', languages: [{ code: 'en' }, { code: 'de', title: 'Seite' }] } });
		expect(s.site.languages.map((l) => l.code)).toEqual(['de', 'en']);
		expect(normalizeSettings({ site: { mainLanguage: 'fr', languages: [] } }).site.languages.map((l) => l.code)).toEqual(['fr']);
	});
	it('falls back to English when there is no language', () => {
		expect(normalizeSettings({ site: { mainLanguage: ' ', languages: [] } }).site.languages).toEqual([{ code: 'en', name: 'English', title: '', description: '' }]);
	});
	it('prefixes every language by default and keeps only the two known prefix choices', () => {
		expect(DEFAULT_SETTINGS.site.languagePrefix).toBe('all');
		expect(normalizeSettings({ version: 3, site: { languages: [{ code: 'en' }] } }).site.languagePrefix).toBe('all');
		expect(normalizeSettings({ site: { languagePrefix: 'others' } }).site.languagePrefix).toBe('others');
		expect(normalizeSettings({ site: { languagePrefix: 'none' } }).site.languagePrefix).toBe('all');
	});
	it('names a new language in its own words', () => {
		expect(newLanguage('de')).toEqual({ code: 'de', name: 'Deutsch', title: '', description: '' });
		expect(languageName('fr')).toBe('Français');
		expect(languageName('qq')).toBe('');
	});
});

describe('defaults', () => {
	const s = DEFAULT_SETTINGS;
	it.each([
		['menu', 'main', true], ['menu', 'footer', false],
		['base', 'posts', true], ['base', 'news', false],
		['baseProperty', 'authors', true], ['baseProperty', 'category', true], ['baseProperty', 'audience', false],
		['collection', 'authors', true], ['collection', 'categories', true], ['collection', 'media', true], ['collection', 'audience', false],
		['collectionProperty', 'links', true], ['collectionProperty', 'website', false],
	] as const)('%s %s: %s', (kind, name, expected) => {
		expect(isDefault(s, kind, name)).toBe(expected);
	});
	it('makes new entities with the same fields as the defaults', () => {
		expect(newBase('News')).toEqual({ name: 'News', folder: 'News', route: 'news', properties: s.content.bases[0]?.properties });
		expect(newCollection('audience')).toEqual({ name: 'audience', folder: 'audience', kind: 'entries', public: false, route: 'audience', nested: false, properties: [{ name: 'links', type: 'multitext' }] });
		expect(newMenu('footer')).toEqual({ key: 'footer', pages: false, items: [] });
	});
});

describe('locate', () => {
	const s = DEFAULT_SETTINGS;
	it.each([
		['pages/about.md', { area: 'page', name: 'pages', rel: 'about.md', post: null }],
		['pages/guide/install.md', { area: 'page', name: 'pages', rel: 'guide/install.md', post: null }],
		['content/posts/hello.md', { area: 'content', name: 'posts', rel: 'hello.md', post: null }],
		['content/posts/book/book.md', { area: 'content', name: 'posts', rel: 'book/book.md', post: 'book' }],
		['content/posts/book/Part 1/install.md', { area: 'content', name: 'posts', rel: 'book/Part 1/install.md', post: 'book' }],
		['collections/authors/ada.md', { area: 'collection', name: 'authors', rel: 'ada.md', post: null }],
		['collections/media/cat.md', { area: 'collection', name: 'media', rel: 'cat.md', post: null }],
	])('%s', (path, expected) => {
		expect(locate(path, s)).toEqual(expected);
	});
	it.each([
		['content/posts/book/book.md', true],
		['content/posts/book/Part 1/Part 1.md', true],
		['content/posts/book/intro.md', false],
		['book.md', false],
	])('%s is a folder note: %s', (path, expected) => {
		expect(isFolderNote(path)).toBe(expected);
	});
	it.each([
		['Welcome.md'],
		['content/articles/a.md'], // not a registered base
		['collections/guru/a.md'], // not a registered collection
		['content/_attachments/notes.md'], // attachments folder
		['pages/_attachments/x.md'],
		['pages/cover.png'],
		['content/posts/My note (conflict iPhone 2026-11-20 1405).md'], // conflict copy
		['CMS.base'],
	])('%s is not processed', (path) => {
		expect(locate(path, s)).toBeNull();
	});
	it('treats an empty attachments folder as none, not as the whole area', () => {
		const none = normalizeSettings({ ...structuredClone(s), pages: { folder: 'pages', attachments: '' } });
		expect(locate('pages/about.md', none)).toMatchObject({ area: 'page' });
		expect(attachmentsFolder(none, 'page')).toBe('');
	});
	it('prefers the most specific folder', () => {
		const nested = normalizeSettings({ ...structuredClone(s), pages: { folder: 'site' }, content: { folder: 'site/content', bases: [{ name: 'posts' }] } });
		expect(locate('site/content/posts/a.md', nested)).toMatchObject({ area: 'content', name: 'posts' });
		expect(locate('site/about.md', nested)).toMatchObject({ area: 'page' });
	});
	it('names the folders of each area', () => {
		expect(homeFolder(s, 'content', 'posts')).toBe('content/posts');
		expect(homeFolder(s, 'collection', 'authors')).toBe('collections/authors');
		expect(homeFolder(s, 'page', 'pages')).toBe('pages');
		expect(homeFolder(s, 'content', 'nope')).toBeNull();
		expect(attachmentsFolder(s, 'collection')).toBe('collections/_attachments');
	});
	it('lists the folders a new vault gets', () => {
		expect(configuredFolders(s)).toEqual([
			'pages', 'content', 'collections', 'pages/_attachments', 'content/_attachments', 'collections/_attachments',
			'content/posts', 'collections/authors', 'collections/categories', 'collections/media',
		]);
	});
});

describe('helpers', () => {
	it('compares language codes in lower case, as they are stored', () => {
		expect(codeProblem('DE', ['de'])).toMatch(/exists/);
		expect(codeProblem(' Fr ', ['de'])).toBeNull();
	});
	it('cleans folder paths', () => {
		expect(cleanFolder('\\a//b/')).toBe('a/b');
	});
	it('accepts names of letters, digits, hyphens and underscores that are not taken', () => {
		expect(nameProblem('post_type', ['authors'])).toBeNull();
		expect(nameProblem('Zielgruppe', [])).toBeNull();
		expect(nameProblem('', [])).toBe('Enter a name.');
		expect(nameProblem('a b', [])).toMatch(/letters/);
		expect(nameProblem('authors', ['authors'])).toMatch(/exists/);
		expect(nameProblem('cover', [], ['cover', 'up'])).toMatch(/built-in/);
	});
	it.each([
		['text', 'x', true], ['text', ['x'], false],
		['multitext', ['a', 'b'], true], ['multitext', 'a', true], ['multitext', [{}], false],
		['number', 3, true], ['number', '3.5', true], ['number', '-1e3', true], ['number', 'high', false],
		['number', '0x10', false], ['number', 'Infinity', false], ['number', Number.NaN, false],
		['checkbox', true, true], ['checkbox', 'yes', false],
		['date', '2026-12-19', true], ['date', '2026-12-19T10:00', false],
		['datetime', '2026-12-19T10:00', true], ['datetime', 'soon', false],
		['number', null, true], ['date', '', true],
	] as const)('%s accepts %j: %s', (type, value, fits) => {
		expect(valueFits(type, value)).toBe(fits);
	});
});
