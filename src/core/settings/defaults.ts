/**
 * The defaults: a fresh install has exactly these, and they can't be deleted or renamed (mirrored in
 * cms.normalize_config / cms.default_config and supabase/fixtures/settings.json).
 */
import { DEFAULT_FEATURES } from '../features';
import { DEFAULT_LANGUAGE, languageName, mainLanguage } from './names';
import { DEFAULT_LIVE, DEFAULT_THEME } from './theme';
import type { CmsSettings, Collection, ContentBase, LinkProperty, LoggingSettings, Menu, MenuItem, SiteLanguage, TypedProperty, WebsiteSettings } from './types';

/** Link properties every content base has. */
export const DEFAULT_BASE_PROPERTIES: readonly LinkProperty[] = [
	{ name: 'authors', collection: 'authors', type: 'list' },
	{ name: 'category', collection: 'categories', type: 'single' },
];
/** Properties every collection has. */
export const DEFAULT_COLLECTION_PROPERTIES: readonly TypedProperty[] = [{ name: 'links', type: 'multitext' }];
export const HEADER_MENU = 'header';
export const FOOTER_MENU = 'footer';
/** The menus a fresh install has, in this order; they can't be deleted. */
export const DEFAULT_MENUS = [HEADER_MENU, FOOTER_MENU] as const;
/**
 * The reserved target of the Sign in item: the website's sign-in (or account) button sits at its place
 * in the menu. Every default menu has one; it can't be deleted (see signInItem).
 */
export const SIGN_IN_TARGET = '@sign-in';
/** The pages Autosetup creates for the footer menu (in FOOTER_FOLDER of the pages folder, as drafts). */
export const FOOTER_PAGES = ['Contact', 'Imprint', 'Privacy policy'] as const;
/** The subfolder of the pages folder for the footer's pages; it does not change their addresses (/contact). */
export const FOOTER_FOLDER = 'footer';
/** The pages Autosetup creates for the header menu (in the pages folder, as drafts), its last items. */
export const HEADER_PAGES = ['About us'] as const;
/** The home page of the main language: pages/home.md; of another language: pages/home.<code>.md. */
export const HOME_NOTE = 'home';
/** The attachments folder an area, base or collection gets, inside its own folder. */
export const ATTACHMENTS = '_attachments';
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

/** Where the website build is released: this plugin's own repository. */
export const DEFAULT_RELEASE_REPO = 'knifflig/osbase-cms';
/** The website preview: on, the app osBase CMS delivers, a port chosen on first use, beside the note. */
export const DEFAULT_WEBSITE: WebsiteSettings = { previews: true, useCustomApp: false, app: '', port: null, place: 'beside' };
/** Whether a custom app is in use: Use custom app on and a repository set (on with none counts as off). */
export function customAppActive(website: WebsiteSettings): boolean {
	return website.useCustomApp && website.app !== '';
}
/** The repository whose release has the website build: the custom app while it is in use, else the delivered app's. */
export function appRepo(website: WebsiteSettings): string {
	return customAppActive(website) ? website.app : DEFAULT_RELEASE_REPO;
}
/** Settings only the plugin reads; the database's copy of the defaults (cms.default_config) leaves them out. */
export const PLUGIN_ONLY_SETTINGS = ['website'] as const;

/** A new content base: the same fields as the default one. */
export function newBase(name: string): ContentBase {
	return { name, names: {}, folder: name, route: name.toLowerCase(), attachments: ATTACHMENTS, properties: structuredClone([...DEFAULT_BASE_PROPERTIES]) };
}

/** A new collection: the same fields as the defaults; only `media` is of kind media. */
export function newCollection(name: string): Collection {
	const media = name === 'media';
	return { name, names: {}, folder: name, kind: media ? 'media' : 'entries', public: false, route: name.toLowerCase(), nested: false, attachments: ATTACHMENTS, properties: structuredClone([...DEFAULT_COLLECTION_PROPERTIES]) };
}

/**
 * Whether a menu item (or sub-item) targets the Sign in item: its target is SIGN_IN_TARGET with spaces
 * around it trimmed. Spaces only, as SQL's btrim in cms.normalize_config: a tab or a newline around it
 * makes an ordinary target in both twins.
 */
export function isSignIn(item: { target: string }): boolean {
	return item.target.replace(/^ +| +$/g, '') === SIGN_IN_TARGET;
}

/** The Sign in item a default menu gets when it has none: shown in the header, hidden in the footer. */
export function signInItem(menu: string, hidden = menu === FOOTER_MENU): MenuItem {
	return { label: '', target: SIGN_IN_TARGET, lang: '', items: [], hidden };
}

/**
 * A new menu: centred items; the default menus start with their Sign in item, and the footer menu
 * also shows the osBase CMS reference.
 */
export function newMenu(key: string): Menu {
	const items = (DEFAULT_MENUS as readonly string[]).includes(key) ? [signInItem(key)] : [];
	return key === FOOTER_MENU ? { key, orientation: 'middle', hideReference: false, items } : { key, orientation: 'middle', items };
}

/** A new menu item: no target yet, every language, no sub-items. */
export function newMenuItem(target = '', label = ''): MenuItem {
	return { label, target, lang: '', items: [] };
}

/**
 * The default home page of a language, a vault path in the default pages folder: pages/home.md for the
 * main language, else pages/home.<code>.md.
 */
export function defaultHome(code: string, main: boolean, pagesFolder = 'pages'): string {
	const name = main ? HOME_NOTE : `${HOME_NOTE}.${code}`;
	return pagesFolder === '' ? `${name}.md` : `${pagesFolder}/${name}.md`;
}

/** A new language (not the main one); its name is the language's own name for itself where the runtime knows it. */
export function newLanguage(code: string, pagesFolder = 'pages'): SiteLanguage {
	return { code, name: languageName(code), title: '', description: '', home: defaultHome(code, false, pagesFolder) };
}

export const DEFAULT_SETTINGS: CmsSettings = {
	version: 4,
	site: {
		url: '',
		languages: [{ code: DEFAULT_LANGUAGE, name: 'English', title: '', description: '', home: defaultHome(DEFAULT_LANGUAGE, true) }],
		languagePrefix: 'all',
		links: [],
		favicon: '',
		logo: { name: '', alt: '', path: '', wordmark: false },
		logoDark: '',
		cover: '',
		coverAlt: '',
	},
	pages: { folder: 'pages', attachments: ATTACHMENTS, properties: [], showTitles: false },
	menus: DEFAULT_MENUS.map(newMenu),
	content: { folder: 'content', bases: [newBase(DEFAULT_BASE)], postAttachments: { on: false, folder: ATTACHMENTS } },
	collections: {
		folder: 'collections',
		items: [
			{ ...newCollection('authors'), public: true },
			{ ...newCollection('categories'), public: true, nested: true },
			newCollection('media'),
		],
	},
	logging: DEFAULT_LOGGING,
	features: { ...DEFAULT_FEATURES },
	website: DEFAULT_WEBSITE,
	theme: DEFAULT_THEME,
	live: DEFAULT_LIVE,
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
