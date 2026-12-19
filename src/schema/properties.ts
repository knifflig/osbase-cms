/**
 * The fixed CMS property schema. Single source for the plugin (templates, validation, property
 * types) and the reference for what supabase/cms.sql reads from Jump's `frontmatter` column.
 *
 * Every property is a flat scalar or a simple list: SupaBase Jump's frontmatter parser keeps
 * nothing else intact (no nested maps, no multi-line scalars).
 */

/** Obsidian property widget types, as stored in `.obsidian/types.json`. */
export type PropertyType = 'text' | 'date' | 'tags' | 'checkbox';

export interface PropertyDef {
	name: string;
	type: PropertyType;
	/** A note without it is reported; the SQL model still falls back to a default. */
	required: boolean;
	description: string;
}

export const CONTENT_TYPES = ['post', 'page'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

/** First folder below the content root → default content type when `type` is not set. */
export const TYPE_FOLDERS: Readonly<Record<string, ContentType>> = {
	posts: 'post',
	pages: 'page',
};

export const DEFAULT_CONTENT_ROOT = 'content';

export const PROPERTIES: readonly PropertyDef[] = [
	{ name: 'type', type: 'text', required: false, description: 'Content type: post or page. Defaults from the folder.' },
	{ name: 'title', type: 'text', required: true, description: 'Title. Defaults to the file name.' },
	{ name: 'slug', type: 'text', required: false, description: 'URL segment and identity. Defaults to the slugified file name.' },
	{ name: 'description', type: 'text', required: false, description: 'Summary for lists and meta tags.' },
	{ name: 'date', type: 'date', required: false, description: 'Publish date. An entry is public once it is not a draft and this date has passed.' },
	{ name: 'updated', type: 'date', required: false, description: 'Date of the last substantial change.' },
	{ name: 'tags', type: 'tags', required: false, description: 'Tags.' },
	{ name: 'draft', type: 'checkbox', required: false, description: 'Drafts are never public. A note without this property is a draft.' },
	{ name: 'image', type: 'text', required: false, description: 'Cover image: a wikilink to an attachment or a URL.' },
	{ name: 'imageAlt', type: 'text', required: false, description: 'Alternative text for the cover image.' },
];
