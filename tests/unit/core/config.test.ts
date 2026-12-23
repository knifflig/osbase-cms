import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allAttachmentsFolders, attachmentFolderFor, attachmentsFolder, configuredFolders, homeFolder, postAttachmentsFolder } from '../../../src/core/location/folders';
import { locate } from '../../../src/core/location/locate';
import { cleanFolder, isFolderNote } from '../../../src/core/location/paths';
import { noteTargets } from '../../../src/core/location/targets';
import { codeProblem, nameProblem } from '../../../src/core/rules/names';
import { valueFits } from '../../../src/core/rules/values';
import { appRepo, customAppActive, DEFAULT_RELEASE_REPO, DEFAULT_SETTINGS, DEFAULT_WEBSITE, isDefault, isSignIn, PLUGIN_ONLY_SETTINGS, newBase, newCollection, newLanguage, newMenu, signInItem } from '../../../src/core/settings/defaults';
import { languageName, listTitle, mainLanguage } from '../../../src/core/settings/names';
import { normalizeFeatures, normalizeLogging, normalizeSettings, normalizeWebsite } from '../../../src/core/settings/normalize';
import { CUSTOM_FONT_SOURCES, DEFAULT_THEME, normalizeTheme, THEME_COLORS, TYPE_RATIOS, THEME_CSS_SOURCES, THEME_DENSITIES, THEME_FONT_STACKS, THEME_FONT_TOKENS, THEME_FONT_TYPES, THEME_FONTS, THEME_PRESETS, themeColor, themeLength } from '../../../src/core/settings/theme';
import { FEATURES, featureById, isLockedFeature, isOptionalFeature, OPTIONAL_FEATURES } from '../../../src/core/features';
import { validateNote } from '../../../src/core/schema/validate';

// The locate examples are mirrored in supabase/tests/010_rules.sql (cms.locate).

describe('normalizeLogging', () => {
	const cases = JSON.parse(readFileSync(new URL('../../../supabase/fixtures/logging-cases.json', import.meta.url), 'utf8')) as Array<{ why: string; in: unknown; out: unknown }>;
	it.each(cases.map((c) => [c.why, c] as const))('%s (as cms.normalize_logging)', (_, c) => {
		expect(normalizeLogging(c.in)).toEqual(c.out);
		expect(normalizeSettings({ logging: c.in }).logging).toEqual(c.out);
	});
});

describe('normalizeWebsite', () => {
	it('gives the defaults for nothing or nonsense', () => {
		expect(normalizeWebsite(undefined)).toEqual(DEFAULT_WEBSITE);
		expect(normalizeWebsite({ app: 'not a repo', port: 'x', place: 'left' })).toEqual(DEFAULT_WEBSITE);
		expect(normalizeSettings({}).website).toEqual({ previews: true, useCustomApp: false, app: '', port: null, place: 'beside' });
	});
	it('keeps a custom app as owner/name, a port of 1024–65535 and a known place', () => {
		expect(normalizeWebsite({ previews: false, useCustomApp: true, app: ' me/my-fork.cms ', port: 47123, place: 'tab' })).toEqual({ previews: false, useCustomApp: true, app: 'me/my-fork.cms', port: 47123, place: 'tab' });
		expect(normalizeWebsite({ place: 'beside' }).place).toBe('beside');
	});
	it('drops a publishable key stored by an earlier version: the key comes from SupaBase Jump', () => {
		expect(normalizeWebsite({ publishableKey: 'sb_publishable_x' })).toEqual(DEFAULT_WEBSITE);
		expect(normalizeSettings({ website: { publishableKey: 'sb_publishable_x', port: 47001 } }).website).toEqual({ ...DEFAULT_WEBSITE, port: 47001 });
	});
	it.each([[80], [65536], [47000.5], [-1]])('drops the port %s', (port) => {
		expect(normalizeWebsite({ port }).port).toBeNull();
	});
	it.each([['owner'], ['a/b/c'], ['https://github.com/a/b'], ['/b'], [3]])('drops the custom app %s', (app) => {
		expect(normalizeWebsite({ app }).app).toBe('');
	});
	it('the delivered app\'s repository is no custom app', () => {
		expect(normalizeWebsite({ app: DEFAULT_RELEASE_REPO }).app).toBe('');
	});
	it('reads an earlier version\'s releaseRepo once: the delivered app\'s becomes \'\', another becomes the custom app', () => {
		expect(normalizeWebsite({ releaseRepo: 'knifflig/osbase-cms' })).toEqual(DEFAULT_WEBSITE);
		expect(normalizeWebsite({ releaseRepo: ' me/fork ' })).toEqual({ ...DEFAULT_WEBSITE, useCustomApp: true, app: 'me/fork' });
		expect(normalizeWebsite({ releaseRepo: 'not a repo' }).app).toBe('');
		expect(normalizeWebsite({ app: '', releaseRepo: 'me/fork' }).app).toBe('');
		expect(Object.keys(normalizeSettings({ website: { releaseRepo: 'me/fork' } }).website)).not.toContain('releaseRepo');
	});
	it('downloads from the custom app while Use custom app is on and a repository is set, else from the delivered app', () => {
		expect(appRepo(DEFAULT_WEBSITE)).toBe(DEFAULT_RELEASE_REPO);
		expect(appRepo({ ...DEFAULT_WEBSITE, useCustomApp: true, app: 'me/fork' })).toBe('me/fork');
		// the repository is kept while the switch is off
		expect(appRepo({ ...DEFAULT_WEBSITE, useCustomApp: false, app: 'me/fork' })).toBe(DEFAULT_RELEASE_REPO);
		// on with an empty repository counts as off
		expect(appRepo({ ...DEFAULT_WEBSITE, useCustomApp: true, app: '' })).toBe(DEFAULT_RELEASE_REPO);
		expect(customAppActive({ ...DEFAULT_WEBSITE, useCustomApp: true, app: '' })).toBe(false);
		expect(customAppActive({ ...DEFAULT_WEBSITE, useCustomApp: true, app: 'me/fork' })).toBe(true);
	});
	it('previews are on by default; a stored choice is kept', () => {
		expect(normalizeWebsite({}).previews).toBe(true);
		expect(normalizeWebsite({ previews: 'no' }).previews).toBe(true);
		expect(normalizeWebsite({ previews: false }).previews).toBe(false);
	});
	it('migration: a custom app saved before Use custom app existed turns it on once; the stored switch counts after', () => {
		expect(normalizeWebsite({ app: 'me/fork' })).toEqual({ ...DEFAULT_WEBSITE, useCustomApp: true, app: 'me/fork' });
		expect(normalizeWebsite({ app: '' }).useCustomApp).toBe(false);
		expect(normalizeWebsite({ app: DEFAULT_RELEASE_REPO }).useCustomApp).toBe(false);
		// turned off later: stays off, the repository stays
		const off = normalizeWebsite({ ...normalizeWebsite({ app: 'me/fork' }), useCustomApp: false });
		expect(off).toEqual({ ...DEFAULT_WEBSITE, useCustomApp: false, app: 'me/fork' });
		expect(normalizeWebsite(off)).toEqual(off);
		// on without a repository is kept as it is (and counts as off)
		expect(normalizeWebsite({ useCustomApp: true, app: '' })).toEqual({ ...DEFAULT_WEBSITE, useCustomApp: true });
	});
});

describe('normalizeTheme', () => {
	const cases = JSON.parse(readFileSync(new URL('../../../supabase/fixtures/theme-cases.json', import.meta.url), 'utf8')) as Array<{ why: string; in: unknown; out: unknown }>;
	it.each(cases.map((c) => [c.why, c] as const))('%s (as cms.normalize_theme)', (_, c) => {
		expect(normalizeTheme(c.in)).toEqual(c.out);
		expect(normalizeSettings({ theme: c.in }).theme).toEqual(c.out);
	});
	it('has the names of supabase/fixtures/theme.json, which the database tests use', () => {
		const names = JSON.parse(readFileSync(new URL('../../../supabase/fixtures/theme.json', import.meta.url), 'utf8')) as unknown;
		expect(names).toEqual({
			presets: [...THEME_PRESETS],
			densities: [...THEME_DENSITIES],
			fonts: [...THEME_FONTS],
			fontTypes: THEME_FONT_TYPES.map((t) => ({ type: t, token: THEME_FONT_TOKENS[t] })),
			fontStacks: THEME_FONT_STACKS,
			cssSources: [...THEME_CSS_SOURCES],
			colors: [...THEME_COLORS],
			typeRatios: [...TYPE_RATIOS],
			customFontSources: [...CUSTOM_FONT_SOURCES],
		});
	});
	it('has a system font stack for every font but default, loading nothing from elsewhere', () => {
		expect(Object.keys(THEME_FONT_STACKS).sort()).toEqual(THEME_FONTS.filter((f) => f !== 'default').sort());
		for (const stack of Object.values(THEME_FONT_STACKS)) expect(stack).toMatch(/^[A-Za-z0-9 ,"-]+$/);
	});
	it('starts with the website\'s own look and live updates on', () => {
		expect(normalizeTheme(undefined)).toEqual(DEFAULT_THEME);
		expect(normalizeSettings({}).live).toBe(true);
		expect(normalizeSettings({ live: false }).live).toBe(false);
		expect(normalizeSettings({ live: 'no' }).live).toBe(true);
	});
	it('accepts only safe colour and length values', () => {
		expect(themeColor('#0af')).toBe('#0af');
		expect(themeColor(' rgb(0 0 0 / 50%) ')).toBe('rgb(0 0 0 / 50%)');
		expect(themeColor('red;color:blue')).toBe('');
		expect(themeColor('Url(x)')).toBe('');
		expect(themeColor(1)).toBe('');
		expect(themeLength('12px')).toBe('12px');
		expect(themeLength('1.25em')).toBe('1.25em');
		expect(themeLength('12')).toBe('');
		expect(themeLength(null)).toBe('');
	});
});

describe('normalizeSettings: the cases of supabase/fixtures/settings-cases.json (as cms.normalize_config)', () => {
	const cases = JSON.parse(readFileSync(new URL('../../../supabase/fixtures/settings-cases.json', import.meta.url), 'utf8')) as Array<{ why: string; in: unknown; path: string[]; out: unknown }>;
	it.each(cases.map((c) => [c.why, c] as const))('%s', (_, c) => {
		let node: unknown = normalizeSettings(c.in);
		for (const k of c.path) node = (node as Record<string, unknown>)[k];
		expect(node).toEqual(c.out);
	});
});

describe('normalizeSettings', () => {
	it('gives the defaults for no settings and for version 1 ({ contentRoot })', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(normalizeSettings({ contentRoot: 'content' })).toEqual(DEFAULT_SETTINGS);
	});
	it('matches supabase/fixtures/settings.json, the defaults the database tests use', () => {
		const fixture: unknown = JSON.parse(readFileSync(new URL('../../../supabase/fixtures/settings.json', import.meta.url), 'utf8'));
		// the database's copy leaves out what only the plugin reads (the website preview)
		const shared: Record<string, unknown> = { ...DEFAULT_SETTINGS };
		for (const k of PLUGIN_ONLY_SETTINGS) delete shared[k];
		expect(fixture).toEqual(shared);
	});
	it('installs exactly the defaults', () => {
		const s = DEFAULT_SETTINGS;
		expect(s.site.languages.map((l) => l.code)).toEqual(['en']);
		// each default menu has its Sign in item: shown in the header, hidden in the footer
		expect(s.menus).toEqual([
			{ key: 'header', orientation: 'middle', items: [{ label: '', target: '@sign-in', lang: '', items: [], hidden: false }] },
			{ key: 'footer', orientation: 'middle', hideReference: false, items: [{ label: '', target: '@sign-in', lang: '', items: [], hidden: true }] },
		]);
		expect(s.pages.showTitles).toBe(false);
		expect(s.site.logoDark).toBe('');
		expect(s.site.languages[0]?.home).toBe('pages/home.md');
		expect(s.site).toMatchObject({ favicon: '', logo: { name: '', alt: '', path: '', wordmark: false } });
		expect(s.content.postAttachments).toEqual({ on: false, folder: '_attachments' });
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
		expect(s.menus.map((m) => m.key)).toEqual(['header', 'footer']);
		// the user's order stays; missing defaults go in front
		expect(s.content.bases.map((b) => b.name)).toEqual(['news', 'posts']);
		expect(s.content.bases[1]?.properties).toEqual([
			{ name: 'authors', collection: 'authors', type: 'list' },
			{ name: 'audience', collection: 'audience', type: 'single' },
			{ name: 'category', collection: 'categories', type: 'single' },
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
		expect(s.pages.properties).toEqual([{ name: 'audience', collection: 'audience', type: 'single' }]);
		// version 3: main is the header; items sorted by their old order, which is then dropped
		expect(s.menus).toEqual([
			{ key: 'header', orientation: 'middle', items: [{ label: '', target: '[[Home]]', lang: '', items: [] }, { label: '', target: 'https://e.com', lang: '', items: [] }, signInItem('header')] },
			{ key: 'footer', orientation: 'middle', hideReference: false, items: [signInItem('footer')] },
		]);
		expect(s.collections.items.find((c) => c.name === 'audience')).toMatchObject({ kind: 'entries', public: false, properties: [{ name: 'links', type: 'multitext' }, { name: 'level', type: 'text' }] });
		// only the collection named media is the media collection
		expect(s.collections.items.find((c) => c.name === 'media')).toMatchObject({ kind: 'media', public: false });
		expect(s.collections.items.find((c) => c.name === 'tags')).toMatchObject({ kind: 'entries' });
	});
	it('Sign in: missing → added last; moved → kept with its hidden; a second one and one in another menu dropped; never sub-items', () => {
		const missing = normalizeSettings({ menus: [{ key: 'header', items: [{ target: 'a' }] }, { key: 'footer', items: [] }] });
		expect(missing.menus[0]?.items.map((i) => [i.target, i.hidden])).toEqual([['a', undefined], ['@sign-in', false]]);
		expect(missing.menus[1]?.items).toEqual([signInItem('footer')]);
		const moved = normalizeSettings({
			menus: [
				{ key: 'header', items: [{ target: '@sign-in', hidden: true, label: 'Log in', items: [{ target: 'x' }] }, { target: 'a' }, { target: '@sign-in' }] },
				{ key: 'footer', items: [{ target: 'b' }, { target: ' @sign-in ', hidden: false }] },
				{ key: 'side', items: [{ target: '@sign-in' }] },
			],
		});
		expect(moved.menus[0]?.items).toEqual([{ label: '', target: '@sign-in', lang: '', items: [], hidden: true }, { label: '', target: 'a', lang: '', items: [] }]);
		expect(moved.menus[1]?.items.map((i) => [i.target, i.hidden])).toEqual([['b', undefined], ['@sign-in', false]]);
		expect(moved.menus[2]?.items).toEqual([]);
		// normalising again changes nothing
		expect(normalizeSettings(moved)).toEqual(moved);
		expect(isSignIn({ target: ' @sign-in ' })).toBe(true);
		expect(isSignIn({ target: '@sign-in-x' })).toBe(false);
	});
	it('migrates version 2: the site title becomes the main language entry, menus are merged', () => {
		const s = normalizeSettings({
			version: 2,
			site: { title: 'Demo', description: 'A demo', mainLanguage: 'EN', languages: [{ code: 'De', title: 'Demo DE' }] },
			menus: [{ key: 'main', lang: 'de', items: [{ target: '[[Home]]', level: 0 }, { label: 'Blog', target: 'posts', level: 1 }] }],
		});
		expect(s.version).toBe(4);
		expect(mainLanguage(s)).toBe('en');
		expect(s.site.languages).toEqual([{ code: 'en', name: '', title: 'Demo', description: 'A demo', home: 'pages/home.md' }, { code: 'de', name: '', title: 'Demo DE', description: '', home: 'pages/home.de.md' }]);
		expect(s.menus.find((m) => m.key === 'header')?.items).toEqual([{ label: '', target: '[[Home]]', lang: 'de', items: [] }, { label: 'Blog', target: 'posts', lang: 'de', items: [] }, signInItem('header')]);
	});
	it('gives a base or collection without a route its name in lower case as route, as newBase does', () => {
		const s = normalizeSettings({ content: { bases: [{ name: 'Recipes' }] }, collections: { items: [{ name: 'Audience', public: true }] } });
		expect(s.content.bases.find((b) => b.name === 'Recipes')?.route).toBe('recipes');
		expect(s.collections.items.find((c) => c.name === 'Audience')?.route).toBe('audience');
	});
	it('makes the first language the main one, whichever it is', () => {
		const s = normalizeSettings({ site: { languages: [{ code: 'FR', name: 'Français' }, { code: 'de', name: 3 }] } });
		expect(s.site.languages).toEqual([{ code: 'fr', name: 'Français', title: '', description: '', home: 'pages/home.md' }, { code: 'de', name: '', title: '', description: '', home: 'pages/home.de.md' }]);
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
		expect(normalizeSettings({ site: { mainLanguage: ' ', languages: [] } }).site.languages).toEqual([{ code: 'en', name: 'English', title: '', description: '', home: 'pages/home.md' }]);
	});
	it('migrates version 3: icon is the favicon, multiple the type, the area attachments folders go to each base and collection', () => {
		const s = normalizeSettings({
			version: 3,
			site: { icon: '🚀', logo: { name: 'Acme', alt: 7, path: 'pages/_attachments/logo.svg', wordmark: true } },
			content: { attachments: 'files', bases: [{ name: 'posts', properties: [{ name: 'tags2', collection: 'x', multiple: true }] }, { name: 'news', attachments: 'img' }] },
			collections: { attachments: 'files', items: [{ name: 'audience' }] },
			menus: [{ key: 'main', items: [{ target: 'b', order: 20 }, { target: 'a', order: 10 }, { target: 'c' }] }, { key: 'sidebar' }],
		});
		expect(s.site.favicon).toBe('🚀');
		expect(s.site.logo).toEqual({ name: 'Acme', alt: '', path: 'pages/_attachments/logo.svg', wordmark: true });
		expect(s.content.bases.map((b) => b.attachments)).toEqual(['_attachments', 'img']);
		expect(s.content.bases[0]?.properties.find((p) => p.name === 'tags2')?.type).toBe('list');
		expect(s.collections.items.every((c) => c.attachments === '_attachments')).toBe(true);
		expect('attachments' in s.content || 'attachments' in s.collections).toBe(false);
		// order 10, 20, then c at its old place (3 * 10 = 30); main is header, defaults first
		expect(s.menus.map((m) => m.key)).toEqual(['header', 'footer', 'sidebar']);
		expect(s.menus[0]?.items.map((i) => i.target)).toEqual(['a', 'b', 'c', '@sign-in']);
		expect(s.menus[0]?.items.every((i) => !('order' in i))).toBe(true);
	});
	it('keeps a menu main next to a header, and sub-items in their order', () => {
		const s = normalizeSettings({ menus: [{ key: 'main' }, { key: 'header', items: [{ target: 'pages/x.md', items: [{ label: 'S', target: 'pages/x/y.md' }, 'bad'] }] }] });
		expect(s.menus.map((m) => m.key)).toEqual(['header', 'footer', 'main']);
		expect(s.menus[0]?.items[0]?.items).toEqual([{ label: 'S', target: 'pages/x/y.md' }, { label: '', target: '' }]);
	});
	it('prefixes every language by default and keeps only the two known prefix choices', () => {
		expect(DEFAULT_SETTINGS.site.languagePrefix).toBe('all');
		expect(normalizeSettings({ version: 3, site: { languages: [{ code: 'en' }] } }).site.languagePrefix).toBe('all');
		expect(normalizeSettings({ site: { languagePrefix: 'others' } }).site.languagePrefix).toBe('others');
		expect(normalizeSettings({ site: { languagePrefix: 'none' } }).site.languagePrefix).toBe('all');
	});
	it('names a new language in its own words', () => {
		expect(newLanguage('de')).toEqual({ code: 'de', name: 'Deutsch', title: '', description: '', home: 'pages/home.de.md' });
		expect(languageName('fr')).toBe('Français');
		expect(languageName('qq')).toBe('');
	});
});

describe('defaults', () => {
	const s = DEFAULT_SETTINGS;
	it.each([
		['menu', 'header', true], ['menu', 'footer', true], ['menu', 'main', false],
		['base', 'posts', true], ['base', 'news', false],
		['baseProperty', 'authors', true], ['baseProperty', 'category', true], ['baseProperty', 'audience', false],
		['collection', 'authors', true], ['collection', 'categories', true], ['collection', 'media', true], ['collection', 'audience', false],
		['collectionProperty', 'links', true], ['collectionProperty', 'website', false],
	] as const)('%s %s: %s', (kind, name, expected) => {
		expect(isDefault(s, kind, name)).toBe(expected);
	});
	it('makes new entities with the same fields as the defaults', () => {
		expect(newBase('News')).toEqual({ name: 'News', names: {}, folder: 'News', route: 'news', attachments: '_attachments', properties: s.content.bases[0]?.properties });
		expect(newCollection('audience')).toEqual({ name: 'audience', names: {}, folder: 'audience', kind: 'entries', public: false, route: 'audience', nested: false, attachments: '_attachments', properties: [{ name: 'links', type: 'multitext' }] });
		expect(newMenu('sidebar')).toEqual({ key: 'sidebar', orientation: 'middle', items: [] });
		expect(newMenu('header')).toEqual({ key: 'header', orientation: 'middle', items: [{ label: '', target: '@sign-in', lang: '', items: [], hidden: false }] });
		expect(newMenu('footer')).toEqual({ key: 'footer', orientation: 'middle', hideReference: false, items: [{ label: '', target: '@sign-in', lang: '', items: [], hidden: true }] });
	});
});

describe('locate', () => {
	const s = DEFAULT_SETTINGS;
	it.each([
		['pages/about.md', { area: 'page', name: 'pages', rel: 'about.md', post: null }],
		['pages/guide/install.md', { area: 'page', name: 'pages', rel: 'guide/install.md', post: null }],
		['content/posts/hello.md', { area: 'content', name: 'posts', rel: 'hello.md', post: null }],
		['content/posts/book/book.md', { area: 'content', name: 'posts', rel: 'book/book.md', post: null }],
		['content/posts/book/Part 1/install.md', { area: 'content', name: 'posts', rel: 'book/Part 1/install.md', post: null }],
		['collections/authors/ada.md', { area: 'collection', name: 'authors', rel: 'ada.md', post: null }],
		['collections/media/cat.md', { area: 'collection', name: 'media', rel: 'cat.md', post: null }],
	])('%s', (path, expected) => {
		expect(locate(path, s)).toEqual(expected);
	});
	it.each([
		['content/posts/book/book.md', 'book'],
		['content/posts/book/Part 1/install.md', 'book'],
		['content/posts/hello.md', null],
		['pages/guide/install.md', null],
	])('with Multipage content, %s belongs to the post %s', (path, post) => {
		expect(locate(path, { ...s, features: { multipage: true, javascript: false } })?.post).toBe(post);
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
		['content/posts/_attachments/notes.md'], // a base's attachments folder
		['collections/authors/_attachments/notes.md'],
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
		expect(attachmentsFolder(none, 'page', 'pages')).toBe('');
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
		expect(attachmentsFolder(s, 'collection', 'authors')).toBe('collections/authors/_attachments');
		expect(attachmentsFolder(s, 'content', 'nope')).toBe('');
		expect(allAttachmentsFolders(s)).toEqual(['pages/_attachments', 'content/posts/_attachments', 'collections/authors/_attachments',
			'collections/categories/_attachments', 'collections/media/_attachments']);
	});
	it('lists the folders a new vault gets', () => {
		expect(configuredFolders(s)).toEqual([
			'pages', 'content', 'collections', 'content/posts', 'collections/authors', 'collections/categories', 'collections/media',
			'pages/_attachments', 'content/posts/_attachments', 'collections/authors/_attachments', 'collections/categories/_attachments', 'collections/media/_attachments',
		]);
	});
	it('routes new attachments to the folder of the note\'s area, base, collection or multipage post', () => {
		const on = normalizeSettings({ ...structuredClone(s), features: { multipage: true, javascript: false }, content: { ...structuredClone(s.content), postAttachments: { on: true, folder: 'files' } } });
		const at = (set: typeof s, path: string) => {
			const loc = locate(path, set);
			return loc === null ? undefined : attachmentFolderFor(set, loc);
		};
		expect(at(s, 'pages/a.md')).toBe('pages/_attachments');
		expect(at(s, 'content/posts/a.md')).toBe('content/posts/_attachments');
		expect(at(s, 'collections/authors/ada.md')).toBe('collections/authors/_attachments');
		expect(at(on, 'content/posts/book/part/a.md')).toBe('content/posts/book/files');
		expect(at(on, 'content/posts/single.md')).toBe('content/posts/_attachments');
		// the option off, or Multipage content off: the base's folder
		expect(at({ ...on, features: { multipage: false, javascript: false } }, 'content/posts/book/a.md')).toBe('content/posts/_attachments');
		expect(postAttachmentsFolder(s, 'posts', 'book')).toBe('');
		// notes inside a post's own attachments folder are not processed
		expect(locate('content/posts/book/files/a.md', on)).toBeNull();
		expect(locate('content/posts/book/part/files/a.md', on)).toMatchObject({ post: 'book' });
		const none = normalizeSettings({ ...structuredClone(s), pages: { folder: 'pages', attachments: '' } });
		expect(at(none, 'pages/a.md')).toBeNull();
	});
});

describe('home pages and listing names', () => {
	it('New note in… offers the pages folder, each base and each collection but media', () => {
		const t = noteTargets(normalizeSettings({}));
		expect(t.filter((x) => x.area === 'page').map((x) => [x.label, x.folder])).toEqual([['Pages', 'pages']]);
		expect(t.some((x) => x.label === 'Collection: media')).toBe(false);
	});
	it('gives a language without home the default link of its place, and keeps an empty one', () => {
		const s = normalizeSettings({ site: { languages: [{ code: 'de' }, { code: 'en', home: '' }, { code: 'fr', home: '[[Accueil]]' }] } });
		expect(s.site.languages.map((l) => l.home)).toEqual(['pages/home.md', '', '[[Accueil]]']);
		expect(normalizeSettings({ pages: { folder: 'web' }, site: { languages: [{ code: 'en' }, { code: 'de' }] } }).site.languages.map((l) => l.home)).toEqual(['web/home.md', 'web/home.de.md']);
		// version 2: the main language moves to the front and then has the main default
		const v2 = normalizeSettings({ site: { mainLanguage: 'de', languages: [{ code: 'en' }, { code: 'de' }] } });
		expect(v2.site.languages.map((l) => [l.code, l.home])).toEqual([['de', 'pages/home.md'], ['en', 'pages/home.en.md']]);
	});
	it('keeps listing names by language in lower case and drops empty ones', () => {
		const s = normalizeSettings({ content: { bases: [{ name: 'posts', names: { DE: { title: 'Beiträge' }, en: { title: '', description: '' }, ' ': { title: 'x' }, fr: 'bad' } }] } });
		expect(s.content.bases[0]?.names).toEqual({ de: { title: 'Beiträge', description: '' } });
	});
	it('titles a listing in its language, else the main language, else its name', () => {
		const s = normalizeSettings({ site: { languages: [{ code: 'en' }, { code: 'de' }, { code: 'fr' }] } });
		const base = { name: 'posts', names: { en: { title: 'Posts', description: '' }, de: { title: 'Beiträge', description: '' } } };
		expect([listTitle(s, base, 'de'), listTitle(s, base, 'fr'), listTitle(s, { name: 'posts', names: {} }, 'de')]).toEqual(['Beiträge', 'Posts', 'posts']);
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

describe('features', () => {
	it('have unique ids; a mandatory feature never requires a plugin; every optional one has a settings key', () => {
		expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length);
		for (const f of FEATURES) if (f.mandatory) expect(f.complements.every((p) => !p.required)).toBe(true);
		expect(FEATURES.filter((f) => !f.mandatory).map((f) => f.id)).toEqual([...OPTIONAL_FEATURES]);
		expect(featureById('multipage')?.complements.map((p) => [p.id, p.required])).toEqual([['folder-notes', true]]);
		expect(featureById('nope')).toBeUndefined();
		expect([isOptionalFeature('multipage'), isOptionalFeature('dashboard')]).toEqual([true, false]);
	});
	it('lists Enable JavaScript as locked, requiring JS Engine; no other feature is locked', () => {
		expect(featureById('javascript')).toMatchObject({ name: 'Enable JavaScript', mandatory: false, locked: true });
		expect(featureById('javascript')?.complements.map((p) => [p.id, p.required])).toEqual([['js-engine', true]]);
		expect(OPTIONAL_FEATURES.filter((id) => isLockedFeature(id))).toEqual(['javascript']);
	});
	it.each([
		[undefined, { multipage: false, javascript: false }],
		[{ multipage: true, unknown: true }, { multipage: true, javascript: false }],
		[{ multipage: 'yes' }, { multipage: false, javascript: false }],
		[[true], { multipage: false, javascript: false }],
		// JavaScript is still to come: it never turns on
		[{ javascript: true }, { multipage: false, javascript: false }],
	])('normalise %o', (raw, out) => {
		expect(normalizeFeatures(raw)).toEqual(out);
		expect(normalizeSettings({ features: raw }).features).toEqual(out);
	});
	it('next, prev and same give multipage-off while the feature is off, nothing while it is on', () => {
		const loc = locate('content/posts/a.md', DEFAULT_SETTINGS);
		const fm = { title: 'A', next: '[[B]]', prev: '', same: ['[[C]]'] };
		const codes = (s: typeof DEFAULT_SETTINGS) => validateNote(fm, loc, s).filter((i) => i.code === 'multipage-off').map((i) => i.message);
		expect(codes(DEFAULT_SETTINGS)).toEqual(['next needs the feature Multipage content (Settings → Other features); it is ignored.', 'same needs the feature Multipage content (Settings → Other features); it is ignored.']);
		expect(codes({ ...DEFAULT_SETTINGS, features: { multipage: true, javascript: false } })).toEqual([]);
	});
});
