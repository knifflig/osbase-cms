import { homeRedirects, redirects } from "@/lib/cms/queries";
import { toUrl } from "@/lib/cms/paths";
import { withBase } from "@/lib/site/base-path";

// out/_redirects: every old address of the CMS (cms_redirects) as a real 301, and each language address
// without a home page of its own as a 302 to the main language's home, for static hosts that read this
// file (Netlify, Cloudflare Pages). Redirect pages with a meta refresh exist too, for the others.
// (The folder is URL-encoded: a leading underscore makes a private folder.)
export const dynamic = "force-static";

export async function GET() {
  const all = [...(await redirects()), ...(await homeRedirects())];
  const lines = all.map((r) => `${withBase(toUrl(r.from_path))} ${withBase(toUrl(r.to_path))} ${r.status}`);
  return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
