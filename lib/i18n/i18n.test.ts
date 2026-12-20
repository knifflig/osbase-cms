import { describe, expect, it } from "vitest";
import { alternates } from "./alternates";
import { textDirection } from "./direction";
import { languageName } from "./names";

describe("textDirection", () => {
  it("knows right-to-left scripts", () => {
    for (const l of ["ar", "he", "fa", "ur", "ar-EG"]) expect(textDirection(l)).toBe("rtl");
  });

  it("is left-to-right otherwise", () => {
    for (const l of ["en", "de", "pt-BR", "ja"]) expect(textDirection(l)).toBe("ltr");
  });
});

describe("languageName", () => {
  it("names a language in itself, capitalized", () => {
    expect(languageName("de")).toBe("Deutsch");
    expect(languageName("en")).toBe("English");
    expect(languageName("fr")).toBe("Français");
  });
});

describe("alternates", () => {
  it("links every translation, with x-default on the default language's version", () => {
    const a = alternates("/de/a", "de", { en: "/en/a" });
    expect(a).toEqual({
      canonical: "/de/a/",
      languages: { en: "/en/a/", de: "/de/a/", "x-default": "/en/a/" },
    });
  });

  it("takes the CMS's canonical address, and has no x-default without the default language", () => {
    expect(alternates("/de/b", "de", null, "https://x.example/b")).toEqual({
      canonical: "https://x.example/b",
      languages: { de: "/de/b/" },
    });
  });
});
