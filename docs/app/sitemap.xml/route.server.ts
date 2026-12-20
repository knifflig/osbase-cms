import { sitemapFile } from "@/lib/seo/build";

// Server mode: built from the CMS (its reads are cached, lib/cms/cache.server.ts). Static mode has
// route.static.ts.
export async function GET() {
  return new Response(await sitemapFile(), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
