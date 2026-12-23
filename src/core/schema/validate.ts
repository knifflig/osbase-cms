/**
 * Pure rules shared in meaning with the setup SQL (supabase/versions) (cms.slugify, cms.is_conflict_copy,
 * cms.parse_link, the note issues in cms.process_file; the shared rules are in ../rules and `locate` in
 * ../location/locate.ts). Change one side only together with the other; the unit tests and
 * supabase/tests cover the same examples.
 *
 * Only the rules about one note live here. Rules across notes (broken links, taken paths, cycles,
 * entries of collections) need the whole site and run in the database; the plugin checks links with
 * Obsidian's own resolver instead (see src/features/check/check.ts).
 */
import { collectionOf, type Location, linkPropertiesOf } from '../location/locate';
import { isImage, parseLink } from '../rules/links';
import { slugify } from '../rules/slug';
import { valueFits } from '../rules/values';
import type { CmsSettings, TypedProperty } from '../settings/types';
import { ACCESS_VALUES, DESCRIPTION_MAX, DESCRIPTION_MIN, FOREIGN_PROPERTIES, type NoteKind, propertiesFor, TITLE_MAX } from './properties';

/** The navigation properties of multipage content: ignored while the feature is off. */
export const MULTIPAGE_PROPERTIES = ['next', 'prev', 'same'] as const;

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
	| 'missing-start-page'
	| 'multipage-off';

export interface Issue {
	code: IssueCode;
	message: string;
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
	for (const name of ['date', 'expires']) {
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
	// as in cms.process_file: chapter navigation needs the feature Multipage content
	if (!settings.features.multipage) {
		for (const name of MULTIPAGE_PROPERTIES) {
			if (known.has(name) && text(Array.isArray(frontmatter[name]) ? (frontmatter[name] as unknown[]).join(' ') : frontmatter[name]) !== null) {
				issues.push({ code: 'multipage-off', message: `${name} needs the feature Multipage content (Settings → Other features); it is ignored.` });
			}
		}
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
