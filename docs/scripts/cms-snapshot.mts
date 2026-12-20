// Writes the public content of a CMS site to a JSON fixture (CMS_SOURCE=fixture reads it): the rows of
// every cms_* view a website reads, as the publishable key sees them (lib/cms/fixture.ts answers
// cms_resolve from them). Images without a size get the one measured through the cms-media edge function,
// so fixture builds have sizes offline. For an offline build of your own site (CMS_SOURCE=fixture
// CMS_FIXTURE=<file>), not for the tests: they read the repository's own content in e2e/fixtures/cms/.
// Public content only; no key or token is written.
//   npx tsx scripts/cms-snapshot.mts [site] [out-file]     (default: $CMS_SITE, .setup-state/<site>.json)
import { writeFileSync } from "node:fs";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { measure } from "../lib/media/dimensions";
import { cmsMediaBase, encodeKey } from "../lib/media/media-base";

nextEnv.loadEnvConfig(process.cwd());
const site = process.argv[2] ?? process.env.CMS_SITE;
if (!site) throw new Error("usage: scripts/cms-snapshot.mts <site> [out-file] (or set CMS_SITE)");
const out = process.argv[3] ?? `.setup-state/${site}.json`;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key)
  throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are needed");
const sb = createClient(url, key, { auth: { persistSession: false } });

const views = [
  "cms_site",
  "cms_paths",
  "cms_entries",
  "cms_menus",
  "cms_links",
  "cms_media",
  "cms_collections",
  "cms_redirects",
  "cms_tags",
  "cms_relations",
];
const version = await sb.rpc("cms_api_version");
if (version.error) throw new Error(`cms_api_version: ${version.error.message}`);
const snapshot = { site, api_version: version.data as string, views: {} as Record<string, unknown[]> };
for (const view of views) {
  const { data, error } = await sb.from(view).select("*").eq("site", site);
  if (error) throw new Error(`${view}: ${error.message}`);
  snapshot.views[view] = data;
}
const base = cmsMediaBase();
type Media = { key: string; kind: string; width: number | null; height: number | null };
let measured = 0;
for (const m of snapshot.views.cms_media as Media[]) {
  if (!base || m.kind !== "image" || (m.width && m.height)) continue;
  const size = await measure(`${base}/${encodeKey(m.key)}`);
  if (!size) continue;
  Object.assign(m, size);
  measured++;
}
if (base) console.log(`cms-snapshot: ${measured} image sizes measured through ${base}`);
writeFileSync(out, JSON.stringify(snapshot, null, 1) + "\n");
console.log(`cms-snapshot: ${site} -> ${out} (${snapshot.views.cms_paths.length} addresses)`);
