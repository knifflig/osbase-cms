import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  collectionRow,
  entryRow,
  linkRow,
  mediaRow,
  menuRow,
  parseRows,
  pathRow,
  redirectRow,
  relationRow,
  siteRow,
  type CmsSource,
  type EntryRow,
  type Resolved,
} from "./types";

// CMS views from a JSON file, in the shape scripts/cms-snapshot.mts writes: the tests' own content
// (e2e/fixtures/cms/demo.json, rtl.json; edited by hand, never taken from a live CMS) and offline builds.
// cms_resolve is answered from the views the way the CMS documents it (docs/schema.md).
type Snapshot = { site: string; views: Record<string, unknown[]> };

/** The CMS's address normalisation: lower case, a leading slash, no trailing slash. */
export function normalizePath(path: string): string {
  const p = ("/" + path.trim().toLowerCase()).replace(/\/{2,}/g, "/").replace(/\/+$/, "");
  return p || "/";
}

export function fixtureSource(file: string): CmsSource {
  const snap = JSON.parse(
    readFileSync(resolve(/*turbopackIgnore: true*/ process.cwd(), file), "utf8"),
  ) as Snapshot;
  const view = <T>(name: string, schema: Parameters<typeof parseRows<T>>[1]) =>
    parseRows(name, schema, snap.views[name] ?? []);
  const site = view("cms_site", siteRow).sort((a, b) => a.position - b.position);
  const paths = view("cms_paths", pathRow);
  const entries = view("cms_entries", entryRow);
  const links = view("cms_links", linkRow);
  const menus = view("cms_menus", menuRow);
  const media = view("cms_media", mediaRow);
  const collections = view("cms_collections", collectionRow);
  const redirects = view("cms_redirects", redirectRow);
  const relations = view("cms_relations", relationRow);
  const byPosition = (a: { position: number | null }, b: { position: number | null }) =>
    (a.position ?? 0) - (b.position ?? 0);

  return {
    site: async () => site,
    paths: async () => [...paths].sort((a, b) => a.path.localeCompare(b.path)),
    menu: async (lang, key) => menus.filter((m) => m.lang === lang && m.menu === key).sort(byPosition),
    entries: async (filter) =>
      entries
        .filter((e) => Object.entries(filter).every(([k, v]) => e[k as keyof EntryRow] === v))
        .sort(byPosition),
    collection: async (name, lang) =>
      collections.filter((c) => c.collection === name && c.lang === lang).sort(byPosition),
    redirects: async () => redirects,
    relationsTo: async (target) => relations.filter((r) => r.target === target).sort(byPosition),
    media: async (keys) => {
      const wanted = new Set(keys);
      return media.filter((m) => wanted.has(m.key)).sort((a, b) => a.key.localeCompare(b.key));
    },
    resolve: async (raw): Promise<Resolved> => {
      const path = normalizePath(raw);
      const at = paths.find((p) => p.path === path);
      if (at?.kind === "entry") {
        const entry = entries.find((e) => e.path === path);
        if (entry) {
          const own = links.filter((l) => l.source === path).sort(byPosition);
          const keys = new Set([
            ...[entry.cover, entry.banner, entry.og_image, entry.icon],
            ...own.map((l) => l.media),
          ]);
          return {
            kind: "entry",
            lang: entry.lang,
            entry,
            links: own,
            media: media.filter((m) => keys.has(m.key)),
          };
        }
      }
      if (at?.kind === "listing") {
        const { lang, area, base, title, description } = at;
        return { kind: "listing", lang, area, base, title, description };
      }
      const redirect = redirects.find((r) => r.from_path === path);
      if (redirect) return { kind: "redirect", to_path: redirect.to_path, status: redirect.status };
      // a language's address without its own home page: to the main language's (302)
      const home = site.find((s) => s.prefix === path || (path === "/" && s.prefix === ""));
      if (home?.home_path && home.home_path !== path)
        return { kind: "redirect", to_path: home.home_path, status: 302 };
      return { kind: "not-found" };
    },
  };
}
