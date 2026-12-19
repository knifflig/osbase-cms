/**
 * Pure rules shared in meaning with supabase/cms.sql (cms.slugify, cms.default_type,
 * cms.is_conflict_copy). Change one side only together with the other; tests/schema.test.ts and
 * supabase/tests cover the same examples.
 */
import { CONTENT_TYPES, type ContentType, TYPE_FOLDERS } from './properties';

export interface Issue {
	code: 'not-in-content-root' | 'unknown-type' | 'missing-title' | 'bad-date' | 'bad-slug';
	message: string;
}

/** lower case, ä/ö/ü/ß transliterated, every other run of non [a-z0-9] becomes one hyphen. */
export function slugify(text: string): string {
	return text
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** File name without folders and without the `.md` extension. */
export function baseName(path: string): string {
	const name = path.slice(path.lastIndexOf('/') + 1);
	return name.replace(/\.md$/i, '');
}

/** SupaBase Jump names conflict copies `<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md`. */
export function isConflictCopy(path: string): boolean {
	return /\(conflict .+ \d{4}-\d{2}-\d{2} \d{4}\)\.md$/.test(path);
}

/** Path relative to the content root, or null if the note is outside of it. */
export function contentPath(path: string, contentRoot: string): string | null {
	const root = contentRoot.replace(/^\/+|\/+$/g, '');
	if (root === '') return path;
	return path.startsWith(root + '/') ? path.slice(root.length + 1) : null;
}

/** `type` property if valid, else the first folder below the content root, else `page`. */
export function resolveType(typeProperty: unknown, path: string, contentRoot: string): ContentType | null {
	if (typeof typeProperty === 'string' && typeProperty !== '') {
		const found = CONTENT_TYPES.find((t) => t === typeProperty.trim().toLowerCase());
		return found ?? null;
	}
	const rel = contentPath(path, contentRoot);
	if (rel === null) return null;
	const folder = rel.includes('/') ? rel.slice(0, rel.indexOf('/')) : '';
	return TYPE_FOLDERS[folder] ?? 'page';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/;

function isDate(value: unknown): boolean {
	return typeof value === 'string' && DATE_RE.test(value.trim()) && !Number.isNaN(Date.parse(value.trim().replace(' ', 'T')));
}

/** What the plugin reports for one note; the same codes appear in `cms.issues`. */
export function validateNote(frontmatter: Record<string, unknown>, path: string, contentRoot: string): Issue[] {
	if (contentPath(path, contentRoot) === null) {
		return [{ code: 'not-in-content-root', message: `The note is outside the content folder "${contentRoot}".` }];
	}
	const issues: Issue[] = [];
	if (resolveType(frontmatter['type'], path, contentRoot) === null) {
		issues.push({ code: 'unknown-type', message: `type must be one of: ${CONTENT_TYPES.join(', ')}.` });
	}
	const title = frontmatter['title'];
	if (typeof title !== 'string' || title.trim() === '') {
		issues.push({ code: 'missing-title', message: 'title is missing; the file name is used.' });
	}
	for (const name of ['date', 'updated']) {
		const value = frontmatter[name];
		if (value !== undefined && value !== null && value !== '' && !isDate(value)) {
			issues.push({ code: 'bad-date', message: `${name} is not a date (YYYY-MM-DD).` });
		}
	}
	const slug = frontmatter['slug'];
	if (slug !== undefined && slug !== null && slug !== '' && (typeof slug !== 'string' || slugify(slug) !== slug)) {
		issues.push({ code: 'bad-slug', message: 'slug may only contain a-z, 0-9 and single hyphens.' });
	}
	return issues;
}
