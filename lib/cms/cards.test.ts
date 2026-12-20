import { describe, expect, it } from "vitest";
import { cardsFor, linkedEntries } from "./cards";
import { fixtureSource } from "./fixture";

// Against the demo snapshot (the tests' CMS source).
const entry = async (path: string) => {
  const [e] = (await fixtureSource("e2e/fixtures/cms/demo.json").entries({ lang: "en" })).filter(
    (x) => x.path === path,
  );
  return e;
};

describe("cardsFor", () => {
  it("takes the cover, else the banner, with its alt text and size", async () => {
    const [withCover, withBanner] = [await entry("/en/posts/postgres-basics"), await entry("/en/guide")];
    const [post, page] = await cardsFor([withCover, withBanner]);
    expect(post.image?.key).toBe(withCover.cover);
    expect(post.imageAlt).toBe("SQL");
    expect(post.image?.width).toBeGreaterThan(0);
    expect(page.image?.key).toBe(withBanner.banner);
    expect(page.imageAlt).toBe("Supabase CMS banner");
  });

  it("names the post above a chapter, and the first category", async () => {
    const [chapter, start] = await cardsFor([
      await entry("/en/posts/postgres-basics/tables"),
      await entry("/en/posts/postgres-basics"),
    ]);
    expect(chapter.postTitle).toBe("Postgres basics");
    expect(start.postTitle).toBeNull();
    const [post] = await cardsFor([await entry("/en/posts/renamed-post")]);
    expect(post.category).toEqual({ title: "Databases", path: "/en/categories/engineering/databases" });
    expect(post.image).toBeUndefined();
    expect(post.imageAlt).toBe("");
  });
});

describe("linkedEntries", () => {
  it("gives a post's authors with their entry's picture and description", async () => {
    const authors = await linkedEntries(await entry("/en/posts/postgres-basics/queries"), "authors");
    expect(authors.map((a) => a.path)).toEqual(["/en/authors/ada-lovelace", "/en/authors/grace-hopper"]);
    const ada = await entry("/en/authors/ada-lovelace");
    expect(authors[0].image?.key).toBe(ada.cover);
    expect(authors[0].description).toBe(ada.description);
    expect(await linkedEntries(await entry("/en/posts/renamed-post"), "no-such-property")).toEqual([]);
  });
});
