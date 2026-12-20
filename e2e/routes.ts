import { readFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";
import { settingsFrom } from "../lib/cms/languages";
import { cmsMediaBase } from "../lib/media/media-base";

// The content the tested build was made from: the test content the build read (CMS_FIXTURE, default
// e2e/fixtures/cms/demo.json). The tests never run against a live CMS.
type Row = Record<string, unknown>;
const file = process.env.CMS_FIXTURE || "e2e/fixtures/cms/demo.json";
const views = (JSON.parse(readFileSync(file, "utf8")) as { views: Record<string, Row[]> }).views;

// the media function the build used, from the environment as `next build` saw it (its env files included)
loadEnvConfig(process.cwd());
export const mediaBase = cmsMediaBase();
export const sites = views.cms_site as {
  lang: string;
  title: string | null;
  favicon: string | null;
  logo: string | null;
  logo_alt: string | null;
  logo_wordmark: boolean | null;
}[];

export const { defaultLocale, locales } = settingsFrom(views.cms_site as never);
export const home = (locale = defaultLocale) => `/${locale}/`;
export const url = (path: string) => (path.endsWith("/") ? path : `${path}/`);

// Each language's home page (cms_site.home_path): its own, the main language's (then /<lang>/ redirects
// there, 302), or null (the reader may read none: the site generates one at /<lang>/).
const homePaths = new Map(
  (views.cms_site as { lang: string; home_path: string | null }[]).map((r) => [r.lang, r.home_path]),
);
/** The languages whose /<lang>/ is a page of that language (its own home, or a generated one). */
export const homeLocales = locales.filter((l) => [`/${l}`, null].includes(homePaths.get(l) ?? null));
/** The languages whose /<lang>/ redirects to another language's home, with that home's URL. */
export const borrowedHomes = locales
  .filter((l) => !homeLocales.includes(l))
  .map((l) => ({ locale: l, to: url(homePaths.get(l)!) }));

export const cmsPaths = (views.cms_paths as { path: string; lang: string; kind: string; area: string }[]).map(
  (p) => ({
    ...p,
    url: url(p.path),
  }),
);
export const redirects = views.cms_redirects as { from_path: string; to_path: string }[];
export const entries = views.cms_entries as {
  path: string;
  lang: string;
  area: string;
  depth: number;
  title: string;
  description: string | null;
  post: string | null;
  cover: string | null;
  translations: Record<string, string> | null;
}[];
/** Storage keys of the snapshot's images (cms_media rows of kind image). */
export const imageKeys = new Set(
  ((views.cms_media ?? []) as { key: string; kind: string }[])
    .filter((m) => m.kind === "image")
    .map((m) => m.key),
);
export const menus = views.cms_menus as {
  lang: string;
  menu: string;
  label: string;
  depth: number;
  path: string | null;
  url: string | null;
  target_lang: string | null;
}[];

const first = (area: string, test: (e: (typeof entries)[number]) => boolean = () => true) =>
  entries.find((e) => e.area === area && test(e))?.path;

/** One page of each kind, for the site-wide checks (accessibility, privacy). */
export const pages = [
  ...homeLocales.map((l) => home(l)),
  first("page", (e) => e.depth > 0),
  first("content", (e) => e.depth === 0 && e.post === e.path),
  first("content", (e) => e.depth > 0),
  first("collection"),
  cmsPaths.find((p) => p.kind === "listing")?.path,
  "/status/",
  "/no-such-page/",
]
  .filter((p): p is string => !!p)
  .map(url)
  .filter((p, i, all) => all.indexOf(p) === i);
