// A date in the page's language, in the site's fixed time zone (SITE_TIME_ZONE, default UTC). Plain Intl:
// no clock is read, so pages prerender under Cache Components.
export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: process.env.SITE_TIME_ZONE || "UTC",
  }).format(new Date(iso));
}

// The day of an instant in the site's time zone, as YYYY-MM-DD (sortable).
function dayOf(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.SITE_TIME_ZONE || "UTC" }).format(new Date(iso));
}

// The update worth showing: the CMS sets `updated` on every note (its last change, since API 2.1), so
// it is shown only when it falls on a later day than the publish date (or the note has none).
export function shownUpdate(entry: { date: string | null; updated: string | null }): string | null {
  if (!entry.updated) return null;
  if (!entry.date) return entry.updated;
  return dayOf(entry.updated) > dayOf(entry.date) ? entry.updated : null;
}
