// cms-media: serves the files of CMS content from SupaBase Jump's private bucket to browsers, which cannot
// send the key an <img> would need. Part of the website template, installed into the Supabase edge runtime
// by the site owner (docs/deploy.md, "Images"). Plain TypeScript without Deno APIs, so the template's tests
// run it; index.ts wires it to Deno.serve.
//
//   GET /functions/v1/cms-media/<storage key>[?w=<width>][&v=<version>]
//
// - Only files the CMS lists in cms_media are served (no open proxy to storage). Storage's own policy
//   ("CMS: media of published content") decides what the caller may read: with the anon key, files used by
//   public content; with a signed-in reader's token (Authorization header), also members' files.
// - The content type comes from cms_media.mime (Storage serves every SupaBase Jump file as text/plain).
// - w: a width; the storage render endpoint resizes where image transformations run, otherwise the
//   original is served. v: a version; with it the answer is cached for a year.

export type Env = { supabaseUrl: string; anonKey: string };
type Fetch = typeof fetch;

const MIN_WIDTH = 16;
const MAX_WIDTH = 4096;

/** The storage key after the function's name in the path (`…/cms-media/<key>`), decoded. */
export function keyFrom(pathname: string): string | null {
  const parts = pathname.split("/");
  const at = parts.indexOf("cms-media");
  if (at === -1) return null;
  const rest = parts.slice(at + 1).filter(Boolean);
  if (!rest.length) return null;
  try {
    const key = rest.map(decodeURIComponent).join("/");
    return key.includes("..") ? null : key;
  } catch {
    return null;
  }
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

export async function handle(req: Request, env: Env, fetchImpl: Fetch = fetch): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const url = new URL(req.url);
  const key = keyFrom(url.pathname);
  if (!key) return text(404, "not found");

  const base = env.supabaseUrl.replace(/\/$/, "");
  const auth = req.headers.get("Authorization") ?? `Bearer ${env.anonKey}`;
  const headers = { apikey: env.anonKey, Authorization: auth };

  // the CMS's row: whether the file is published media at all, its type and storage paths
  const lookup = await fetchImpl(
    `${base}/rest/v1/cms_media?key=eq.${encodeURIComponent(key)}&select=mime,download,render&limit=1`,
    { headers },
  );
  if (lookup.status === 401) return text(401, "invalid token");
  if (!lookup.ok) return text(502, "cms_media could not be read");
  const [row] = (await lookup.json()) as {
    mime: string | null;
    download: string | null;
    render: string | null;
  }[];
  if (!row?.download) return text(404, "not found");

  const width = Number(url.searchParams.get("w"));
  const wantsWidth = Number.isInteger(width) && width >= MIN_WIDTH && width <= MAX_WIDTH;
  const range = req.headers.get("Range");

  let file: Response | undefined;
  if (wantsWidth && row.render && !range) {
    const resized = await fetchImpl(`${base}/${row.render}?width=${width}&resize=contain`, { headers });
    if (resized.ok) file = resized;
    else await resized.body?.cancel();
  }
  file ??= await fetchImpl(`${base}/${row.download}`, {
    headers: { ...headers, ...(range && { Range: range }) },
  });
  if (!file.ok) {
    await file.body?.cancel();
    return text(file.status === 400 || file.status === 403 ? 404 : 502, "not found");
  }

  // a reader's own token may unlock members' files: those answers are for that reader only
  const cache = req.headers.has("Authorization")
    ? "private, no-store"
    : url.searchParams.has("v")
      ? "public, max-age=31536000, immutable"
      : "public, max-age=3600";
  const out = new Headers({
    "Content-Type": row.mime || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": cache,
    Vary: "Authorization",
    "Accept-Ranges": "bytes",
  });
  for (const name of ["Content-Length", "Content-Range", "ETag", "Last-Modified"]) {
    const value = file.headers.get(name);
    if (value) out.set(name, value);
  }
  if (req.method === "HEAD") {
    await file.body?.cancel();
    return new Response(null, { status: file.status, headers: out });
  }
  return new Response(file.body, { status: file.status, headers: out });
}
