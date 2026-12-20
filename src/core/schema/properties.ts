/**
 * The built-in CMS properties. Single source for the plugin (templates, validation, property types)
 * and the reference for what supabase/cms.sql reads from Jump's `frontmatter` column.
 *
 * Every property is a flat scalar or a simple list: SupaBase Jump's frontmatter parser keeps
 * nothing else intact (no nested maps, no multi-line scalars). Link values are wikilinks written
 * as Obsidian writes them (`"[[Note]]"`), markdown links, vault paths or URLs.
 *
 * Names follow two complementary plugins so that their features work on the same properties:
 * Pretty Properties 2.3.8 (`cover`, `banner`, `icon`, `cover_shape`, `cover_position`,
 * `banner_position`) and Front Matter Title 4.5.0 (`title`). `up`, `next`, `prev` and `same` are the
 * CMS's own; `next`, `prev` and `same` belong to the feature Multipage content.
 */

/** Obsidian property widget types, as stored in `.obsidian/types.json`. */
export type PropertyType = 'text' | 'multitext' | 'number' | 'checkbox' | 'date' | 'datetime' | 'tags' | 'aliases';

/**
 * What kind of note a property is for: pages, notes of a content base, entries of a collection, or
 * media notes (entries of the built-in media collection). Which folder makes a note which kind is in
 * the settings (src/core/location/locate.ts).
 */
export type NoteKind = 'page' | 'content' | 'entry' | 'media';

/** The values of `access` (same list in cms.process_file); empty means public. */
export const ACCESS_VALUES = ['public', 'members'] as const;

/** Recommended limits, as in common SEO checks. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MIN = 50;
export const DESCRIPTION_MAX = 160;

export interface PropertyDef {
	name: string;
	type: PropertyType;
	/** Holds links (wikilinks, markdown links, paths) that the database resolves. */
	link?: 'note' | 'media';
	/** Kinds of notes that use it; absent = every kind. */
	for?: readonly NoteKind[];
	/** Value in a new note; absent = left empty. */
	initial?: string | boolean | number | string[];
	description: string;
}

const PUBLISHED: readonly NoteKind[] = ['page', 'content', 'entry'];
const ARTICLES: readonly NoteKind[] = ['page', 'content'];

/**
 * The built-in properties. Settings add more: link properties of pages and content bases (to the
 * entries of a collection) and typed properties of collections. Anything else is not processed.
 */
export const PROPERTIES: readonly PropertyDef[] = [
	// identity and text
	{ name: 'title', type: 'text', description: 'Title (Front Matter Title reads it too). Defaults to the file name.' },
	{ name: 'slug', type: 'text', for: PUBLISHED, description: 'Last URL segment. Defaults to the slugified file name. (The home page is set in the settings: Website → Home page.)' },
	{ name: 'description', type: 'text', for: PUBLISHED, description: 'Summary for lists, search results and social cards (50–160 characters).' },
	{ name: 'excerpt', type: 'text', for: ARTICLES, description: 'Teaser for lists. Defaults to the first paragraph.' },
	{ name: 'lang', type: 'text', for: PUBLISHED, description: 'Language (e.g. en, de). Defaults to the main language in the settings.' },
	{ name: 'translationOf', type: 'text', link: 'note', for: PUBLISHED, description: 'The note this one translates.' },
	{ name: 'aliases', type: 'aliases', for: PUBLISHED, description: 'Former names or paths (Obsidian aliases); each becomes a redirect.' },
	// publishing
	{ name: 'draft', type: 'checkbox', initial: true, for: PUBLISHED, description: 'Drafts are never public. A page or content note without this property is a draft; a collection entry is live.' },
	{ name: 'date', type: 'datetime', for: PUBLISHED, description: 'Publish date. In the future, the note is scheduled; content notes need it.' },
	{ name: 'updated', type: 'datetime', for: ARTICLES, description: 'Date of the last substantial change.' },
	{ name: 'expires', type: 'datetime', for: PUBLISHED, description: 'The note is hidden again after this date.' },
	{ name: 'access', type: 'text', for: PUBLISHED, description: 'Who reads the published note: public (default) or members (signed-in readers only).' },
	{ name: 'featured', type: 'checkbox', for: ARTICLES, description: 'Highlight in lists.' },
	// images
	{ name: 'cover', type: 'text', link: 'media', for: PUBLISHED, description: 'Card and social image (Pretty Properties cover).' },
	{ name: 'coverAlt', type: 'text', for: PUBLISHED, description: 'Alternative text of the cover.' },
	{ name: 'banner', type: 'text', link: 'media', for: PUBLISHED, description: 'Hero image at the top of the page (Pretty Properties banner).' },
	{ name: 'bannerAlt', type: 'text', for: PUBLISHED, description: 'Alternative text of the banner.' },
	{ name: 'icon', type: 'text', for: PUBLISHED, description: 'Icon: an emoji, a Lucide icon name or an image (Pretty Properties icon).' },
	// SEO
	{ name: 'metaTitle', type: 'text', for: PUBLISHED, description: 'Title for search engines if it should differ from title (at most 60 characters).' },
	{ name: 'canonical', type: 'text', for: PUBLISHED, description: 'Canonical URL if the content first appeared elsewhere.' },
	{ name: 'noindex', type: 'checkbox', for: PUBLISHED, description: 'Ask search engines not to index the page.' },
	{ name: 'ogImage', type: 'text', link: 'media', for: PUBLISHED, description: 'Social image if it should differ from cover.' },
	// order and navigation
	{ name: 'tags', type: 'tags', for: PUBLISHED, description: 'Tags. The tag lists (cms_tags) count pages and content notes.' },
	{ name: 'order', type: 'number', for: PUBLISHED, description: 'Position among siblings (lowest first).' },
	{ name: 'up', type: 'text', link: 'note', for: ['page', 'entry'], description: 'Parent note: nests pages and entries of nested collections Content notes nest by folder instead.' },
	{ name: 'menu', type: 'checkbox', for: ['page'], description: 'false keeps the page and its sub-pages out of the generated menus. Default: true.' },
	{ name: 'next', type: 'text', link: 'note', for: PUBLISHED, description: 'Next note, e.g. the next chapter (Multipage content).' },
	{ name: 'prev', type: 'text', link: 'note', for: PUBLISHED, description: 'Previous note (Multipage content).' },
	{ name: 'same', type: 'multitext', link: 'note', for: PUBLISHED, description: 'Related notes (Multipage content).' },
	// media note
	{ name: 'file', type: 'text', link: 'media', for: ['media'], description: 'The attachment this note describes.' },
	{ name: 'alt', type: 'text', for: ['media'], description: 'Alternative text, used wherever the file appears without its own.' },
	{ name: 'caption', type: 'text', for: ['media'], description: 'Caption.' },
	{ name: 'credit', type: 'text', for: ['media'], description: 'Author or source of the file.' },
	{ name: 'width', type: 'number', for: ['media'], description: 'Width in pixels (filled by the plugin).' },
	{ name: 'height', type: 'number', for: ['media'], description: 'Height in pixels (filled by the plugin).' },
];

export function propertiesFor(kind: NoteKind): PropertyDef[] {
	return PROPERTIES.filter((p) => !p.for || p.for.includes(kind));
}

/** Properties written by Obsidian or the optional plugins; never reported as unregistered. */
export const FOREIGN_PROPERTIES: readonly string[] = ['cssclasses', 'cover_shape', 'cover_position', 'banner_position', 'publish', 'permalink'];

/** Attachments by extension: MIME type and kind. The same table is in cms.media_type (cms.sql). */
export const MEDIA_TYPES: Readonly<Record<string, readonly [string, 'image' | 'video' | 'audio' | 'document' | 'other']>> = {
	png: ['image/png', 'image'],
	jpg: ['image/jpeg', 'image'],
	jpeg: ['image/jpeg', 'image'],
	gif: ['image/gif', 'image'],
	webp: ['image/webp', 'image'],
	avif: ['image/avif', 'image'],
	svg: ['image/svg+xml', 'image'],
	bmp: ['image/bmp', 'image'],
	ico: ['image/x-icon', 'image'],
	tif: ['image/tiff', 'image'],
	tiff: ['image/tiff', 'image'],
	heic: ['image/heic', 'image'],
	heif: ['image/heif', 'image'],
	mp4: ['video/mp4', 'video'],
	webm: ['video/webm', 'video'],
	mov: ['video/quicktime', 'video'],
	mkv: ['video/x-matroska', 'video'],
	ogv: ['video/ogg', 'video'],
	mp3: ['audio/mpeg', 'audio'],
	wav: ['audio/wav', 'audio'],
	m4a: ['audio/mp4', 'audio'],
	ogg: ['audio/ogg', 'audio'],
	opus: ['audio/opus', 'audio'],
	flac: ['audio/flac', 'audio'],
	aac: ['audio/aac', 'audio'],
	pdf: ['application/pdf', 'document'],
	epub: ['application/epub+zip', 'document'],
	zip: ['application/zip', 'other'],
};
