import { robotsFile } from "@/lib/seo/build";

// Static mode: written to out/robots.txt at build. A static export needs force-static, which Cache
// Components rejects, so server mode has route.server.ts (see next.config.ts, pageExtensions).
export const dynamic = "force-static";

export async function GET() {
  return new Response(await robotsFile(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
