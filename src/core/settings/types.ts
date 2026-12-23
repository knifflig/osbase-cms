/**
 * The plugin settings: the site, pages, menus, content bases, collections and logging. They are the
 * CMS configuration for the database too: SupaBase Jump syncs this plugin's `data.json` (with its
 * option "Sync settings, themes and plugins") into `public.vault_files`, and `cms.process_file` reads
 * it into `cms.sites.config`. The same defaults and rules are in the setup SQL (supabase/versions) (`cms.config_*`,
 * `cms.locate`); supabase/fixtures/settings.json is the default settings as JSON, used by both tests.
 */
import type { OptionalFeatureId } from '../features';
import type { ThemeSettings } from './theme';

/** Property types a collection property can have: Obsidian's own (`.obsidian/types.json`). */
export const VALUE_TYPES = ['text', 'multitext', 'number', 'checkbox', 'date', 'datetime'] as const;
export type ValueType = (typeof VALUE_TYPES)[number];

/** A property of a collection's entries, with an Obsidian property type. */
export interface TypedProperty {
	name: string;
	type: ValueType;
}

/** How many links a link property holds: one entry or a list of entries. */
export const LINK_TYPES = ['single', 'list'] as const;
export type LinkType = (typeof LINK_TYPES)[number];

/** A property of pages or of a content base: links to entries of one collection. */
export interface LinkProperty {
	name: string;
	collection: string;
	type: LinkType;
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
	/** Attachments folder inside the base's folder ('' = none). */
	attachments: string;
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
	/** Attachments folder inside the collection's folder ('' = none). */
	attachments: string;
	properties: TypedProperty[];
}

/** An entry below a menu item. */
export interface MenuSubItem {
	/** Shown text; empty = the target's title. */
	label: string;
	/** A note (vault path, or a wikilink or name), a content base or collection (its name) or a URL. */
	target: string;
}

/** An entry of a menu, in list order, with its sub-items. */
export interface MenuItem extends MenuSubItem {
	/** Language code; empty = every language. */
	lang: string;
	items: MenuSubItem[];
	/**
	 * The Sign in item only (target SIGN_IN_TARGET): whether the website leaves it out. Every default
	 * menu has exactly one Sign in item (shown in the header, hidden in the footer by default); it can't
	 * be deleted, has no label, language or sub-items, and other items don't have this field.
	 */
	hidden?: boolean;
}

/** Where a menu's items line up on a wide screen: at the start, in the middle or at the end of their bar. */
export const MENU_ORIENTATIONS = ['left', 'middle', 'right'] as const;
export type MenuOrientation = (typeof MENU_ORIENTATIONS)[number];

/** A menu: exactly the items listed here, nothing is added from folders. */
export interface Menu {
	/** Websites ask for a menu by key, e.g. header. */
	key: string;
	/** Where its items line up (cms_shell's menu_orientation); small screens show them in a sheet. */
	orientation: MenuOrientation;
	/**
	 * The footer menu only: hides the website's "Built with osBase CMS" reference (cms_site.hide_reference).
	 * Other menus don't have it.
	 */
	hideReference?: boolean;
	items: MenuItem[];
}

/** The site's logo, for the header and wherever a custom website needs it. */
export interface SiteLogo {
	name: string;
	alt: string;
	/** The logo file: a vault path (or a link). */
	path: string;
	/** The logo already shows the name: the site title next to it is hidden. */
	wordmark: boolean;
}

/** A language of the website. The first of site.languages is the main (default) language. */
export interface SiteLanguage {
	code: string;
	/** The language's own name, as a language switcher shows it (English, Deutsch, Français). */
	name: string;
	title: string;
	description: string;
	/**
	 * The language's home page: a vault path (by default pages/home.md for the main language,
	 * pages/home.<code>.md for the others) or a link. Empty: none; the language falls back to the main
	 * language's home page.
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

/** The parts of the plugin that log, each its own category below `osbase-cms`. */
export const LOG_AREAS = ['settings', 'notes', 'structure', 'check', 'dashboard', 'setup', 'vault', 'jump', 'log', 'website'] as const;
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

/** Where the website preview opens on desktop: in a split beside the note, or in the note's own tab. */
export const WEBSITE_PLACES = ['beside', 'tab'] as const;
export type WebsitePlace = (typeof WEBSITE_PLACES)[number];

/**
 * The website preview in Obsidian ("Show on website", "Open website"). Plugin only: the database does
 * not read it, so it is not in supabase/fixtures/settings.json nor in cms.default_config. The Supabase
 * URL and publishable key come from SupaBase Jump (src/adapters/jump.ts), not from here.
 */
export interface WebsiteSettings {
	/**
	 * The website preview in Obsidian: the globe buttons, the preview commands and, on desktop, the
	 * local server. Off: none of them, and open previews close.
	 */
	previews: boolean;
	/**
	 * Use the custom app of `app` instead of the app osBase CMS delivers. On with an empty `app`
	 * counts as off (appRepo). Settings saved before this switch existed get it on when `app` is set.
	 */
	useCustomApp: boolean;
	/**
	 * A custom app: the GitHub repository (owner/name) whose release of this plugin's version has the
	 * website build to use instead of the app osBase CMS delivers (DEFAULT_RELEASE_REPO); '' = none.
	 * Kept while useCustomApp is off. A custom app has its own design.
	 */
	app: string;
	/** The local server's port (desktop), chosen on first use and kept, as the website's sign-in lives in its origin. */
	port: number | null;
	/** Where the preview opens by default on desktop; on mobile it always takes the note's tab. */
	place: WebsitePlace;
}

export interface CmsSettings {
	version: 4;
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
		/** The favicon: an image (vault path or URL), an emoji or a Lucide icon name. */
		favicon: string;
		logo: SiteLogo;
		/** The logo for dark mode: a vault path (or a link), same rules as logo.path; '' = the logo in both modes. */
		logoDark: string;
		/** The picture for shared links: a vault path. */
		cover: string;
		coverAlt: string;
	};
	pages: {
		folder: string;
		attachments: string;
		properties: LinkProperty[];
		/** Pages (home included) show their title above the text; off: each page writes its own `# Title`. */
		showTitles: boolean;
	};
	menus: Menu[];
	content: {
		folder: string;
		bases: ContentBase[];
		/** Multipage content: each post keeps its attachments in this folder inside the post's folder. */
		postAttachments: { on: boolean; folder: string };
	};
	collections: { folder: string; items: Collection[] };
	logging: LoggingSettings;
	/** The optional features (src/core/features.ts) that are on. */
	features: Record<OptionalFeatureId, boolean>;
	website: WebsiteSettings;
	/** The website's theme (src/core/settings/theme.ts); the database builds its CSS. */
	theme: ThemeSettings;
	/** The database sends change broadcasts, so open pages of the website update themselves. */
	live: boolean;
}
