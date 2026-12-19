/**
 * Pure rules shared in meaning with supabase/cms.sql (cms.slugify, cms.is_conflict_copy,
 * cms.parse_link, the note issues in cms.process_file; `locate` is in src/config.ts). Change one side
 * only together with the other; tests/schema.test.ts and supabase/tests cover the same examples.
 *
 * Only the rules about one note live here. Rules across notes (broken links, taken paths, cycles,
 * entries of collections) need the whole site and run in the database; the plugin checks links with
 * Obsidian's own resolver instead (see src/check.ts).
 */
import { type CmsSettings, collectionOf, type Location, linkPropertiesOf, type TypedProperty, valueFits } from '../config';
import { ACCESS_VALUES, DESCRIPTION_MAX, DESCRIPTION_MIN, FOREIGN_PROPERTIES, MEDIA_TYPES, type NoteKind, propertiesFor, TITLE_MAX } from './properties';

export type IssueCode =
	| 'not-processed'
	| 'not-registered'
	| 'missing-title'
	| 'bad-date'
	| 'bad-slug'
	| 'bad-value'
	| 'missing-date'
	| 'title-length'
	| 'missing-description'
	| 'description-length'
	| 'missing-alt'
	| 'missing-start-page';

export interface Issue {
	code: IssueCode;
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

/** The kind of a located note: media notes are the entries of the media collection. */
export function kindOf(loc: Location, settings: CmsSettings): NoteKind {
	if (loc.area === 'page') return 'page';
	if (loc.area === 'content') return 'content';
	return collectionOf(settings, loc)?.kind === 'media' ? 'media' : 'entry';
}

/** Every property the CMS processes for a note: built-in ones of its kind plus those its settings register. */
export function knownProperties(loc: Location, settings: CmsSettings): Set<string> {
	const kind = kindOf(loc, settings);
	const names = new Set(propertiesFor(kind).map((p) => p.name));
	for (const p of linkPropertiesOf(settings, loc)) names.add(p.name);
	for (const p of collectionOf(settings, loc)?.properties ?? []) names.add(p.name);
	return names;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/;

function isDate(value: unknown): boolean {
	return typeof value === 'string' && DATE_RE.test(value.trim()) && !Number.isNaN(Date.parse(value.trim().replace(' ', 'T')));
}

function text(value: unknown): string | null {
	if (typeof value === 'number') return String(value);
	if (typeof value !== 'string') return null;
	const t = value.trim();
	return t === '' ? null : t;
}

/** A link written in a property or a note: a note or file, with an optional heading and label. */
export interface ParsedLink {
	target: string;
	heading: string | null;
	label: string | null;
	/** `|300` or `|300x200` on an embed. */
	size: string | null;
	embed: boolean;
}

/**
 * One property value or link as the database reads it: `[[x#h|label]]`, `![[x]]`, `[label](x)`,
 * `![alt](x)`, a vault path, or a URL (`{ url }`). Quotes that SupaBase Jump keeps are removed,
 * and `[x]` (what Jump makes of an unquoted `[[x]]`) counts as a link.
 */
export function parseLink(value: string): ParsedLink | { url: string } | null {
	let v = value.trim();
	if (/^".*"$|^'.*'$/.test(v)) v = v.slice(1, -1).trim();
	if (v === '') return null;
	let m = /^(!?)\[\[([^[\]|#^]*)(?:[#^]([^[\]|]*))?(?:\|([^[\]]*))?\]\]$/.exec(v);
	if (m) return withLabel(m[2] ?? '', m[3] ?? null, m[4] ?? null, m[1] === '!');
	m = /^(!?)\[([^[\]]*)\]\((?:<([^<>]+)>|([^()<>\s]+))(?:\s+"[^"]*")?\)$/.exec(v);
	if (m) {
		const target = m[3] ?? m[4] ?? '';
		if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return { url: target };
		const hash = target.indexOf('#');
		const path = decode(hash < 0 ? target : target.slice(0, hash));
		return withLabel(path, hash < 0 ? null : decode(target.slice(hash + 1)), m[2] ?? null, m[1] === '!');
	}
	m = /^\[([^[\]]+)\]$/.exec(v);
	if (m) return withLabel(m[1] ?? '', null, null, false);
	if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return { url: v };
	return withLabel(v, null, null, false);
}

function decode(s: string): string {
	try {
		return decodeURIComponent(s);
	} catch {
		return s;
	}
}

function withLabel(target: string, heading: string | null, label: string | null, embed: boolean): ParsedLink | null {
	const t = target.trim();
	if (t === '') return null;
	let size: string | null = null;
	let rest: string | null = null;
	for (const part of (label ?? '').split('|')) {
		if (size === null && /^\d+(x\d+)?$/.test(part.trim())) size = part.trim();
		else if (part.trim() !== '') rest = rest === null ? part.trim() : `${rest}|${part.trim()}`;
	}
	return { target: t, heading: heading?.trim() || null, label: rest, size, embed };
}

/** File extension (lower case) of a link target, or '' for a note. */
export function extension(target: string): string {
	const name = target.slice(target.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** An `icon` written as a bare file name counts as an image only with these extensions (same list in `cms.add_refs`). */
export const ICON_IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i;

/** The code for a link that resolves to nothing: an embedded file with an extension is missing media (as in `cms.rebuild`). */
export function unresolvedCode(target: string, embedded: boolean): 'missing-media' | 'broken-link' {
	const ext = extension(target);
	return embedded && ext !== '' && ext !== 'md' ? 'missing-media' : 'broken-link';
}

export function isImage(target: string): boolean {
	return MEDIA_TYPES[extension(target)]?.[1] === 'image';
}

/**
 * What the plugin reports for one note; the same codes appear in `cms.issues` (except the hints
 * `not-processed` and `not-registered`, which only the plugin gives).
 * `embeds`: the note's embedded files (target and label), for the alt text check.
 * `hasAlt`: whether a media note gives a link target its alternative text.
 */
export function validateNote(
	frontmatter: Record<string, unknown>,
	loc: Location | null,
	settings: CmsSettings,
	embeds: readonly { target: string; label: string | null }[] = [],
	hasAlt: (target: string) => boolean = () => false,
): Issue[] {
	if (loc === null) {
		return [{ code: 'not-processed', message: 'The note is not in the pages folder, a content base or a collection, so it is not published.' }];
	}
	const issues: Issue[] = [];
	const type = kindOf(loc, settings);
	const known = knownProperties(loc, settings);
	for (const key of Object.keys(frontmatter)) {
		if (!known.has(key) && !FOREIGN_PROPERTIES.includes(key)) {
			issues.push({ code: 'not-registered', message: `${key} is not a CMS property here; register it in the settings to publish it.` });
		}
	}
	for (const p of collectionOf(settings, loc)?.properties ?? ([] as TypedProperty[])) {
		if (!valueFits(p.type, frontmatter[p.name])) {
			issues.push({ code: 'bad-value', message: `${p.name} is not a valid ${p.type} value; it is left out.` });
		}
	}
	const title = text(frontmatter['title']);
	if (title === null && type !== 'media') {
		issues.push({ code: 'missing-title', message: 'title is missing; the file name is used.' });
	}
	for (const name of ['date', 'updated', 'expires']) {
		const value = frontmatter[name];
		if (value !== undefined && value !== null && value !== '' && !isDate(value)) {
			issues.push({ code: 'bad-date', message: `${name} is not a date (YYYY-MM-DD, optionally with a time).` });
		}
	}
	// as in cms.process_file: a value other than public or members is read as members
	const access = frontmatter['access'];
	if (known.has('access') && access !== undefined && access !== null && access !== '' && !(typeof access === 'string' && (ACCESS_VALUES as readonly string[]).includes(access.trim() || 'public'))) {
		issues.push({ code: 'bad-value', message: `access must be ${ACCESS_VALUES.join(' or ')}; the note is treated as members only.` });
	}
	const slug = frontmatter['slug'];
	if (slug !== undefined && slug !== null && slug !== '' && (typeof slug !== 'string' || slugify(slug) !== slug)) {
		issues.push({ code: 'bad-slug', message: 'slug may only contain a-z, 0-9 and single hyphens.' });
	}
	if (type === 'content' && text(frontmatter['date']) === null) {
		issues.push({ code: 'missing-date', message: 'A content note needs a date to be published.' });
	}
	if (type === 'content' || type === 'page') {
		// as in cms.process_file: without a title, the file name is the title
		const seoTitle = text(frontmatter['metaTitle']) ?? title ?? (loc.rel.split('/').pop() ?? '').replace(/\.md$/i, '');
		if (seoTitle !== null && seoTitle.length > TITLE_MAX) {
			issues.push({ code: 'title-length', message: `The title is longer than ${TITLE_MAX} characters; set a shorter metaTitle.` });
		}
		const description = text(frontmatter['description']);
		if (description === null) {
			issues.push({ code: 'missing-description', message: 'description is missing.' });
		} else if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
			issues.push({ code: 'description-length', message: `description should have ${DESCRIPTION_MIN}–${DESCRIPTION_MAX} characters.` });
		}
	}
	for (const [image, alt] of [['cover', 'coverAlt'], ['banner', 'bannerAlt']] as const) {
		const value = text(frontmatter[image]);
		const link = value === null ? null : parseLink(value);
		const label = link !== null && 'target' in link ? (link.label ?? '').trim() : '';
		if (link !== null && text(frontmatter[alt]) === null && label === '' && !('target' in link && hasAlt(link.target))) {
			issues.push({ code: 'missing-alt', message: `${image} has no ${alt}.` });
		}
	}
	for (const embed of embeds) {
		if (isImage(embed.target) && (embed.label === null || embed.label.trim() === '') && !hasAlt(embed.target)) {
			issues.push({ code: 'missing-alt', message: `The image ${embed.target} has no alternative text (![[file|text]]).` });
		}
	}
	return issues;
}

/**
 * The strings of a property value. An unquoted [[x]] in YAML is a nested list, which Obsidian gives
 * as [["x"]] and Jump stores as "[x]"; both mean the link x (cms.parse_link accepts "[x]" too).
 */
export function propertyValues(value: unknown): string[] {
	const one = (v: unknown): string | null => {
		if (typeof v === 'string') return v;
		if (Array.isArray(v) && v.length === 1 && typeof v[0] === 'string') return `[[${v[0]}]]`;
		return null;
	};
	if (Array.isArray(value)) {
		const single = one(value);
		if (single !== null && Array.isArray(value[0])) return [single];
		return value.map(one).filter((v): v is string => v !== null);
	}
	const v = one(value);
	return v === null ? [] : [v];
}
