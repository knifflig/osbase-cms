import { describe, expect, it } from "vitest";
import { alternates } from "./alternates";
import { shownUpdate } from "./dates";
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

describe("shownUpdate", () => {
  it("shows an update on a later day than the publish date", () => {
    expect(shownUpdate({ date: "2026-01-01T09:00:00Z", updated: "2026-01-03T08:00:00Z" })).toBe("2026-01-03T08:00:00Z");
  });

  it("hides an update on the publish day or before it (the CMS sets updated on every note)", () => {
    expect(shownUpdate({ date: "2026-01-01T09:00:00Z", updated: "2026-01-01T18:00:00Z" })).toBeNull();
    expect(shownUpdate({ date: "2026-02-01T09:00:00Z", updated: "2026-01-20T18:00:00Z" })).toBeNull();
    expect(shownUpdate({ date: "2026-01-01T09:00:00Z", updated: null })).toBeNull();
  });

  it("shows the update of a note without a publish date", () => {
    expect(shownUpdate({ date: null, updated: "2026-01-03T08:00:00Z" })).toBe("2026-01-03T08:00:00Z");
  });
});
