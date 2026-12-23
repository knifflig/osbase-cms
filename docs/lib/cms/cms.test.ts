import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { normalizePath, fixtureSource } from "./fixture";
import { checkApiVersion, settingsFrom } from "./languages";
import { probeMedia } from "./media-probe";
import { isOwnHost, mediaUrl } from "./media-url";
import { currentSection, menuTree, type MenuItem } from "./menu";
import { fromParams, toParams, toUrl } from "./paths";
import { categoriesWithPosts, mediaFor, newestFirst, postsLinkingTo, relatedPosts } from "./queries";
import { supabaseSource } from "./supabase";
import { mediaRow, menuRow, parseRows, type EntryRow, type MenuRow } from "./types";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));

describe("paths", () => {
  it("maps CMS addresses to route params and back", () => {
    expect(toParams("/en/guide/install", ["en", "de"])).toEqual({ locale: "en", slug: ["guide", "install"] });
    expect(toParams("/de", ["en", "de"])).toEqual({ locale: "de", slug: [] });
    expect(toParams("/old-page", ["en", "de"])).toBeNull();
    expect(fromParams("en", ["guide", "install"])).toBe("/en/guide/install");
    expect(fromParams("en")).toBe("/en");
  });

  it("gives URLs a trailing slash, before an anchor", () => {
    expect(toUrl("/en")).toBe("/en/");
    expect(toUrl("/en/guide/")).toBe("/en/guide/");
    expect(toUrl("/en/guide#setup")).toBe("/en/guide/#setup");
  });

  it("normalises addresses as cms_resolve does", () => {
    expect(normalizePath("En/Guide/")).toBe("/en/guide");
    expect(normalizePath("/")).toBe("/");
  });
});

describe("site settings from cms_site", () => {
  it("takes the main language as default and keeps the CMS's order", () => {
    const s = settingsFrom(
      [
        { lang: "de", main: false, position: 2, url: "https://x.example", prefix: "/de" },
        { lang: "en", main: true, position: 1, url: "https://x.example", prefix: "/en" },
      ],
      [
        { from_path: "/en/old", to_path: "/en/new" },
        { from_path: "/old", to_path: "/en/new" },
      ],
    );
    expect(s).toEqual({
      defaultLocale: "en",
      locales: ["en", "de"],
      siteUrl: "https://x.example",
      unprefixedRedirects: [{ from_path: "/old", to_path: "/en/new" }],
    });
  });

  it("refuses a site without languages, and addresses without a language prefix (for now)", () => {
    expect(() => settingsFrom([])).toThrow(/no languages/);
    const row = { lang: "en", main: true, position: 1, url: null };
    expect(() => settingsFrom([{ ...row, prefix: "/en" }])).not.toThrow();
    expect(() => settingsFrom([{ ...row, prefix: "" }])).toThrow(/languagePrefix: others/);
  });
});

describe("checkApiVersion", () => {
  it("accepts every 2.x and refuses other majors", () => {
    expect(() => checkApiVersion("2.0")).not.toThrow();
    expect(() => checkApiVersion("2.7")).not.toThrow();
    expect(() => checkApiVersion("1.1")).toThrow(/API version 1.1/);
    expect(() => checkApiVersion("3.0")).toThrow(/API version 3.0/);
    expect(() => checkApiVersion(undefined)).toThrow(/unknown/);
  });
});

describe("menuTree", () => {
  const row = (r: Partial<MenuRow>): MenuRow => ({
    lang: "en",
    menu: "header",
    position: 1,
    depth: 0,
    parent: null,
    label: "",
    path: null,
    url: null,
    target_lang: "en",
    ...r,
  });
  it("nests items under their parent and marks external links", () => {
    const tree = menuTree(
      [
        row({ position: 1, label: "Guide", path: "/en/guide" }),
        row({ position: 2, depth: 1, parent: 1, label: "Install", path: "/en/guide/install" }),
        row({ position: 3, label: "GitHub", url: "https://github.com" }),
        row({ position: 4, label: "Nothing" }),
      ],
      toUrl,
    );
    expect(tree.map((i) => [i.label, i.href, i.external])).toEqual([
      ["Guide", "/en/guide/", false],
      ["GitHub", "https://github.com", true],
    ]);
    expect(tree[0].children[0]).toMatchObject({ label: "Install", href: "/en/guide/install/" });
  });

  it("parses the menus' Sign in row (API 2.5) as the CMS gives it, and leaves it out (it has no address)", () => {
    // the row as the CMS's SQL makes it (pinned by the osbase-cms database tests, 100_website.sql)
    const signIn: unknown = JSON.parse(
      readFileSync(new URL("../../../supabase/fixtures/cms-menus-sign-in.json", import.meta.url), "utf8"),
    );
    const rows = parseRows("cms_menus", menuRow, [
      { ...row({ position: 1, label: "Docs", path: "/en/docs" }), kind: null },
      signIn,
    ]);
    expect(rows[1]).toMatchObject({ label: "Sign in", kind: "sign-in", path: null, url: null });
    expect(menuTree(rows, toUrl).map((i) => i.label)).toEqual(["Docs"]);
    // a null label is what the parser refuses
    expect(() => parseRows("cms_menus", menuRow, [{ ...(signIn as object), label: null }])).toThrow(
      /cms_menus/,
    );
  });

  it("marks an item that leads to another language", () => {
    const [same, other] = menuTree(
      [
        row({ lang: "de", position: 1, label: "Blog", path: "/de/posts", target_lang: "de" }),
        row({ lang: "de", position: 2, label: "Series", path: "/en/posts/s", target_lang: "en" }),
      ],
      toUrl,
    );
    expect(same.hrefLang).toBeUndefined();
    expect(other.hrefLang).toBe("en");
  });
});

describe("currentSection", () => {
  const item = (href: string, children: string[] = []): MenuItem => ({
    label: href,
    href,
    external: false,
    children: children.map((c) => item(c)),
  });
  const items = [
    item("/en/"),
    item("/en/posts/"),
    item("/en/guide/", ["/en/guide/install/", "/en/reference/"]),
    { ...item("https://github.com"), external: true },
  ];
  it("marks the item whose address the page is at or below", () => {
    expect(currentSection(items, "/en/posts/")).toBe(1);
    expect(currentSection(items, "/en/posts/hello/")).toBe(1);
    expect(currentSection(items, "/en/guide/install/linux/")).toBe(2);
    // a sub-item's section counts for its top-level item
    expect(currentSection(items, "/en/reference/flags/")).toBe(2);
  });
  it("leaves a language's home to its own address, and a look-alike prefix out", () => {
    expect(currentSection(items, "/en/")).toBe(0);
    expect(currentSection(items, "/en/about/")).toBe(-1);
    expect(currentSection(items, "/en/postscript/")).toBe(-1);
  });
});

describe("isOwnHost", () => {
  const own = ["https://s.example", "https://media.example/cms-media"];
  it("allows the site itself, its Supabase project and the media function only", () => {
    expect(isOwnHost("/a.png", own)).toBe(true);
    expect(isOwnHost("https://s.example/storage/a.png", own)).toBe(true);
    expect(isOwnHost("https://media.example/cms-media/a.png", own)).toBe(true);
    expect(isOwnHost("https://elsewhere.example/a.png", own)).toBe(false);
    expect(isOwnHost("//elsewhere.example/a.png", own)).toBe(false);
    expect(isOwnHost("not a url", [undefined])).toBe(false);
  });
});

describe("mediaUrl", () => {
  const supabaseUrl = "https://s.example/";
  const mediaBase = "https://s.example/functions/v1/cms-media";
  const row = { key: "v/a b.png", download: "storage/v1/object/authenticated/m/a.png", version: null };

  it("points at the media function, with the file's version", () => {
    expect(mediaUrl(row, { mediaBase, supabaseUrl })).toBe(`${mediaBase}/v/a%20b.png`);
    expect(mediaUrl({ ...row, version: '"abc1"' }, { mediaBase, supabaseUrl })).toBe(
      `${mediaBase}/v/a%20b.png?v=abc1`,
    );
  });

  it("without the function: a public Storage path, or nothing", () => {
    const pub = { key: "a", download: "storage/v1/object/public/m/a.png", version: null };
    expect(mediaUrl(pub, { supabaseUrl })).toBe("https://s.example/storage/v1/object/public/m/a.png");
    expect(mediaUrl(row, { mediaBase: "", supabaseUrl })).toBeNull();
  });
});

describe("probeMedia", () => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://s.example",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk",
    CMS_SITE: "dev",
  };
  const base = "https://s.example/functions/v1/cms-media";
  const answer = (media: number) =>
    vi.fn(async (url: string | URL | Request) =>
      String(url).includes("/rest/v1/cms_media")
        ? Response.json([{ key: "a/b.png" }])
        : new Response(null, { status: media }),
    );

  it("keeps the function's address when it serves a published image", async () => {
    const f = answer(200);
    vi.stubGlobal("fetch", f);
    expect(await probeMedia(env, f as never)).toBe(base);
    expect(String(f.mock.calls[1][0])).toBe(`${base}/a/b.png`);
    vi.unstubAllGlobals();
  });

  it("warns and gives up images when it does not answer", async () => {
    const f = answer(503);
    vi.stubGlobal("fetch", f);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await probeMedia(env, f as never)).toBe("");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("HTTP 503"));
    warn.mockRestore();
    vi.unstubAllGlobals();
  });

  it("takes the address unchecked for fixture builds", async () => {
    expect(await probeMedia({ ...env, CMS_SOURCE: "fixture" }, vi.fn() as never)).toBe(base);
    expect(await probeMedia({ CMS_SOURCE: "fixture" }, vi.fn() as never)).toBe("");
  });
});

describe("fixture source", () => {
  const cms = fixtureSource("e2e/fixtures/cms/demo.json");
  it("answers cms_resolve like the CMS: entries, listings, redirects, not found", async () => {
    const entry = await cms.resolve("/en/guide/");
    expect(entry).toMatchObject({ kind: "entry", lang: "en", entry: { path: "/en/guide" } });
    expect(await cms.resolve("/en/posts")).toMatchObject({ kind: "listing", area: "content", base: "posts" });
    expect(await cms.resolve("/en/posts/hello-renamed")).toMatchObject({
      kind: "redirect",
      to_path: "/en/posts/renamed-post",
    });
    expect(await cms.resolve("/en/nothing")).toEqual({ kind: "not-found" });
  });

  it("sends a language without its own home page to the main language's (302)", async () => {
    expect(await cms.resolve("/de")).toEqual({ kind: "redirect", to_path: "/en", status: 302 });
  });

  it("gives an entry the files it uses, and a listing its title", async () => {
    const found = await cms.resolve("/en/authors/ada-lovelace");
    expect(found.kind === "entry" && found.media.map((m) => m.name)).toEqual(["ada.png"]);
    expect(await cms.resolve("/de/posts")).toMatchObject({ kind: "listing", title: "posts" });
  });

  it("lists what points at an address (cms_relations)", async () => {
    const rows = await cms.relationsTo("/en/authors/ada-lovelace");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.target === "/en/authors/ada-lovelace")).toBe(true);
  });

  it("filters entries and menus", async () => {
    const posts = await cms.entries({ area: "content", lang: "en", depth: 0 });
    expect(posts.length).toBeGreaterThan(0);
    expect(posts.every((p) => p.area === "content" && p.lang === "en" && p.depth === 0)).toBe(true);
    expect((await cms.menu("en", "header")).every((m) => m.lang === "en")).toBe(true);
  });
});

// queries.ts reads the snapshot here: vitest.config.ts sets CMS_SOURCE=fixture
describe("listing helpers", () => {
  const ada = "/en/authors/ada-lovelace";
  const databases = "/en/categories/engineering/databases";
  const entry = async (path: string) => {
    const [e] = (await fixtureSource("e2e/fixtures/cms/demo.json").entries({ lang: "en" })).filter(
      (x) => x.path === path,
    );
    return e;
  };

  it("mediaFor gives the rows of the keys asked for, with sizes, and skips URLs and blanks", async () => {
    const author = await entry(ada);
    const post = await entry("/en/posts/postgres-basics");
    const rows = await mediaFor([
      author.cover,
      post.cover,
      author.cover,
      null,
      "",
      "https://x.example/a.png",
    ]);
    expect(rows.map((m) => m.key).sort()).toEqual([author.cover, post.cover].sort());
    expect(rows.every((m) => m.width && m.height)).toBe(true);
    expect(await mediaFor([null, "https://x.example/a.png"])).toEqual([]);
  });

  it("postsLinkingTo lists the entries linking to an author or category in a language, newest first", async () => {
    const posts = await postsLinkingTo(ada, "en");
    expect(posts.map((p) => p.path)).toEqual([
      "/en/posts/renamed-post",
      "/en/posts/postgres-basics/sql-views",
      "/en/posts/postgres-basics/queries",
      "/en/posts/postgres-basics/tables",
    ]);
    expect((await postsLinkingTo(databases, "de")).map((p) => p.path)).toEqual(["/de/posts/hallo-welt"]);
    expect(await postsLinkingTo("/en/categories/engineering", "en")).toEqual([]);
  });

  it("categoriesWithPosts gives the categories posts of a base link to, in collection order", async () => {
    expect((await categoriesWithPosts("posts", "en")).map((c) => c.path)).toEqual([databases]);
    expect(await categoriesWithPosts("recipes", "en")).toEqual([]);
  });

  it("relatedPosts puts shared categories first, then the newest, one page per post", async () => {
    const related = await relatedPosts(await entry("/en/posts/renamed-post"), 3);
    expect(related.map((p) => p.path)).toEqual([
      "/en/posts/postgres-basics/sql-views", // shares Databases, newest of its post
      "/en/posts/obsidian-supabase-cms", // newest of its post
    ]);
    // from a chapter: never its own post's pages, and the post's categories count
    const fromChapter = await relatedPosts(await entry("/en/posts/postgres-basics/tables"), 5);
    expect(fromChapter.map((p) => p.path)).toEqual([
      "/en/posts/renamed-post",
      "/en/posts/obsidian-supabase-cms",
    ]);
    const start = await relatedPosts(await entry("/en/posts/postgres-basics"), 1);
    expect(start.map((p) => p.path)).toEqual(["/en/posts/renamed-post"]);
    expect(await relatedPosts(await entry("/en/posts/renamed-post"), 0)).toEqual([]);
  });

  it("newestFirst puts entries without a date last", () => {
    const e = (path: string, date: string | null) => ({ path, date }) as EntryRow;
    const sorted = [e("/a", null), e("/b", "2026-01-01"), e("/c", "2026-02-01")].sort(newestFirst);
    expect(sorted.map((x) => x.path)).toEqual(["/c", "/b", "/a"]);
  });
});

describe("supabase source: media", () => {
  it("asks cms_media for the keys in chunks, filtered by the site", async () => {
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const calls: { view: string; site: unknown; keys: string[] }[] = [];
    const builder = (view: string) => {
      const call = { view, site: undefined as unknown, keys: [] as string[] };
      calls.push(call);
      const b = {
        select: () => b,
        eq: (_: string, v: unknown) => ((call.site = v), b),
        in: (_: string, keys: string[]) => ((call.keys = keys), b),
        order: () =>
          Promise.resolve({
            data: call.keys.map((key) => ({
              ...Object.fromEntries(Object.keys(mediaRow.shape).map((k) => [k, null])),
              key,
              kind: "document",
            })),
            error: null,
          }),
      };
      return b;
    };
    vi.mocked(createSupabaseServerClient).mockReturnValue({ from: builder } as never);
    const keys = Array.from({ length: 120 }, (_, i) => `k${i}`);
    const rows = await supabaseSource("dev").media(keys);
    expect(rows.map((r) => r.key)).toEqual(keys);
    expect(calls.map((c) => [c.view, c.site, c.keys.length])).toEqual([
      ["cms_media", "dev", 50],
      ["cms_media", "dev", 50],
      ["cms_media", "dev", 20],
    ]);
  });
});
