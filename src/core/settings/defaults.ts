/**
 * The defaults: a fresh install has exactly these, and they can't be deleted or renamed (mirrored in
 * cms.normalize_config / cms.default_config and supabase/fixtures/settings.json).
 */
import { DEFAULT_FEATURES } from '../features';
import { DEFAULT_LANGUAGE, languageName, mainLanguage } from './names';
import type { CmsSettings, Collection, ContentBase, LinkProperty, LoggingSettings, Menu, SiteLanguage, TypedProperty } from './types';

/** Link properties every content base has. */
export const DEFAULT_BASE_PROPERTIES: readonly LinkProperty[] = [
	{ name: 'authors', collection: 'authors', multiple: true },
	{ name: 'category', collection: 'categories', multiple: false },
];
/** Properties every collection has. */
export const DEFAULT_COLLECTION_PROPERTIES: readonly TypedProperty[] = [{ name: 'links', type: 'multitext' }];
export const DEFAULT_MENU = 'main';
export const FOOTER_MENU = 'footer';
/** The menus a fresh install has; they can't be deleted. */
export const DEFAULT_MENUS = [DEFAULT_MENU, FOOTER_MENU] as const;
/** The pages the footer menu starts with (in pages/footer/, as drafts). */
export const FOOTER_PAGES = ['Contact', 'Imprint', 'Privacy policy'] as const;
/** The home page of the main language: pages/home.md; of another language: pages/home.<code>.md. */
export const HOME_NOTE = 'home';
export const DEFAULT_BASE = 'posts';
export const DEFAULT_COLLECTIONS = ['authors', 'categories', 'media'] as const;

/**
 * Logging out of the box: debug off. The levels are what debug mode starts with; while it is off,
 * DEBUG_OFF_LEVELS apply, so only warnings and errors reach the file and the Log tab. (Alerts, the
 * notices of failed actions, are not log records: src/ui/action.ts.)
 */
export const DEFAULT_LOGGING: LoggingSettings = {
	debug: false,
	levels: { file: 'debug', view: 'debug', console: 'debug' },
	areas: {},
	fileDays: 7,
	tableDays: 90,
};
export const DEBUG_OFF_LEVELS: LoggingSettings['levels'] = { file: 'warning', view: 'warning', console: 'off' };

/** A new content base: the same fields as the default one. */
export function newBase(name: string): ContentBase {
	return { name, names: {}, folder: name, route: name.toLowerCase(), properties: structuredClone([...DEFAULT_BASE_PROPERTIES]) };
}

/** A new collection: the same fields as the defaults; only `media` is of kind media. */
export function newCollection(name: string): Collection {
	const media = name === 'media';
	return { name, names: {}, folder: name, kind: media ? 'media' : 'entries', public: false, route: name.toLowerCase(), nested: false, properties: structuredClone([...DEFAULT_COLLECTION_PROPERTIES]) };
}

export function newMenu(key: string): Menu {
	return { key, items: [] };
}

/** The default home page link of a language: [[home]] for the main language, else [[home.<code>]]. */
export function defaultHome(code: string, main: boolean): string {
	return main ? `[[${HOME_NOTE}]]` : `[[${HOME_NOTE}.${code}]]`;
}

/** A new language (not the main one); its name is the language's own name for itself where the runtime knows it. */
export function newLanguage(code: string): SiteLanguage {
	return { code, name: languageName(code), title: '', description: '', home: defaultHome(code, false) };
}

export const DEFAULT_SETTINGS: CmsSettings = {
	version: 3,
	site: { url: '', languages: [{ code: DEFAULT_LANGUAGE, name: 'English', title: '', description: '', home: defaultHome(DEFAULT_LANGUAGE, true) }], languagePrefix: 'all', links: [], icon: '', cover: '', coverAlt: '' },
	pages: { folder: 'pages', attachments: '_attachments', properties: [] },
	menus: DEFAULT_MENUS.map(newMenu),
	content: { folder: 'content', attachments: '_attachments', bases: [newBase(DEFAULT_BASE)] },
	collections: {
		folder: 'collections',
		attachments: '_attachments',
		items: [
			{ ...newCollection('authors'), public: true },
			{ ...newCollection('categories'), public: true, nested: true },
			newCollection('media'),
		],
	},
	logging: DEFAULT_LOGGING,
	features: { ...DEFAULT_FEATURES },
};

export type DefaultKind = 'language' | 'menu' | 'base' | 'baseProperty' | 'collection' | 'collectionProperty';

/** Whether an entry is a default: it can't be deleted, and its name can't change. */
export function isDefault(s: CmsSettings, kind: DefaultKind, name: string): boolean {
	switch (kind) {
		case 'language':
			return name === mainLanguage(s);
		case 'menu':
			return (DEFAULT_MENUS as readonly string[]).includes(name);
		case 'base':
			return name === DEFAULT_BASE;
		case 'baseProperty':
			return DEFAULT_BASE_PROPERTIES.some((p) => p.name === name);
		case 'collection':
			return (DEFAULT_COLLECTIONS as readonly string[]).includes(name);
		case 'collectionProperty':
			return DEFAULT_COLLECTION_PROPERTIES.some((p) => p.name === name);
	}
}
