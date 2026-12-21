import { describe, expect, it } from "vitest";
import { absoluteUrl, basePathOf, siteRoot, withBase } from "./base-path";

describe("base path", () => {
  it("is the path of the site's URL", () => {
    expect(basePathOf(null)).toBe("");
    expect(basePathOf("https://example.org")).toBe("");
    expect(basePathOf("https://example.org/")).toBe("");
    expect(basePathOf("https://knifflig.github.io/osbase-cms")).toBe("/osbase-cms");
    expect(basePathOf("https://knifflig.github.io/osbase-cms/")).toBe("/osbase-cms");
    expect(basePathOf("https://x.example/a/b/")).toBe("/a/b");
  });

  it("prefixes root-relative paths only", () => {
    expect(withBase("/en/", "/osbase-cms")).toBe("/osbase-cms/en/");
    expect(withBase("/en/", "")).toBe("/en/");
    expect(withBase("https://x.example/a", "/osbase-cms")).toBe("https://x.example/a");
    expect(withBase("//cdn.example/a", "/osbase-cms")).toBe("//cdn.example/a");
    expect(withBase("#top", "/osbase-cms")).toBe("#top");
  });

  it("builds absolute URLs under the site's URL", () => {
    expect(siteRoot("https://knifflig.github.io/osbase-cms").toString()).toBe(
      "https://knifflig.github.io/osbase-cms/",
    );
    expect(siteRoot("https://example.org").toString()).toBe("https://example.org/");
    expect(absoluteUrl("/en/a/", "https://knifflig.github.io/osbase-cms")).toBe(
      "https://knifflig.github.io/osbase-cms/en/a/",
    );
    expect(absoluteUrl("/en/a/", "https://example.org")).toBe("https://example.org/en/a/");
  });
});
