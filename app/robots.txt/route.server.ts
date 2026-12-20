import { robotsFile } from "@/lib/seo/build";

// Server mode: built from the CMS (its reads are cached, lib/cms/cache.server.ts). Static mode has
// route.static.ts.
export async function GET() {
  return new Response(await robotsFile(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
