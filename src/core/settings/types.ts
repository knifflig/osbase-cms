/**
 * The plugin settings: the site, pages, menus, content bases, collections and logging. They are the
 * CMS configuration for the database too: SupaBase Jump syncs this plugin's `data.json` (with its
 * option "Sync settings, themes and plugins") into `public.vault_files`, and `cms.process_file` reads
 * it into `cms.sites.config`. The same defaults and rules are in supabase/cms.sql (`cms.config_*`,
 * `cms.locate`); supabase/fixtures/settings.json is the default settings as JSON, used by both tests.
 */
import type { OptionalFeatureId } from '../features';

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

/** LogTape's levels, lowest first. */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warning', 'error', 'fatal'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Where log records go: the log file, the Log tab in the right sidebar, the developer console. `off`: nothing. */
export type TargetLevel = LogLevel | 'off';
export const LOG_TARGETS = ['file', 'view', 'console'] as const;
export type LogTarget = (typeof LOG_TARGETS)[number];

/** The parts of the plugin that log, each its own category below `supabase-cms`. */
export const LOG_AREAS = ['settings', 'notes', 'structure', 'check', 'dashboard', 'setup', 'vault', 'jump', 'log'] as const;
export type LogArea = (typeof LOG_AREAS)[number];

/**
 * Logging. With debug off only the fixed levels of DEBUG_OFF apply; with debug on the levels per
 * target and area chosen here. The database reads only `tableDays` (cms.logs retention).
 */
export interface LoggingSettings {
	debug: boolean;
	/** Lowest level per target while debug is on. */
	levels: Record<LogTarget, TargetLevel>;
	/** Lowest level per area while debug is on; an area not listed logs at the targets' levels. */
	areas: Partial<Record<LogArea, LogLevel>>;
	/** Log files older than this many days are deleted by the plugin. */
	fileDays: number;
	/** Rows of cms.logs older than this many days are deleted by the database; 0 = keep them. */
	tableDays: number;
}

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
	logging: LoggingSettings;
	/** The optional features (src/core/features.ts) that are on. */
	features: Record<OptionalFeatureId, boolean>;
}
