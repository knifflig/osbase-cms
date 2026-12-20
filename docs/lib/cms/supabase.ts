import "server-only";
import { measure } from "@/lib/media/dimensions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mediaUrl } from "./media-url";
import {
  collectionRow,
  entryRow,
  mediaRow,
  menuRow,
  parseRows,
  pathRow,
  redirectRow,
  relationRow,
  resolved,
  siteRow,
  type CmsSource,
  type MediaRow,
} from "./types";

// images without a size in the CMS are measured through the media function (lib/media/dimensions.ts)
const withSizes = (rows: MediaRow[]) =>
  Promise.all(
    rows.map(async (m) => {
      if (m.kind !== "image" || (m.width && m.height)) return m;
      const url = mediaUrl(m);
      const size = url ? await measure(url) : null;
      return size ? { ...m, ...size } : m;
    }),
  );

// keys per cms_media request: `key=in.(…)` goes into the URL, and keys are long
const MEDIA_CHUNK = 50;

// The CMS read API through supabase-js with the publishable key: what anyone may read. Every view is
// filtered by the site key (CMS_SITE).
export function supabaseSource(site: string): CmsSource {
  const sb = createSupabaseServerClient();
  const read = async <T>(
    view: string,
    schema: Parameters<typeof parseRows<T>>[1],
    query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
  ) => {
    const { data, error } = await query;
    if (error) throw new Error(`The CMS view ${view} could not be read: ${error.message}`);
    return parseRows(view, schema, data);
  };
  const from = (view: string) => sb.from(view).select("*").eq("site", site);
  return {
    site: () => read("cms_site", siteRow, from("cms_site").order("position")),
    paths: () => read("cms_paths", pathRow, from("cms_paths").order("path")),
    menu: (lang, key) =>
      read("cms_menus", menuRow, from("cms_menus").eq("lang", lang).eq("menu", key).order("position")),
    entries: (filter) => {
      let q = from("cms_entries");
      for (const [k, v] of Object.entries(filter))
        q = v === null ? q.is(k, null) : q.eq(k, v as string | number);
      return read("cms_entries", entryRow, q.order("position"));
    },
    collection: (name, lang) =>
      read(
        "cms_collections",
        collectionRow,
        from("cms_collections").eq("collection", name).eq("lang", lang).order("position"),
      ),
    redirects: () => read("cms_redirects", redirectRow, from("cms_redirects")),
    relationsTo: (target) =>
      read("cms_relations", relationRow, from("cms_relations").eq("target", target).order("position")),
    media: async (keys) => {
      const chunks = [];
      for (let i = 0; i < keys.length; i += MEDIA_CHUNK) chunks.push(keys.slice(i, i + MEDIA_CHUNK));
      const rows = await Promise.all(
        chunks.map((k) => read("cms_media", mediaRow, from("cms_media").in("key", k).order("key"))),
      );
      return withSizes(rows.flat());
    },
    resolve: async (path) => {
      const { data, error } = await sb.rpc("cms_resolve", { p_site: site, p_path: path });
      if (error) throw new Error(`cms_resolve ${path}: ${error.message}`);
      const found = parseRows("cms_resolve", resolved, [data])[0];
      return found.kind === "entry" ? { ...found, media: await withSizes(found.media) } : found;
    },
  };
}
