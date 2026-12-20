import { describe, expect, it } from "vitest";
import type { PathRow } from "@/lib/cms/types";
import { robotsTxt } from "./robots";
import { sitemapItems, sitemapXml } from "./sitemap";

describe("robots.txt", () => {
  it("keeps /status/ out and points at the sitemap when the origin is known", () => {
    expect(robotsTxt("https://example.org")).toContain("Disallow: /status/");
    expect(robotsTxt("https://example.org")).toContain("Sitemap: https://example.org/sitemap.xml");
    expect(robotsTxt(undefined)).not.toContain("Sitemap:");
  });
});

const path = (p: Partial<PathRow>): PathRow => ({
  lang: "en",
  path: "/en",
  kind: "entry",
  area: "page",
  base: "pages",
  access: "public",
  title: null,
  description: null,
  ...p,
});

describe("sitemap.xml", () => {
  const items = sitemapItems(
    "https://example.org",
    [
      path({ path: "/en/a" }),
      path({ lang: "de", path: "/de/b" }),
      path({ path: "/en/posts", kind: "listing" }),
      path({ path: "/en/hidden" }),
      path({ path: "/en/members", access: "members" }),
    ],
    [
      { path: "/en/a", lang: "en", translations: { de: "/de/b" }, noindex: false },
      { path: "/de/b", lang: "de", translations: { en: "/en/a" }, noindex: false },
      { path: "/en/hidden", lang: "en", translations: null, noindex: true },
    ],
    "en",
  );

  it("lists public, indexable addresses with trailing slashes", () => {
    expect(items.map((i) => i.url)).toEqual([
      "https://example.org/en/a/",
      "https://example.org/de/b/",
      "https://example.org/en/posts/",
    ]);
  });

  it("adds hreflang alternates and x-default for translated entries", () => {
    expect(items[1].alternates).toEqual({
      de: "https://example.org/de/b/",
      en: "https://example.org/en/a/",
      "x-default": "https://example.org/en/a/",
    });
    expect(items[2].alternates).toEqual({});
    expect(sitemapXml(items)).toContain('hreflang="de" href="https://example.org/de/b/"');
  });
});
