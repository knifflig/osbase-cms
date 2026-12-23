/**
 * Normalising what loadData() returns: every field present and of the right type, defaults present.
 * Total: never throws, whatever the input (cms.normalize_config is the SQL mirror).
 */
import { DEFAULT_FEATURES, isLockedFeature, OPTIONAL_FEATURES } from '../features';
import { cleanFolder } from '../location/paths';
import { normalizeTheme } from './theme';
import { DEFAULT_BASE_PROPERTIES, DEFAULT_COLLECTION_PROPERTIES, DEFAULT_LOGGING, ATTACHMENTS, DEFAULT_RELEASE_REPO, DEFAULT_SETTINGS, DEFAULT_MENUS, DEFAULT_WEBSITE, defaultHome, FOOTER_MENU, HEADER_MENU, isSignIn, SIGN_IN_TARGET, signInItem } from './defaults';
import {
	type CmsSettings,
	type Collection,
	type ContentBase,
	LANGUAGE_PREFIXES,
	type LanguagePrefix,
	type LinkProperty,
	LINK_TYPES,
	type LinkType,
	type ListName,
	LOG_AREAS,
	LOG_LEVELS,
	LOG_TARGETS,
	type LoggingSettings,
	type LogLevel,
	type Menu,
	type MenuItem,
	MENU_ORIENTATIONS,
	type MenuOrientation,
	type MenuSubItem,
	type SiteLanguage,
	type TargetLevel,
	type TypedProperty,
	VALUE_TYPES,
	type ValueType,
	WEBSITE_PLACES,
	type WebsitePlace,
	type WebsiteSettings,
} from './types';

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

/** A whole number of days, at least `min`; anything else is the fallback. */
function days(v: unknown, fallback: number, min: number): number {
	return typeof v === 'number' && Number.isInteger(v) && v >= min ? v : fallback;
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
			.map((p) => {
				// version 3 had multiple: true | false
				const type: LinkType = (LINK_TYPES as readonly unknown[]).includes(p['type']) ? (p['type'] as LinkType) : bool(p['multiple'], false) ? 'list' : 'single';
				return { name: name(p['name']), collection: name(p['collection']), type };
			})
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

/** An item's sub-items; one that targets the Sign in item is dropped (it can't be a sub-item). */
function subItems(v: unknown): MenuSubItem[] {
	return arr(v)
		.map(obj)
		.map((i) => ({ label: str(i['label'], ''), target: str(i['target'], '') }))
		.filter((i) => !isSignIn(i));
}

/** One item; the Sign in item has only its target and `hidden` (undefined here: the menu's default). */
function menuItem(i: Record<string, unknown>, lang: string): MenuItem {
	const target = str(i['target'], '');
	if (isSignIn({ target })) return { label: '', target: SIGN_IN_TARGET, lang: '', items: [], hidden: typeof i['hidden'] === 'boolean' ? i['hidden'] : undefined };
	return { label: str(i['label'], ''), target, lang: name(i['lang'] ?? lang).toLowerCase(), items: subItems(i['items']) };
}

/**
 * A default menu has exactly one Sign in item: the first one keeps its place and `hidden` (missing:
 * shown in the header, hidden in the footer); one that is missing is added last. Any other menu has
 * none (the target is reserved).
 */
function withSignIn(menu: Menu): Menu {
	const own = (DEFAULT_MENUS as readonly string[]).includes(menu.key);
	let seen = false;
	const items = menu.items.flatMap((i): MenuItem[] => {
		if (!isSignIn(i)) return [i];
		if (!own || seen) return [];
		seen = true;
		return [signInItem(menu.key, i.hidden)];
	});
	return { ...menu, items: own && !seen ? [...items, signInItem(menu.key)] : items };
}

/**
 * A menu's items in list order. Version 3 placed items by an order number: they are sorted by it
 * (stable; an item without one keeps its place as (index + 1) * 10, as version 2 had no order).
 */
function menuItems(v: unknown, lang = ''): MenuItem[] {
	return arr(v)
		.map(obj)
		.map((i, n) => {
			const order = Number(i['order']);
			return {
				at: Number.isFinite(order) && i['order'] !== undefined && i['order'] !== '' && i['order'] !== null ? order : (n + 1) * 10,
				item: menuItem(i, lang),
			};
		})
		.map((x, n) => ({ ...x, n }))
		.sort((a, b) => a.at - b.at || a.n - b.n)
		.map((x) => x.item);
}

function isLevel(v: unknown): v is LogLevel {
	return typeof v === 'string' && (LOG_LEVELS as readonly string[]).includes(v);
}

/** The logging block: unknown levels, targets and areas fall back to the defaults or are dropped. */
export function normalizeLogging(raw: unknown): LoggingSettings {
	const r = obj(raw);
	const d = DEFAULT_LOGGING;
	const levels = obj(r['levels']);
	const areas = obj(r['areas']);
	const level = (v: unknown, fallback: TargetLevel): TargetLevel => (v === 'off' || isLevel(v) ? v : fallback);
	return {
		debug: bool(r['debug'], d.debug),
		levels: Object.fromEntries(LOG_TARGETS.map((t) => [t, level(levels[t], d.levels[t])])) as LoggingSettings['levels'],
		areas: Object.fromEntries(LOG_AREAS.filter((a) => isLevel(areas[a])).map((a) => [a, areas[a]])),
		fileDays: days(r['fileDays'], d.fileDays, 1),
		tableDays: days(r['tableDays'], d.tableDays, 0),
	};
}

/** Settings as saved by an older version or edited by hand → complete version-4 settings with every default. */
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
	const pagesFolder = cleanFolder(str(pages['folder'], d.pages.folder));
	const langs: SiteLanguage[] = languages.map((l, n) => ({ ...l, home: l.home ?? defaultHome(l.code, n === 0, pagesFolder) }));
	const menus = 'menus' in r ? arr(r['menus']).map(obj) : [];
	const merged = new Map<string, Menu>();
	// version 3's main menu is the header menu (unless one is already called header)
	const renameMain = !menus.some((m) => name(m['key']) === HEADER_MENU);
	for (const m of menus) {
		const stored = name(m['key']);
		const key = stored === 'main' && renameMain ? HEADER_MENU : stored;
		if (key === '') continue;
		const items = menuItems(m['items'], name(m['lang']));
		const old = merged.get(key);
		if (old) old.items.push(...items);
		else {
			// the first menu of a key gives the fields: centred unless it says otherwise; the footer's reference shown unless hidden
			const orientation = (MENU_ORIENTATIONS as readonly unknown[]).includes(m['orientation']) ? (m['orientation'] as MenuOrientation) : 'middle';
			merged.set(key, key === FOOTER_MENU ? { key, orientation, hideReference: bool(m['hideReference'], false), items } : { key, orientation, items });
		}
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
				// version 3 had one attachments folder for all bases; each base now has its own
				attachments: cleanFolder(str(b['attachments'], ATTACHMENTS)),
				properties: withDefaults(linkProperties(b['properties']), DEFAULT_BASE_PROPERTIES, (p, dp) => ({ ...p, collection: dp.collection, type: dp.type })),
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
				attachments: cleanFolder(str(c['attachments'], ATTACHMENTS)),
				properties: withDefaults(typedProperties(c['properties']), DEFAULT_COLLECTION_PROPERTIES, (p, dp) => ({ ...p, type: dp.type })),
			};
		})
		.filter((c) => c.name !== '');
	const logo = obj(site['logo']);
	const postAttachments = obj(content['postAttachments']);
	return {
		version: 4,
		site: {
			url: str(site['url'], ''),
			languages: langs,
			languagePrefix: (LANGUAGE_PREFIXES as readonly string[]).includes(site['languagePrefix'] as string) ? (site['languagePrefix'] as LanguagePrefix) : 'all',
			links: arr(site['links']).filter((l): l is string => typeof l === 'string'),
			// version 3 called the favicon icon
			favicon: str(site['favicon'], str(site['icon'], '')),
			logo: { name: str(logo['name'], ''), alt: str(logo['alt'], ''), path: str(logo['path'], ''), wordmark: bool(logo['wordmark'], false) },
			logoDark: str(site['logoDark'], ''),
			cover: str(site['cover'], ''),
			coverAlt: str(site['coverAlt'], ''),
		},
		pages: {
			folder: pagesFolder,
			attachments: cleanFolder(str(pages['attachments'], d.pages.attachments)),
			properties: linkProperties(pages['properties']),
			showTitles: bool(pages['showTitles'], d.pages.showTitles),
		},
		// the default menus first, header then footer; the others after them in their stored order
		menus: [
			...d.menus.map((m) => merged.get(m.key) ?? structuredClone(m)),
			...[...merged.values()].filter((m) => !d.menus.some((x) => x.key === m.key)),
		].map(withSignIn),
		content: {
			folder: cleanFolder(str(content['folder'], d.content.folder)),
			bases: unique(withDefaults(bases, d.content.bases, (b) => b), (b) => b.name),
			postAttachments: { on: bool(postAttachments['on'], false), folder: cleanFolder(str(postAttachments['folder'], d.content.postAttachments.folder)) },
		},
		collections: {
			folder: cleanFolder(str(collections['folder'], d.collections.folder)),
			items: unique(withDefaults(items, d.collections.items, (c) => c), (c) => c.name),
		},
		logging: normalizeLogging(r['logging']),
		features: normalizeFeatures(r['features']),
		theme: normalizeTheme(r['theme']),
		live: bool(r['live'], d.live),
		website: normalizeWebsite(r['website']),
	};
}

/** A GitHub repository as owner/name (GitHub's own characters for both). */
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/;

/** Whether a text is a GitHub repository as owner/name. */
export function isRepo(text: string): boolean {
	return REPO.test(text.trim());
}

/**
 * The website preview: previews on or off (default on), Use custom app, a custom app as owner/name or
 * '' (none), a port of 1024–65535 or none, a known place. Earlier versions kept the repository in
 * `releaseRepo`, with the delivered app's repository as the default: it is read when `app` is missing,
 * the delivered app's repository becoming ''. Settings saved before Use custom app existed get it on
 * once when they name a custom app; from then on the stored switch counts. A publishable key stored by
 * an earlier version is dropped: the key now comes from SupaBase Jump. Plugin only: the database does
 * not read these (PLUGIN_ONLY_SETTINGS), so cms.normalize_config has no twin of this.
 */
export function normalizeWebsite(raw: unknown): WebsiteSettings {
	const r = obj(raw);
	const d = DEFAULT_WEBSITE;
	const repo = name('app' in r ? r['app'] : r['releaseRepo']);
	const app = isRepo(repo) && repo !== DEFAULT_RELEASE_REPO ? repo : d.app;
	const port = r['port'];
	return {
		previews: bool(r['previews'], d.previews),
		useCustomApp: bool(r['useCustomApp'], app !== ''),
		app,
		port: typeof port === 'number' && Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : d.port,
		place: (WEBSITE_PLACES as readonly unknown[]).includes(r['place']) ? (r['place'] as WebsitePlace) : d.place,
	};
}

/** The optional features: known ids only, each a boolean (default off); a feature still to come (LOCKED_FEATURES) is always off. */
export function normalizeFeatures(raw: unknown): CmsSettings['features'] {
	const r = obj(raw);
	return Object.fromEntries(OPTIONAL_FEATURES.map((id) => [id, isLockedFeature(id) ? false : bool(r[id], DEFAULT_FEATURES[id])])) as CmsSettings['features'];
}
