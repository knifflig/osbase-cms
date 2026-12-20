import { describe, expect, it } from "vitest";
import { parseSiteLanguages } from "./site-languages";

describe("parseSiteLanguages", () => {
  it("defaults to English", () => {
    expect(parseSiteLanguages()).toEqual({ defaultLocale: "en", locales: ["en"] });
  });

  it("takes the first listed language as default and keeps the order", () => {
    expect(parseSiteLanguages("de, en ,fr")).toEqual({ defaultLocale: "de", locales: ["de", "en", "fr"] });
  });

  it("puts an explicit default first, even when it is not listed", () => {
    expect(parseSiteLanguages("en,de", "fr")).toEqual({ defaultLocale: "fr", locales: ["fr", "en", "de"] });
    expect(parseSiteLanguages("en,de", "de").locales).toEqual(["de", "en"]);
  });

  it("keeps tags as the CMS writes them and drops duplicates", () => {
    expect(parseSiteLanguages("pt-br,en,en").locales).toEqual(["pt-br", "en"]);
  });

  it("rejects what is not a language tag", () => {
    expect(() => parseSiteLanguages("en,not a tag")).toThrow(/not a language tag/);
  });
});
