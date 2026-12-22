/**
 * Why a note has no page on the website, for the preview's "Not on the website" page. Pure: the caller
 * gives the note's place (`locate`, ../location/locate.ts), its frontmatter (Obsidian's metadataCache)
 * and the codes of the plugin's own check (src/features/check/check.ts).
 *
 * The draft rule is cms.process_file's (supabase/versions/cms.vN.sql): `draft` is true or yes, and a
 * page or content note without it is a draft, a collection entry is not.
 */
import type { Location } from '../location/locate';
import { below, join } from '../location/paths';
import type { CmsSettings } from '../settings/types';

export type AbsentReason =
	/** outside the pages, content and collections folders (or in an attachments folder) */
	| 'outside'
	/** in the content or collections folder, but in a folder that is no registered base or collection */
	| 'unregistered'
	/** an entry of a collection without pages (not public, or the media collection) */
	| 'no-page'
	| 'draft'
	/** its date is in the future */
	| 'scheduled'
	/** its expiry date has passed */
	| 'expired'
	/** the plugin's check finds a problem that keeps it off the website */
	| 'issues'
	/** none of the above: the database has not got it yet */
	| 'not-synced';

export interface Absence {
	reason: AbsentReason;
	/** The date of `scheduled` and `expired`, as the note has it. */
	date: string | null;
}

/** The check's codes that keep a note off the website (cms.process_file leaves it out). */
export const BLOCKING_ISSUES: readonly string[] = ['missing-date', 'missing-start-page'];

function dateOf(value: unknown): { text: string; ms: number } | null {
	if (typeof value !== 'string' && !(value instanceof Date)) return null;
	const text = value instanceof Date ? value.toISOString() : value.trim();
	const ms = Date.parse(text.replace(' ', 'T'));
	return Number.isNaN(ms) ? null : { text, ms };
}

function isDraft(value: unknown, area: Location['area']): boolean {
	if (value === undefined || value === null) return area !== 'collection';
	if (typeof value === 'boolean') return value;
	return typeof value === 'string' && ['true', 'yes'].includes(value.trim().toLowerCase());
}

/**
 * The reason a note at `path` has no address: the first that applies, in the order the list of
 * AbsentReason gives. `now` in ms since 1970.
 */
export function absentReason(
	path: string,
	loc: Location | null,
	frontmatter: Readonly<Record<string, unknown>>,
	settings: CmsSettings,
	/** The codes of the plugin's check, asked for only when nothing before explains it. */
	issueCodes: () => readonly string[],
	now: number,
): Absence {
	const none = (reason: AbsentReason): Absence => ({ reason, date: null });
	if (loc === null) {
		const inArea = [settings.content.folder, settings.collections.folder].some((f) => f !== '' && below(path, f) !== null);
		const inRegistered = [...settings.content.bases.map((b) => join(settings.content.folder, b.folder)), ...settings.collections.items.map((c) => join(settings.collections.folder, c.folder))].some((f) => below(path, f) !== null);
		return none(inArea && !inRegistered ? 'unregistered' : 'outside');
	}
	if (loc.area === 'collection') {
		const collection = settings.collections.items.find((c) => c.name === loc.name);
		if (collection !== undefined && (!collection.public || collection.kind === 'media')) return none('no-page');
	}
	if (isDraft(frontmatter['draft'], loc.area)) return none('draft');
	const date = dateOf(frontmatter['date']);
	if (date !== null && date.ms > now) return { reason: 'scheduled', date: date.text };
	const expires = dateOf(frontmatter['expires']);
	if (expires !== null && expires.ms <= now) return { reason: 'expired', date: expires.text };
	if (issueCodes().some((c) => BLOCKING_ISSUES.includes(c))) return none('issues');
	return none('not-synced');
}
