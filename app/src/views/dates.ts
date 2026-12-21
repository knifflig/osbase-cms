// Dates on the website, ported from docs/lib/i18n/dates.ts. The starter formats in the site's fixed time
// zone (SITE_TIME_ZONE, default UTC); the app has no such setting yet, so it keeps the default, UTC:
// the same day on every reader's screen and in every test.
export const SITE_TIME_ZONE = 'UTC';

/** A date in the page's language ("14 November 2026"). */
export function formatDate(iso: string, locale: string, timeZone = SITE_TIME_ZONE): string {
	return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone }).format(new Date(iso));
}

/** The day of an instant in the site's time zone, as YYYY-MM-DD (sortable). */
function dayOf(iso: string, timeZone: string): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(iso));
}

/**
 * The update worth showing: the CMS sets `updated` on every note (its last change, since API 2.1), so it
 * is shown only when it falls on a later day than the publish date (or the note has none).
 */
export function shownUpdate(entry: { date: string | null; updated: string | null }, timeZone = SITE_TIME_ZONE): string | null {
	if (!entry.updated) return null;
	if (!entry.date) return entry.updated;
	return dayOf(entry.updated, timeZone) > dayOf(entry.date, timeZone) ? entry.updated : null;
}
