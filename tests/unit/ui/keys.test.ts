/** Control keys of the settings tab: paths into the settings. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { folderOf, getAt, isFolderKey, parentOf, parse, renameCollection, renameLanguage, setAt } from '../../../src/ui/settings/keys';

const s = () => structuredClone(DEFAULT_SETTINGS);

describe('paths', () => {
	it('parse: numbers are indexes', () => {
		expect(parse('content.bases.0.route')).toEqual(['content', 'bases', 0, 'route']);
	});

	it('getAt and parentOf lead nowhere through missing or scalar parts', () => {
		expect(getAt(s(), 'content.bases.0.route')).toBe('posts');
		expect(getAt(s(), 'content.folder.x')).toBeUndefined();
		expect(getAt(s(), 'nope.x')).toBeUndefined();
		expect(parentOf(s(), 'content.folder.x.y')).toBeNull();
		expect(parentOf(s(), 'nope.x')).toBeNull();
		expect(parentOf(s(), 'site.url')?.last).toBe('url');
	});

	it('setAt', () => {
		const x = s();
		expect(setAt(x, 'site.url', 'u')).toBe(true);
		expect(x.site.url).toBe('u');
		expect(setAt(x, 'nope.x', 1)).toBe(false);
	});
});

describe('folders', () => {
	it('which keys are folders', () => {
		for (const k of ['pages.folder', 'content.attachments', 'collections.items.2.folder', 'content.bases.0.folder', 'menus.1.key']) expect(isFolderKey(k)).toBe(true);
		for (const k of ['site.url', 'content.bases.0.route', 'menus.1.items.0.target']) expect(isFolderKey(k)).toBe(false);
	});

	it('folderOf', () => {
		const x = s();
		expect(folderOf(x, 'menus.0.key')).toBe('pages/main');
		expect(folderOf(x, 'menus.9.key')).toBe('');
		x.pages.folder = '';
		expect(folderOf(x, 'menus.0.key')).toBe('main');
		expect(folderOf(x, 'content.bases.0.folder')).toBe('content/posts');
		expect(folderOf(x, 'content.bases.9.folder')).toBe('');
		expect(folderOf(x, 'collections.items.0.folder')).toBe('collections/authors');
		expect(folderOf(x, 'content.attachments')).toBe('content/_attachments');
		x.content.attachments = '';
		expect(folderOf(x, 'content.attachments')).toBe('');
		x.collections.folder = '';
		expect(folderOf(x, 'collections.attachments')).toBe('_attachments');
		expect(folderOf(x, 'content.folder')).toBe('content');
	});
});

describe('renames', () => {
	it('a language code: listing names follow; the same code changes nothing', () => {
		const x = s();
		x.collections.items[0]!.names = { en: { title: 'People', description: '' } };
		renameLanguage(x, 'en', 'en');
		renameLanguage(x, 'en', 'de');
		expect(x.collections.items[0]!.names).toEqual({ de: { title: 'People', description: '' } });
	});

	it('a collection: link properties follow', () => {
		const x = s();
		x.pages.properties.push({ name: 'team', collection: 'authors', multiple: true });
		renameCollection(x, 'authors', 'people');
		expect(x.pages.properties[0]!.collection).toBe('people');
		expect(x.content.bases[0]!.properties.find((p) => p.name === 'authors')!.collection).toBe('people');
		expect(x.content.bases[0]!.properties.find((p) => p.name === 'category')!.collection).toBe('categories');
	});
});
