// A date in the page's language, in the site's fixed time zone (SITE_TIME_ZONE, default UTC). Plain Intl:
// no clock is read, so pages prerender under Cache Components.
export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: process.env.SITE_TIME_ZONE || "UTC",
  }).format(new Date(iso));
}
