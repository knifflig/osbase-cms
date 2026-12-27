/**
 * The contract between the website and the CMS additions of API 2.2 (supabase/versions/cms.v5.sql).
 * Written before either side, so the SQL work and the app work build against the same shapes.
 * Row shapes of API 2.1 (cms_site, cms_menus, cms_entries, ...) are ported from lib/cms/types.ts
 * by the app core; this file holds only what 2.2 adds. Change it only together with the SQL.
 */
import * as z from 'zod/mini';
import { vaultQuery, type Vault } from './naming';

/**
 * The API majors this app reads; boot stops with a message on any other. 2 names the vault id `site`, 3
 * `vault_id` (src/cms/naming.ts); the shapes below are the same in both.
 */
export const CMS_API_MAJORS = [2, 3] as const;
/** The lowest API version with everything below. */
export const CMS_API_MIN = '2.2';

const text = z.nullable(z.string());

/** One language of the site, as `cms_site` has it (only the columns the shell needs to boot). */
export const shellSite = z.looseObject({
	lang: z.string(),
	name: text,
	position: z.number(),
	main: z.boolean(),
	prefix: z.string(),
	title: text,
	description: text,
	url: text,
	favicon: text,
	logo: text,
	logo_alt: text,
	logo_name: text,
	logo_wordmark: z.nullable(z.boolean()),
	cover: text,
	cover_alt: text,
	home_path: text,
	// API 2.4 (absent before: today's behaviour). The dark scheme's logo (same rules as `logo`); whether
	// pages show their title block (false: the note's own `# …` is its title); whether the footer hides
	// its "Built with osBase CMS" reference
	logo_dark: z.optional(text),
	show_titles: z.optional(z.nullable(z.boolean())),
	hide_reference: z.optional(z.nullable(z.boolean())),
});

/** One menu item, as `cms_menus` has it. */
export const shellMenuItem = z.looseObject({
	lang: z.string(),
	menu: z.string(),
	position: z.number(),
	depth: z.number(),
	parent: z.nullable(z.number()),
	label: text,
	path: text,
	url: text,
	target_lang: text,
	// API 2.5: 'sign-in' for the menu's Sign in item while it is shown (label 'Sign in', no path or url); null else
	kind: z.optional(text),
});

/**
 * `cms_shell(p_site)` (API 3: `cms_shell(p_vault_id)`): everything the app needs to boot, in one request (rpc, POST).
 * - sites: every language of the site, main language first (cms_site rows)
 * - menus: every visible menu item of every language (cms_menus rows)
 * - theme_css: the theme built from the plugin's theme settings (preset tokens + custom CSS, with
 *   @import and url() to other hosts removed); '' when nothing is set
 * - live: whether the site sends change broadcasts (the settings can turn them off)
 * - api_version: cms_api_version()
 * - menu_orientation (2.4): { header: 'left' | 'middle' | 'right', footer: … }
 * - sites[].logo_dark, show_titles, hide_reference (2.4)
 * - menus[].kind (2.5): 'sign-in' where the sign-in button goes
 * theme_css may set (2.4) --link, --font-size-base and --type-ratio, --measure, and @font-face rules.
 * An unknown site answers { sites: [], menus: [], theme_css: '', live: false, api_version }.
 */
export const shell = z.looseObject({
	sites: z.array(shellSite),
	menus: z.array(shellMenuItem),
	theme_css: z.string(),
	live: z.boolean(),
	api_version: z.string(),
	// API 2.4: where each menu's items sit on wide screens, by menu key (default middle)
	menu_orientation: z.optional(z.nullable(z.record(z.string(), z.string()))),
});
export type Shell = z.infer<typeof shell>;

/**
 * Change broadcasts (Realtime Broadcast from the database, event `changed`).
 * The topics carry the vault id in API 2 and 3 alike (in 2.x the same value for every site
 * registered by its vault id alone). Both topics are private channels (only the database sends): join each with
 * `supabase.channel(topic, { config: { private: true } })`; a public join hears nothing.
 * - `cms:<vault id>` (anyone, the anon key is enough): paths anyone may read, or all: true after a rebuild
 * - `cms-edit:<vault id>` (the site's editors, signed in): every changed path, drafts included
 * `bases`: the content bases and collections whose listings changed (listing pages reload).
 */
export const CHANGE_EVENT = 'changed';
export const publicTopic = (vaultId: string): string => `cms:${vaultId}`;
export const editorTopic = (vaultId: string): string => `cms-edit:${vaultId}`;
export const changePayload = z.union([
	z.object({ all: z.literal(true) }),
	z.object({ paths: z.array(z.string()), bases: z.optional(z.array(z.string())) }),
]);
export type ChangePayload = z.infer<typeof changePayload>;

/**
 * XML endpoints (PostgREST, GET, any Accept header; the key goes in the query string, so both
 * functions take an `apikey` parameter they ignore).
 * - cms_sitemap(site, apikey) (API 3: vault_id): sitemap of every public, indexable address with lastmod and hreflang
 * - cms_feed(site, lang, apikey) (API 3: vault_id): RSS 2.0 of the content entries of one language, newest first
 */
export function sitemapUrl(supabaseUrl: string, key: string, vault: Vault): string {
	return `${supabaseUrl}/rest/v1/rpc/cms_sitemap?${vaultQuery(vault)}&apikey=${encodeURIComponent(key)}`;
}
export function feedUrl(supabaseUrl: string, key: string, vault: Vault, lang: string): string {
	return `${supabaseUrl}/rest/v1/rpc/cms_feed?${vaultQuery(vault)}&lang=${encodeURIComponent(lang)}&apikey=${encodeURIComponent(key)}`;
}

/**
 * The app's configuration: `config.json` next to index.html on a host, or the URL fragment in Obsidian's
 * preview (`#/<cms path>&cms=<base64url JSON>`, read only on 127.0.0.1/localhost and in blob: and
 * about: documents, src/boot/launch.ts trustsFragment). Never content; the publishable key is
 * public by design. The one exception is `accessToken`, which only the preview sends.
 */
export const appConfig = z.object({
	supabaseUrl: z.string(),
	key: z.string(),
	/** The vault id from SupaBase Jump's settings: it names the site in the CMS. */
	vaultId: z.string(),
	preview: z.optional(z.boolean()),
	/** How the router reads addresses: the History API (default) or the fragment (#/en/post). */
	router: z.optional(z.enum(['history', 'hash'])),
	/**
	 * Preview only: a short-lived access token of the editor's SupaBase Jump sign-in, which Obsidian lends
	 * the preview so it reads as that editor (members-only pages, drafts, the editors' live topic). The app
	 * sends it as the bearer of every request and to Realtime, never refreshes it and never stores it; the
	 * plugin sends a new one before it expires as a new fragment (src/auth/borrowed.ts). Never the refresh
	 * token: two clients refreshing one token would trip Supabase's reuse detection and sign Jump out.
	 */
	accessToken: z.optional(z.string()),
	/**
	 * The version of the osBase CMS plugin that serves or published this build (the plugin sets it in
	 * the preview's fragment and in config.json). The footer's reference shows it; without it, the web
	 * app's own version (package.json).
	 */
	pluginVersion: z.optional(z.string()),
});
export type AppConfig = z.infer<typeof appConfig>;
