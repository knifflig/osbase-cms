/**
 * The plugin settings: the site, pages, menus, content bases and collections. They are the CMS
 * configuration for the database too: SupaBase Jump syncs this plugin's `data.json` (with its option
 * "Sync settings, themes and plugins") into `public.vault_files`, and `cms.process_file` reads it into
 * `cms.sites.config`. The same defaults and rules are in supabase/cms.sql (`cms.config_*`,
 * `cms.locate`); supabase/fixtures/settings.json is the default settings as JSON, used by both tests.
 *
 * Pure (no Obsidian import), so tests/config.test.ts can check it.
 */

import { isConflictCopy } from './schema/validate';

/** Property types a collection property can have: Obsidian's own (`.obsidian/types.json`). */
export const VALUE_TYPES = ['text', 'multitext', 'number', 'checkbox', 'date', 'datetime'] as const;
export type ValueType = (typeof VALUE_TYPES)[number];

/** A property of a collection's entries, with an Obsidian property type. */
export interface TypedProperty {
	name: string;
	type: ValueType;
}

/** A property of pages or of a content base: links to entries of one collection. */
export interface LinkProperty {
	name: string;
	collection: string;
	multiple: boolean;
}

/** The title and description of a content base's or collection's listing in one language. */
export interface ListName {
	title: string;
	description: string;
}

export interface ContentBase {
	/** Shown in settings and commands; also the default folder and route. */
	name: string;
	/** The listing's title and description by language code (the main language's is edited on the base). */
	names: Record<string, ListName>;
	/** Folder below the content folder. */
	folder: string;
	/** First URL segment of its notes, e.g. `posts` for /posts/my-post. */
	route: string;
	properties: LinkProperty[];
}

export interface Collection {
	name: string;
	/** The listing's title and description by language code (the main language's is edited on the collection). */
	names: Record<string, ListName>;
	/** Folder below the collections folder. */
	folder: string;
	/** `media`: the built-in collection of media notes (alt text, caption, credit, size of an attachment). */
	kind: 'entries' | 'media';
	/** Entries get their own pages at /<route>/<slug>. */
	public: boolean;
	route: string;
	/** Entries can sit below each other (`up`), e.g. categories. */
	nested: boolean;
	properties: TypedProperty[];
}

/** An extra entry of a menu, next to the pages it takes from its folder. */
export interface MenuItem {
	/** Shown text; empty = the target's title. */
	label: string;
	/** A note (wikilink, name or path), a content base or collection (its name) or a URL. */
	target: string;
	/** Position among the top-level pages, compared with their `order` property. */
	order: number;
	/** Language code; empty = every language. */
	lang: string;
}

/**
 * A menu: the page tree of its folder (pages/<key>/, in each language from its pages) plus extra items.
 * The folder is not part of the pages' addresses.
 */
export interface Menu {
	/** Websites ask for a menu by key, e.g. main; also the name of its folder in the pages folder. */
	key: string;
	items: MenuItem[];
}

/** A language of the website. The first of site.languages is the main (default) language. */
export interface SiteLanguage {
	code: string;
	/** The language's own name, as a language switcher shows it (English, Deutsch, Français). */
	name: string;
	title: string;
	description: string;
	/**
	 * The language's home page: a link to a page (by default [[home]] for the main language, [[home.<code>]]
	 * for the others). Empty: none; the language falls back to the main language's home page.
	 */
	home: string;
}

export const LANGUAGE_PREFIXES = ['all', 'others'] as const;
export type LanguagePrefix = (typeof LANGUAGE_PREFIXES)[number];

export interface CmsSettings {
	version: 3;
	site: {
		url: string;
		/**
		 * Every language, with the website's title and description in it. The first is the main language:
		 * notes without `lang` are in it.
		 */
		languages: SiteLanguage[];
		/** Which addresses start with their language: every one (/en/…, the default) or all but the main language's. */
		languagePrefix: LanguagePrefix;
		links: string[];
		/** An emoji, a Lucide icon name or an image (vault path or URL). */
		icon: string;
		cover: string;
		coverAlt: string;
	};
	pages: { folder: string; attachments: string; properties: LinkProperty[] };
	menus: Menu[];
	content: { folder: string; attachments: string; bases: ContentBase[] };
	collections: { folder: string; attachments: string; items: Collection[] };
}

// ---------------------------------------------------------------------------------------------
// the defaults: a fresh install has exactly these, and they can't be deleted or renamed
// (mirrored in cms.normalize_config / cms.default_config)

/** Link properties every content base has. */
export const DEFAULT_BASE_PROPERTIES: readonly LinkProperty[] = [
	{ name: 'authors', collection: 'authors', multiple: true },
	{ name: 'category', collection: 'categories', multiple: false },
];
/** Properties every collection has. */
export const DEFAULT_COLLECTION_PROPERTIES: readonly TypedProperty[] = [{ name: 'links', type: 'multitext' }];
export const DEFAULT_LANGUAGE = 'en';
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

/** The name a language has in itself (de → Deutsch), from Intl.DisplayNames; '' if unknown. */
export function languageName(code: string): string {
	try {
		const n = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? '';
		return n === code ? '' : n.charAt(0).toLocaleUpperCase(code) + n.slice(1);
	} catch {
		return '';
	}
}

/** The main language: the first of the list. */
export function mainLanguage(s: CmsSettings): string {
	return s.site.languages[0]?.code ?? DEFAULT_LANGUAGE;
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

/** The built-in properties are in src/schema/properties.ts (`PROPERTIES`, by note kind). */

// ---------------------------------------------------------------------------------------------
// normalising what loadData() returns: every field present and of the right type, defaults present

function str(v: unknown, fallback: string): string {
	return typeof v === 'string' ? v : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
	return typeof v === 'boolean' ? v : fallback;
}

function arr(v: unknown): unknown[] {
	return Array.isArray(v) ? v : [];
}

function obj(v: unknown): Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** A folder path as the vault stores it: forward slashes, no leading, trailing or double slashes. */
export function cleanFolder(path: string): string {
	return path.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

/** A property or key name: trimmed; empty is not allowed. */
function name(v: unknown): string {
	return typeof v === 'string' ? v.trim() : '';
}

/** First of each name wins. */
function unique<T>(items: T[], key: (t: T) => string): T[] {
	const seen = new Set<string>();
	return items.filter((t) => (seen.has(key(t)) ? false : (seen.add(key(t)), true)));
}

/**
 * The stored items in their order (the user can reorder them), defaults with their fixed fields
 * forced back; a missing default is put back in front.
 */
function withDefaults<T extends { name: string }>(items: T[], defaults: readonly T[], force: (stored: T, d: T) => T): T[] {
	const missing = defaults.filter((d) => !items.some((i) => i.name === d.name)).map((d) => structuredClone(d));
	const kept = items.map((i) => {
		const d = defaults.find((x) => x.name === i.name);
		return d === undefined ? i : force(i, d);
	});
	return [...missing, ...kept];
}

function linkProperties(v: unknown): LinkProperty[] {
	return unique(
		arr(v)
			.map(obj)
			.map((p) => ({ name: name(p['name']), collection: name(p['collection']), multiple: bool(p['multiple'], false) }))
			.filter((p) => p.name !== ''),
		(p) => p.name,
	);
}

function typedProperties(v: unknown): TypedProperty[] {
	return unique(
		arr(v)
			.map(obj)
			.map((p) => {
				const type = str(p['type'], 'text');
				return { name: name(p['name']), type: (VALUE_TYPES as readonly string[]).includes(type) ? (type as ValueType) : 'text' };
			})
			.filter((p) => p.name !== ''),
		(p) => p.name,
	);
}

/** Listing names by language: codes in lower case; a language with neither title nor description is left out. */
function listNames(v: unknown): Record<string, ListName> {
	const out: Record<string, ListName> = {};
	for (const [k, x] of Object.entries(obj(v))) {
		const code = k.trim().toLowerCase();
		const n = { title: str(obj(x)['title'], ''), description: str(obj(x)['description'], '') };
		if (code !== '' && !(code in out) && (n.title !== '' || n.description !== '')) out[code] = n;
	}
	return out;
}

/** The title of a listing in a language: its own, else the main language's, else the list's name. */
export function listTitle(s: CmsSettings, item: { name: string; names: Record<string, ListName> }, lang: string): string {
	return item.names[lang]?.title || item.names[mainLanguage(s)]?.title || item.name;
}

function menuItems(v: unknown, lang = ''): MenuItem[] {
	return arr(v)
		.map(obj)
		.map((i, n) => {
			const order = Number(i['order']);
			return {
				label: str(i['label'], ''),
				target: str(i['target'], ''),
				// version 2 had no order: keep the old sequence
				order: Number.isFinite(order) && i['order'] !== undefined && i['order'] !== '' ? order : (n + 1) * 10,
				lang: name(i['lang'] ?? lang).toLowerCase(),
			};
		});
}

/** Settings as saved by an older version or edited by hand → complete version-3 settings with every default. */
export function normalizeSettings(raw: unknown): CmsSettings {
	const r = obj(raw);
	const d = DEFAULT_SETTINGS;
	// version 1 had only { contentRoot }: nothing else to keep
	const site = obj(r['site']);
	const pages = obj(r['pages']);
	const content = obj(r['content']);
	const collections = obj(r['collections']);
	// home: undefined while the stored language has none (filled in below by its place)
	type Lang = Omit<SiteLanguage, 'home'> & { home?: string };
	let languages: Lang[] = unique(
		arr(site['languages'])
			.map(obj)
			.map((l): Lang => ({ code: name(l['code']).toLowerCase(), name: str(l['name'], ''), title: str(l['title'], ''), description: str(l['description'], ''), home: 'home' in l ? str(l['home'], '') : undefined }))
			.filter((l) => l.code !== ''),
		(l) => l.code,
	);
	// earlier settings named the main language in site.mainLanguage (version 2 kept its title and
	// description on the site, outside the list): it moves to the front
	const main = name(site['mainLanguage']).toLowerCase();
	if (main !== '') {
		const old: Lang = languages.find((l) => l.code === main) ?? { code: main, name: '', title: str(site['title'], ''), description: str(site['description'], '') };
		languages = [old, ...languages.filter((l) => l !== old)];
	}
	if (languages.length === 0) languages = [{ ...d.site.languages[0]!, title: str(site['title'], ''), description: str(site['description'], '') }];
	const langs: SiteLanguage[] = languages.map((l, n) => ({ ...l, home: l.home ?? defaultHome(l.code, n === 0) }));
	const menus = 'menus' in r ? arr(r['menus']).map(obj) : [];
	const merged = new Map<string, Menu>();
	for (const m of menus) {
		const key = name(m['key']);
		if (key === '') continue;
		const items = menuItems(m['items'], name(m['lang']));
		const old = merged.get(key);
		if (old) old.items.push(...items);
		else merged.set(key, { key, items });
	}
	const bases = arr(content['bases'])
		.map(obj)
		.map((b): ContentBase => {
			const n = name(b['name']);
			return {
				name: n,
				names: listNames(b['names']),
				folder: cleanFolder(str(b['folder'], n)),
				route: cleanFolder(str(b['route'], n.toLowerCase())),
				properties: withDefaults(linkProperties(b['properties']), DEFAULT_BASE_PROPERTIES, (p, dp) => ({ ...p, collection: dp.collection, multiple: dp.multiple })),
			};
		})
		.filter((b) => b.name !== '');
	const items = arr(collections['items'])
		.map(obj)
		.map((c): Collection => {
			const n = name(c['name']);
			const kind: Collection['kind'] = n === 'media' ? 'media' : 'entries';
			return {
				name: n,
				names: listNames(c['names']),
				folder: cleanFolder(str(c['folder'], n)),
				kind,
				public: kind === 'media' ? false : bool(c['public'], false),
				route: cleanFolder(str(c['route'], n.toLowerCase())),
				nested: bool(c['nested'], false),
				properties: withDefaults(typedProperties(c['properties']), DEFAULT_COLLECTION_PROPERTIES, (p, dp) => ({ ...p, type: dp.type })),
			};
		})
		.filter((c) => c.name !== '');
	return {
		version: 3,
		site: {
			url: str(site['url'], ''),
			languages: langs,
			languagePrefix: (LANGUAGE_PREFIXES as readonly string[]).includes(site['languagePrefix'] as string) ? (site['languagePrefix'] as LanguagePrefix) : 'all',
			links: arr(site['links']).filter((l): l is string => typeof l === 'string'),
			icon: str(site['icon'], ''),
			cover: str(site['cover'], ''),
			coverAlt: str(site['coverAlt'], ''),
		},
		pages: {
			folder: cleanFolder(str(pages['folder'], d.pages.folder)),
			attachments: cleanFolder(str(pages['attachments'], d.pages.attachments)),
			properties: linkProperties(pages['properties']),
		},
		menus: withDefaults(
			[...merged.values()].map((m) => ({ ...m, name: m.key })),
			d.menus.map((m) => ({ ...m, name: m.key })),
			(m) => m,
		).map(({ key, items: i }) => ({ key, items: i })),
		content: {
			folder: cleanFolder(str(content['folder'], d.content.folder)),
			attachments: cleanFolder(str(content['attachments'], d.content.attachments)),
			bases: unique(withDefaults(bases, d.content.bases, (b) => b), (b) => b.name),
		},
		collections: {
			folder: cleanFolder(str(collections['folder'], d.collections.folder)),
			attachments: cleanFolder(str(collections['attachments'], d.collections.attachments)),
			items: unique(withDefaults(items, d.collections.items, (c) => c), (c) => c.name),
		},
	};
}

// ---------------------------------------------------------------------------------------------
// where a note belongs (same rule as cms.locate in supabase/cms.sql)

export type Area = 'page' | 'content' | 'collection';

export interface Location {
	area: Area;
	/** The content base or collection name; `pages` for pages. */
	name: string;
	/** Path below the page, base or collection folder. */
	rel: string;
	/**
	 * Content only: the folder (below the base folder) of the multipage post the note belongs to,
	 * or null for a single post directly in the base folder. The post's start page is the note named
	 * like that folder, inside it (the Folder notes plugin's layout).
	 */
	post: string | null;
}

/** Whether the note at `path` is a folder note: named exactly like the folder it is in. */
export function isFolderNote(path: string): boolean {
	const parts = path.replace(/\.md$/i, '').split('/');
	return parts.length > 1 && parts[parts.length - 1] === parts[parts.length - 2];
}

function below(path: string, folder: string): string | null {
	if (folder === '') return path;
	return path.startsWith(folder + '/') ? path.slice(folder.length + 1) : null;
}

function join(...parts: string[]): string {
	return parts.filter((p) => p !== '').join('/');
}

/**
 * The area of a note at `path`, or null if the CMS does not process it: outside the three folders,
 * in a folder of the content or collections folder that is not registered, or in an attachments folder.
 * The most specific folder wins, so a base or collection folder may sit inside another area.
 */
export function locate(path: string, s: CmsSettings): Location | null {
	type Hit = Omit<Location, 'post'>;
	if (!/\.md$/i.test(path) || isConflictCopy(path)) return null;
	const candidates: Array<Hit & { folder: string; attachments: string }> = [];
	for (const b of s.content.bases) {
		const folder = join(s.content.folder, b.folder);
		const rel = below(path, folder);
		if (rel !== null) candidates.push({ area: 'content', name: b.name, rel, folder, attachments: attachmentsFolder(s, 'content') });
	}
	for (const c of s.collections.items) {
		const folder = join(s.collections.folder, c.folder);
		const rel = below(path, folder);
		if (rel !== null) candidates.push({ area: 'collection', name: c.name, rel, folder, attachments: attachmentsFolder(s, 'collection') });
	}
	const pageRel = s.pages.folder === '' ? null : below(path, s.pages.folder);
	if (pageRel !== null) candidates.push({ area: 'page', name: 'pages', rel: pageRel, folder: s.pages.folder, attachments: attachmentsFolder(s, 'page') });
	candidates.sort((a, b) => b.folder.length - a.folder.length);
	const hit = candidates[0];
	if (hit === undefined) return null;
	if (hit.attachments !== '' && below(path, hit.attachments) !== null) return null;
	const post = hit.area === 'content' && hit.rel.includes('/') ? (hit.rel.split('/')[0] ?? null) : null;
	return { area: hit.area, name: hit.name, rel: hit.rel, post };
}

/** Where "New note in…" can put a note: each content base, the pages folder, each menu's folder and each
 *  collection except media, with its folder (null when the area has no folder). */
export interface NoteTarget {
	area: Area;
	name: string;
	label: string;
	folder: string | null;
}

export function noteTargets(s: CmsSettings): NoteTarget[] {
	const pages = homeFolder(s, 'page', 'pages');
	return [
		...s.content.bases.map((b) => ({ area: 'content' as const, name: b.name, label: `Content: ${b.name}`, folder: homeFolder(s, 'content', b.name) })),
		{ area: 'page' as const, name: 'pages', label: 'Pages (in no menu)', folder: pages },
		...s.menus.map((m) => ({ area: 'page' as const, name: 'pages', label: `Menu: ${m.key}`, folder: pages === null ? null : `${pages}/${m.key}` })),
		...s.collections.items.filter((c) => c.kind !== 'media').map((c) => ({ area: 'collection' as const, name: c.name, label: `Collection: ${c.name}`, folder: homeFolder(s, 'collection', c.name) })),
	];
}

/** The menu a page belongs to: the first folder of its path below the pages folder, if a menu has that key. */
export function pageMenu(rel: string, s: CmsSettings): string | null {
	const first = rel.includes('/') ? rel.split('/')[0]! : null;
	return first !== null && s.menus.some((m) => m.key === first) ? first : null;
}

/** The folder a new note of a page area, base or collection goes to. */
export function homeFolder(s: CmsSettings, area: Area, itemName: string): string | null {
	if (area === 'page') return s.pages.folder;
	if (area === 'content') {
		const b = s.content.bases.find((x) => x.name === itemName);
		return b ? join(s.content.folder, b.folder) : null;
	}
	const c = s.collections.items.find((x) => x.name === itemName);
	return c ? join(s.collections.folder, c.folder) : null;
}

/** The attachments folder of the area a note belongs to. */
export function attachmentsFolder(s: CmsSettings, area: Area): string {
	const a = area === 'page' ? s.pages : area === 'content' ? s.content : s.collections;
	// empty = the area has no attachments folder (not: the whole area is one)
	return a.attachments === '' ? '' : join(a.folder, a.attachments);
}

/** Every folder the settings name: the three areas, their attachments folders, each base and collection, each menu's. */
export function configuredFolders(s: CmsSettings): string[] {
	const folders = [
		s.pages.folder,
		s.content.folder,
		s.collections.folder,
		attachmentsFolder(s, 'page'),
		attachmentsFolder(s, 'content'),
		attachmentsFolder(s, 'collection'),
		...s.content.bases.map((b) => homeFolder(s, 'content', b.name) ?? ''),
		...s.collections.items.map((c) => homeFolder(s, 'collection', c.name) ?? ''),
		...s.menus.map((m) => join(s.pages.folder, m.key)),
	];
	return [...new Set(folders.filter((f) => f !== ''))];
}

/** The link properties of a note's area (pages or its content base); collections have typed ones. */
export function linkPropertiesOf(s: CmsSettings, loc: Location): LinkProperty[] {
	if (loc.area === 'page') return s.pages.properties;
	if (loc.area === 'content') return s.content.bases.find((b) => b.name === loc.name)?.properties ?? [];
	return [];
}

export function collectionOf(s: CmsSettings, loc: Location): Collection | null {
	return loc.area === 'collection' ? (s.collections.items.find((c) => c.name === loc.name) ?? null) : null;
}

/** A name for a base, collection or property: letters, digits, hyphen and underscore; not taken. */
export function nameProblem(value: string, taken: readonly string[], reserved: readonly string[] = []): string | null {
	const v = value.trim();
	if (v === '') return 'Enter a name.';
	if (!/^[\p{L}\p{N}_-]+$/u.test(v)) return 'Use only letters, digits, hyphens and underscores.';
	if (taken.includes(v)) return `"${v}" already exists.`;
	if (reserved.includes(v)) return `"${v}" is a built-in property.`;
	return null;
}

/** A language code: a name compared in lower case, as it is stored (`DE` is taken when `de` exists). */
export function codeProblem(value: string, taken: readonly string[]): string | null {
	return nameProblem(value.trim().toLowerCase(), taken.map((t) => t.toLowerCase()));
}

/** A number written as text, as cms.is_number accepts it: decimal notation only. */
export const NUMBER_RE = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d{1,3})?$/;

/** Is `value` valid for a collection property of `type`? Values come from Obsidian's frontmatter. */
export function valueFits(type: ValueType, value: unknown): boolean {
	if (value === null || value === undefined || value === '') return true;
	switch (type) {
		case 'text':
			return typeof value === 'string' || typeof value === 'number';
		case 'multitext':
			return Array.isArray(value) ? value.every((v) => typeof v === 'string' || typeof v === 'number') : typeof value === 'string';
		case 'number':
			return (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && NUMBER_RE.test(value.trim()));
		case 'checkbox':
			return typeof value === 'boolean' || value === 'true' || value === 'false';
		case 'date':
			return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
		case 'datetime':
			return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/.test(value.trim());
	}
}
