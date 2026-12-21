import { toUrl } from "@/lib/cms/paths";
import type { EntryRow, PathRow } from "@/lib/cms/types";
import { absoluteUrl } from "@/lib/site/base-path";

type Item = { url: string; alternates: Record<string, string> };

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Every public address of the CMS (cms_paths: entries and listings), with hreflang alternates for the
 * entries the CMS knows translations of, x-default on the default language's version.
 */
export function sitemapItems(
  siteUrl: string,
  paths: PathRow[],
  entries: Pick<EntryRow, "path" | "lang" | "translations" | "noindex">[],
  defaultLocale: string,
): Item[] {
  const abs = (path: string) => absoluteUrl(toUrl(path), siteUrl);
  const byPath = new Map(entries.map((e) => [e.path, e]));
  return paths
    .filter((p) => p.access === "public" && !byPath.get(p.path)?.noindex)
    .map((p) => {
      const e = byPath.get(p.path);
      const versions: Record<string, string> = { ...(e?.translations ?? {}), [p.lang]: p.path };
      const alternates =
        Object.keys(versions).length > 1
          ? Object.fromEntries(Object.entries(versions).map(([l, path]) => [l, abs(path)]))
          : {};
      if (alternates[defaultLocale]) alternates["x-default"] = alternates[defaultLocale];
      return { url: abs(p.path), alternates };
    });
}

// sitemap.xml with xhtml:link alternates (Google's format for localized pages). A sitemap needs
// absolute URLs: without the site's URL in the CMS it lists nothing.
export function sitemapXml(items: Item[]): string {
  const body = items
    .map((i) => {
      const links = Object.entries(i.alternates)
        .map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${escape(href)}"/>`)
        .join("\n");
      return `  <url>\n    <loc>${escape(i.url)}</loc>\n${links ? links + "\n" : ""}  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${body}
</urlset>
`;
}
