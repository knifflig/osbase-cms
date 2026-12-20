import "server-only";
import { routing } from "@/i18n/routing";
import { entries, paths } from "@/lib/cms/queries";
import { robotsTxt } from "./robots";
import { sitemapItems, sitemapXml } from "./sitemap";

// The two files, from the CMS, for the per-mode route handlers in app/robots.txt and app/sitemap.xml.
export async function sitemapFile(): Promise<string> {
  const site = process.env.CMS_SITE_URL;
  if (!site) return sitemapXml([]);
  const items = sitemapItems(site, await paths(), await entries({}), routing.defaultLocale);
  return sitemapXml(items);
}

export async function robotsFile(): Promise<string> {
  return robotsTxt(process.env.CMS_SITE_URL || undefined);
}
