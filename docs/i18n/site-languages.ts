// The site's languages: the default one and every other one, as language tags (en, de, pt-BR).
// Every language has a URL prefix (/en/…, /de/…); `/` redirects to the default one, so changing the
// default later moves no URLs. They come from the CMS (cms_site): next.config.ts reads them at build time
// and inlines them as CMS_LOCALES and CMS_DEFAULT_LOCALE.

export type SiteLanguages = { defaultLocale: string; locales: string[] };

/** Parses and checks the two values; throws with a readable message on a bad tag. */
export function parseSiteLanguages(localesVar?: string, defaultVar?: string): SiteLanguages {
  // kept as the CMS writes them (they are the address prefixes), only checked to be language tags
  const canonical = (tag: string) => {
    try {
      Intl.getCanonicalLocales(tag);
      return tag;
    } catch {
      throw new Error(`"${tag}" is not a language tag (from the CMS's site languages)`);
    }
  };
  const listed = (localesVar ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(canonical);
  const defaultLocale = canonical(defaultVar?.trim() || listed[0] || "en");
  const locales = [defaultLocale, ...listed.filter((l) => l !== defaultLocale)];
  return { defaultLocale, locales: [...new Set(locales)] };
}

export const { defaultLocale, locales } = parseSiteLanguages(
  process.env.CMS_LOCALES,
  process.env.CMS_DEFAULT_LOCALE,
);
