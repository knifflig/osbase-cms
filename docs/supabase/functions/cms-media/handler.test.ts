import { describe, expect, it, vi } from "vitest";
import { handle, keyFrom } from "./handler";

const env = { supabaseUrl: "https://s.example", anonKey: "anon" };
const row = {
  mime: "image/png",
  download: "storage/v1/object/authenticated/b/k/a.png",
  render: "storage/v1/render/image/authenticated/b/k/a.png",
};

// a stand-in for the Supabase API: cms_media lookups, the original file, the render endpoint
function api({ rows = [row], render = 200 }: { rows?: unknown[]; render?: number } = {}) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/rest/v1/cms_media")) return Response.json(rows);
    if (u.includes("/render/image/"))
      return new Response(render === 200 ? "small" : null, { status: render });
    const range = new Headers(init?.headers).get("Range");
    return range
      ? new Response("part", { status: 206, headers: { "Content-Range": "bytes 0-3/100" } })
      : new Response("original", {
          status: 200,
          headers: { "Content-Length": "8", "Content-Type": "text/plain" },
        });
  });
}
const get = (path: string, init?: RequestInit) => new Request(`https://s.example/cms-media/${path}`, init);

describe("cms-media", () => {
  it("reads the key after the function's name", () => {
    expect(keyFrom("/cms-media/uuid/abc/YWJj.png")).toBe("uuid/abc/YWJj.png");
    expect(keyFrom("/functions/v1/cms-media/a%20b.png")).toBe("a b.png");
    expect(keyFrom("/cms-media/")).toBeNull();
    expect(keyFrom("/cms-media/a/../b")).toBeNull();
  });

  it("serves a listed file with the CMS's content type, never sniffed", async () => {
    const res = await handle(get("k/a.png"), env, api());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await res.text()).toBe("original");
  });

  it("answers 404 for files the CMS does not list", async () => {
    expect((await handle(get("other.png"), env, api({ rows: [] }))).status).toBe(404);
  });

  it("asks the render endpoint for a width and falls back to the original", async () => {
    const fetch = api();
    expect(await (await handle(get("k/a.png?w=640"), env, fetch)).text()).toBe("small");
    expect(fetch.mock.calls.some(([u]) => String(u).endsWith("?width=640&resize=contain"))).toBe(true);
    expect(await (await handle(get("k/a.png?w=640"), env, api({ render: 404 }))).text()).toBe("original");
    expect(await (await handle(get("k/a.png?w=99999"), env, api())).text()).toBe("original");
  });

  it("caches for a year only with a version", async () => {
    expect((await handle(get("k/a.png?v=3"), env, api())).headers.get("Cache-Control")).toContain(
      "immutable",
    );
    expect((await handle(get("k/a.png"), env, api())).headers.get("Cache-Control")).toBe(
      "public, max-age=3600",
    );
  });

  it("answers 401 to a token the API rejects", async () => {
    const reject = vi.fn(async () => new Response("{}", { status: 401 }));
    const res = await handle(get("k/a.png", { headers: { Authorization: "Bearer bad" } }), env, reject);
    expect(res.status).toBe(401);
  });

  it("keeps a signed-in reader's answer out of shared caches", async () => {
    const res = await handle(get("k/a.png?v=3", { headers: { Authorization: "Bearer reader" } }), env, api());
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("Vary")).toBe("Authorization");
  });

  it("passes a Range request through (for reading image sizes)", async () => {
    const res = await handle(get("k/a.png", { headers: { Range: "bytes=0-3" } }), env, api());
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Range")).toBe("bytes 0-3/100");
  });

  it("uses the anon key, or the reader's token when the request has one", async () => {
    const fetch = api();
    await handle(get("k/a.png"), env, fetch);
    await handle(get("k/a.png", { headers: { Authorization: "Bearer reader" } }), env, fetch);
    const auths = fetch.mock.calls.map(([, init]) => new Headers(init?.headers).get("Authorization"));
    expect(auths).toContain("Bearer anon");
    expect(auths).toContain("Bearer reader");
    expect(fetch.mock.calls.every(([, init]) => new Headers(init?.headers).get("apikey") === "anon")).toBe(
      true,
    );
  });

  it("serves GET and HEAD only", async () => {
    expect((await handle(get("k/a.png", { method: "POST" }), env, api())).status).toBe(405);
    const head = await handle(get("k/a.png", { method: "HEAD" }), env, api());
    expect(head.status).toBe(200);
    expect(head.body).toBeNull();
  });
});
