// The rows of the CMS read API (API 2.1, cms_api_version()) that the website reads, ported from the
// starter's lib/cms/types.ts (lib/cms/types.ts) to zod/mini. Parsed at the boundary: when the API
// changes, the error names the view and the field. Unknown columns pass through. What API 2.2 adds is in
// contract.ts. The cms_paths and cms_relations rows only the views read are in src/views/rows.ts, so they
// stay out of the first page's JavaScript.
import * as z from 'zod/mini';

const text = z.nullable(z.string());
const num = z.nullable(z.number());

export const siteRow = z.looseObject({
	lang: z.string(),
	name: text,
	position: z.number(),
	main: z.boolean(),
	// how the language's addresses start: "/de", or "" for the main language with `languagePrefix: others`
	prefix: z.string(),
	title: text,
	description: text,
	url: text,
	links: z.optional(z.nullable(z.array(z.string()))),
	// a cms_media key (an image file), a URL, an emoji or a Lucide icon name
	favicon: text,
	logo: text,
	logo_alt: text,
	logo_name: text,
	logo_wordmark: z.nullable(z.boolean()),
	cover: text,
	cover_alt: text,
	// the language's home page, else the main language's; null when the reader may read neither
	home_path: text,
	// API 2.4 (src/cms/contract.ts)
	logo_dark: z.optional(text),
	show_titles: z.optional(z.nullable(z.boolean())),
	hide_reference: z.optional(z.nullable(z.boolean())),
});
export type SiteRow = z.infer<typeof siteRow>;

const relation = z.looseObject({ path: text, slug: z.string(), title: z.string() });

export const entryRow = z.looseObject({
	area: z.enum(['page', 'content', 'collection']),
	base: z.string(),
	lang: z.string(),
	slug: z.string(),
	path: z.string(),
	title: z.string(),
	meta_title: text,
	description: text,
	excerpt: text,
	date: text,
	// the note's first sync (API 2.1); older CMS versions do not have it
	created: z.optional(text),
	updated: text,
	published: z.boolean(),
	// what makes an entry unpublished (src/views/status.ts); not read in lists
	draft: z.optional(z.nullable(z.boolean())),
	expires: z.optional(text),
	featured: z.nullable(z.boolean()),
	noindex: z.nullable(z.boolean()),
	canonical: text,
	order: num,
	position: num,
	depth: num,
	tags: z.nullable(z.array(z.string())),
	cover: text,
	cover_alt: text,
	banner: text,
	banner_alt: text,
	og_image: text,
	icon: text,
	parent: text,
	prev: text,
	next: text,
	post: text,
	post_title: text,
	same: z.nullable(z.array(z.string())),
	relations: z.nullable(z.record(z.string(), z.array(relation))),
	translations: z.nullable(z.record(z.string(), z.string())),
	body: text,
	data: z.nullable(z.record(z.string(), z.unknown())),
	word_count: num,
	reading_time: num,
});
export type EntryRow = z.infer<typeof entryRow>;

export const linkRow = z.looseObject({
	source: z.string(),
	kind: z.enum(['link', 'embed']),
	position: z.number(),
	target: text,
	heading: text,
	label: text,
	size: text,
	path: text,
	media: text,
	url: text,
});
export type LinkRow = z.infer<typeof linkRow>;

export const mediaRow = z.looseObject({
	key: z.string(),
	name: text,
	mime: text,
	kind: z.string(),
	alt: text,
	caption: text,
	credit: text,
	width: num,
	height: num,
	download: text,
	render: text,
	// changes with the file's content (an ETag)
	version: text,
});
export type MediaRow = z.infer<typeof mediaRow>;

export const menuRow = z.looseObject({
	lang: z.string(),
	menu: z.string(),
	position: z.number(),
	depth: z.number(),
	parent: num,
	label: text,
	path: text,
	url: text,
	// the language of the page the item leads to (null for a URL)
	target_lang: text,
	// API 2.5: 'sign-in' for the Sign in item (label 'Sign in'; the app shows its own words)
	kind: z.optional(text),
});
export type MenuRow = z.infer<typeof menuRow>;

export const collectionRow = z.looseObject({
	collection: z.string(),
	lang: z.string(),
	slug: z.string(),
	title: z.string(),
	path: text,
	description: text,
	data: z.nullable(z.record(z.string(), z.unknown())),
	order: num,
	position: num,
	parent_slug: text,
	draft: z.nullable(z.boolean()),
});
export type CollectionRow = z.infer<typeof collectionRow>;

export const redirectRow = z.looseObject({
	from_path: z.string(),
	to_path: z.string(),
	status: z.number(),
	lang: text,
});
export type RedirectRow = z.infer<typeof redirectRow>;

export const resolvedEntry = z.looseObject({
	kind: z.literal('entry'),
	lang: z.string(),
	entry: entryRow,
	links: z.array(linkRow),
	// every file the entry uses: embeds, links, cover, banner, og_image, icon
	media: z.array(mediaRow),
});
export const resolvedListing = z.looseObject({
	kind: z.literal('listing'),
	lang: z.string(),
	area: z.string(),
	base: z.string(),
	title: text,
	description: text,
});
// 301: an old address or alias; 302: a language's address without its own home page
export const resolvedRedirect = z.looseObject({ kind: z.literal('redirect'), to_path: z.string(), status: z.number() });
export const resolvedLoginRequired = z.looseObject({ kind: z.literal('login-required') });
export const resolvedNotFound = z.looseObject({ kind: z.literal('not-found') });

/** cms_resolve(p_site, p_path) (API 3: p_vault_id): what is at an address, as the reader may see it. */
export const resolved = z.discriminatedUnion('kind', [resolvedEntry, resolvedListing, resolvedRedirect, resolvedLoginRequired, resolvedNotFound]);
export type Resolved = z.infer<typeof resolved>;
export type ResolvedKind = Resolved['kind'];

/** Parses rows, naming the view in the error so an API change is easy to find. */
export function parseRows<T>(view: string, schema: z.ZodMiniType<T>, rows: unknown): T[] {
	return parseAs(view, z.array(schema), rows);
}

/** Parses one answer, naming the view or function in the error. */
export function parseAs<T>(view: string, schema: z.ZodMiniType<T>, value: unknown): T {
	const result = schema.safeParse(value);
	if (!result.success) throw new ApiShapeError(view, result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; '));
	return result.data;
}

export class ApiShapeError extends Error {
	override name = 'ApiShapeError';
	constructor(
		readonly view: string,
		detail: string,
	) {
		super(`The CMS's ${view} does not match src/cms/schemas.ts: ${detail}`);
	}
}
