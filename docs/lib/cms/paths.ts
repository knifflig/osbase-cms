// CMS addresses and this site's URLs. Every CMS address starts with its language (`languagePrefix: all`):
// /en, /en/guide/install. The site serves them with a trailing slash: /en/, /en/guide/install/.

/** `[locale]/[[...slug]]` params for a CMS address, or null when it has no known language prefix. */
export function toParams(
  path: string,
  locales: readonly string[],
): { locale: string; slug: string[] } | null {
  const [locale, ...slug] = path.split("/").filter(Boolean);
  return locale && locales.includes(locale) ? { locale, slug } : null;
}

/** The CMS address for `[locale]/[[...slug]]` params. */
export function fromParams(locale: string, slug: string[] = []): string {
  return `/${[locale, ...slug].join("/")}`;
}

/** The site's URL for a CMS address (trailing slash, as next.config.ts's trailingSlash). */
export function toUrl(path: string): string {
  const [base, hash] = path.split("#");
  const withSlash = base.endsWith("/") ? base : `${base}/`;
  return hash ? `${withSlash}#${hash}` : withSlash;
}

/** A listing's title from the CMS settings; the CMS's fallback, the bare base name, capitalised. */
export function listingTitle({ title, base }: { title: string | null; base: string }): string {
  return !title || title === base ? base.charAt(0).toUpperCase() + base.slice(1) : title;
}
