// The rows the views read besides cms_resolve's answer: entries in lists (cards, trees, related posts)
// are cms_entries rows read without their body, which only the page's own entry needs. They are parsed
// with entryRow itself (body set to null), so no second schema joins the first page's JavaScript.
import * as z from 'zod/mini';
import type { EntryRow, MediaRow } from '@/cms/schemas';

export type ListEntry = EntryRow;

/** The columns of a list entry: every column the app reads but body (PostgREST's select). */
export const LIST_COLUMNS = [
	'area', 'base', 'lang', 'slug', 'path', 'title', 'meta_title', 'description', 'excerpt', 'date', 'created', 'updated', 'published', 'featured', 'noindex', 'canonical', 'order', 'position', 'depth', 'tags', 'cover', 'cover_alt', 'banner', 'banner_alt', 'og_image', 'icon', 'parent', 'prev', 'next', 'post', 'post_title', 'same', 'relations', 'translations', 'data', 'word_count', 'reading_time',
].join(',');

/** A list row as entryRow parses it: without its body. */
export const withoutBody = (rows: unknown): unknown => (Array.isArray(rows) ? rows.map((r: object) => ({ ...r, body: null })) : rows);

export type { MediaRow };

const text = z.nullable(z.string());

// cms_paths and cms_relations (ported from docs/lib/cms/types.ts, as src/cms/schemas.ts)
export const pathRow = z.looseObject({
	lang: z.string(),
	path: z.string(),
	kind: z.enum(['entry', 'listing']),
	area: z.string(),
	base: z.string(),
	access: z.string(),
	title: text,
	description: text,
});
export type PathRow = z.infer<typeof pathRow>;

export const relationRow = z.looseObject({
	lang: z.string(),
	source: z.string(),
	property: z.string(),
	position: z.number(),
	target: z.string(),
});
export type RelationRow = z.infer<typeof relationRow>;
