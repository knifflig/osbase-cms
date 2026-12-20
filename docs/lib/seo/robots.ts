import { absoluteUrl, basePathOf, withBase } from "@/lib/site/base-path";

// robots.txt: everything but the developer page; the sitemap when the site's origin is known. Under a
// base path (lib/site/base-path.ts) the rules name the site's own paths.
export function robotsTxt(siteUrl?: string): string {
  const base = basePathOf(siteUrl);
  const lines = ["User-agent: *", `Allow: ${withBase("/", base)}`, `Disallow: ${withBase("/status/", base)}`];
  if (siteUrl) lines.push("", `Sitemap: ${absoluteUrl("/sitemap.xml", siteUrl)}`);
  return lines.join("\n") + "\n";
}
