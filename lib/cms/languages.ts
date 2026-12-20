import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { restRpc, restSelect } from "../supabase/rest";
import { CMS_API_MAJOR } from "./types";

// The site's languages and public URL, for next.config.ts (build time, before the app's modules load):
// the rows of cms_site, read with a plain request (or from the fixture). The first row with `main` is the
// default language.
export type SiteSettings = {
  defaultLocale: string;
  locales: string[];
  siteUrl: string | null;
  /** old addresses outside every language (no prefix): next.config.ts answers them in server mode */
  unprefixedRedirects: { from_path: string; to_path: string }[];
};

type Row = { lang: string; main: boolean; position: number; url: string | null; prefix: string };

type Redirect = { from_path: string; to_path: string };

/** Fails unless the CMS speaks the API MAJOR version this site is written for (lib/cms/types.ts). */
export function checkApiVersion(version: string | undefined): void {
  const major = Number(version?.split(".")[0]);
  if (major !== CMS_API_MAJOR) {
    throw new Error(
      `The CMS has API version ${version ?? "unknown"}; this site reads version ${CMS_API_MAJOR}.x ` +
        "(cms_api_version()). Update the CMS or the site.",
    );
  }
}

export function settingsFrom(rows: Row[], redirects: Redirect[] = []): SiteSettings {
  if (!rows.length)
    throw new Error("The CMS has no languages for this site (cms_site is empty): check CMS_SITE");
  const unprefixed = rows.find((r) => r.prefix !== `/${r.lang}`);
  if (unprefixed) {
    throw new Error(
      `The CMS serves "${unprefixed.lang}" at "${unprefixed.prefix}/…" (languagePrefix: others); ` +
        "this site supports only addresses that start with their language (languagePrefix: all) so far.",
    );
  }
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const main = sorted.find((r) => r.main) ?? sorted[0];
  const locales = sorted.map((r) => r.lang);
  const unprefixedRedirects = redirects.filter((r) => !locales.includes(r.from_path.split("/")[1] ?? ""));
  return { defaultLocale: main.lang, locales, siteUrl: main.url || null, unprefixedRedirects };
}

export async function loadSiteSettings(env = process.env): Promise<SiteSettings> {
  if (env.CMS_SOURCE === "fixture") {
    const file = env.CMS_FIXTURE || "e2e/fixtures/cms/demo.json";
    const snap = JSON.parse(readFileSync(resolve(/*turbopackIgnore: true*/ process.cwd(), file), "utf8"));
    checkApiVersion(snap.api_version);
    return settingsFrom(snap.views.cms_site, snap.views.cms_redirects ?? []);
  }
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const site = env.CMS_SITE;
  if (!url || !key || !site) {
    throw new Error(
      "The CMS is not configured: set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and CMS_SITE " +
        "(scripts/setup.sh does), or build with CMS_SOURCE=fixture",
    );
  }
  checkApiVersion(await restRpc<string>("cms_api_version", {}, { url, key }));
  const get = <T>(view: string, select: string) =>
    restSelect<T>(view, `site=eq.${encodeURIComponent(site)}&select=${select}`, { url, key });
  return settingsFrom(
    await get<Row>("cms_site", "lang,main,position,url,prefix"),
    await get<Redirect>("cms_redirects", "from_path,to_path"),
  );
}
