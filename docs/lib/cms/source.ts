import "server-only";
import { fixtureSource } from "./fixture";
import { supabaseSource } from "./supabase";
import type { CmsSource } from "./types";

// Where the content comes from (build time and server): CMS_SOURCE=supabase (default) reads the CMS of
// the site CMS_SITE; CMS_SOURCE=fixture reads the snapshot in CMS_FIXTURE (default: the demo site).
let source: CmsSource | undefined;

export function cmsSource(): CmsSource {
  if (source) return source;
  if (process.env.CMS_SOURCE === "fixture") {
    source = fixtureSource(process.env.CMS_FIXTURE || "e2e/fixtures/cms/demo.json");
  } else {
    const site = process.env.CMS_SITE;
    if (!site) throw new Error("CMS_SITE (the CMS site key) is not set; or build with CMS_SOURCE=fixture");
    source = supabaseSource(site);
  }
  return source;
}
