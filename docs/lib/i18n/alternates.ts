import type { Metadata } from "next";
import { toUrl } from "@/lib/cms/paths";
import { routing } from "@/i18n/routing";
import { siteRoot } from "@/lib/site/base-path";

// canonical + hreflang for a CMS page: itself and every translation the CMS knows (cms_entries
// .translations), x-default on the default language's version when there is one. Relative URLs are
// resolved against metadataBase (the site's URL from the CMS).
export function alternates(
  path: string,
  lang: string,
  translations: Record<string, string> | null = null,
  canonical?: string | null,
): Metadata["alternates"] {
  const versions: Record<string, string> = { ...(translations ?? {}), [lang]: path };
  const languages = Object.fromEntries(Object.entries(versions).map(([l, p]) => [l, toUrl(p)]));
  const fallback = versions[routing.defaultLocale];
  if (fallback) languages["x-default"] = toUrl(fallback);
  return { canonical: canonical || toUrl(path), languages };
}

/** The site's public URL from the CMS (cms_site.url, inlined at build), with a trailing slash so a path in
 * it is kept (lib/site/base-path.ts); without it URLs stay relative. */
export function siteUrl(): URL | undefined {
  return process.env.CMS_SITE_URL ? siteRoot(process.env.CMS_SITE_URL) : undefined;
}
