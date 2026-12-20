import { expect, test } from "@playwright/test";
import {
  cmsPaths,
  entries,
  home,
  homeLocales,
  imageKeys,
  locales,
  mediaBase,
  menus,
  redirects,
  sites,
  url,
} from "./routes";

test("the snapshot has addresses in the site's languages", () => {
  expect(cmsPaths.filter((p) => locales.includes(p.lang)).length).toBeGreaterThan(0);
});

// Every address of the CMS in a language the site serves (cms_site) renders, in both site modes, from the
// snapshot the build used. An entry in another language has no page.
for (const p of cmsPaths.filter((p) => locales.includes(p.lang))) {
  test(`${p.url} renders (${p.kind})`, async ({ page }) => {
    const response = await page.goto(p.url);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}

for (const r of redirects.filter((r) => locales.includes(r.from_path.split("/")[1]))) {
  test(`${r.from_path} redirects to ${r.to_path}`, async ({ page }) => {
    await page.goto(url(r.from_path));
    await expect(page).toHaveURL(new RegExp(`${url(r.to_path)}$`));
  });
}

test("a language whose reader may read no home page still has one", async ({ page }) => {
  const missing = homeLocales.filter((l) => !cmsPaths.some((p) => p.path === `/${l}`));
  test.skip(!missing.length, "every language has a home page or borrows one");
  for (const l of missing) {
    expect((await page.goto(home(l)))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("an entry links its translations in the head and in the language switcher", async ({ page }) => {
  // an entry and a translation, both in languages the site serves
  const served = (lang: string) => locales.includes(lang);
  const entry = entries.find(
    (e) => served(e.lang) && Object.keys(e.translations ?? {}).some((lang) => served(lang)),
  );
  test.skip(!entry, "no translated entry in the site's languages");
  const [lang, other] = Object.entries(entry!.translations!).find(([lang]) => served(lang))!;
  await page.goto(url(entry!.path));
  await expect(page.locator(`link[rel="alternate"][hreflang="${lang}"]`)).toHaveAttribute(
    "href",
    new RegExp(`${url(other)}$`),
  );
  const switcher = page.getByRole("banner").getByRole("navigation", { name: /language|sprache/i });
  await switcher.locator(`a[hreflang="${lang}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${url(other)}$`));
});

test("the main menu comes from the CMS", async ({ page }) => {
  await page.goto(home());
  const nav = page.getByRole("banner").getByRole("navigation", { name: /main|hauptmenü/i });
  await expect(nav.getByRole("link").first()).toBeVisible();
});

test("CMS images come from the media function, with their size and a width per srcset entry", async ({
  page,
}) => {
  const entry = entries.find((e) => e.cover && imageKeys.has(e.cover));
  test.skip(!entry || !mediaBase, "no image, or no media function configured");
  // against the live CMS the function answers itself; for the snapshot a fixture image stands in
  if (process.env.E2E_EXPECT_STATE !== "ok")
    await page.route(`${mediaBase}/**`, (route) =>
      route.fulfill({ path: "e2e/fixtures/media/sample.png", contentType: "image/png" }),
    );
  await page.goto(url(entry!.path));
  const image = page.locator(`main img[src^="${mediaBase}/"]`).first();
  await expect(image).toHaveAttribute("width", /^\d+$/);
  await expect(image).toHaveAttribute("height", /^\d+$/);
  await expect(image).toHaveAttribute("srcset", /[?&]w=640 /);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("a menu item that leads to another language says so", async ({ page }) => {
  const item = menus.find((m) => m.menu === "header" && m.path && m.target_lang && m.target_lang !== m.lang);
  test.skip(!item, "no such menu item");
  // a page in the menu's language shows that menu
  const at = cmsPaths.find((p) => p.lang === item!.lang);
  test.skip(!at, "no page in the menu's language");
  await page.goto(at!.url);
  const nav = page.getByRole("banner").getByRole("navigation", { name: /main|hauptmenü/i });
  await expect(nav.locator(`a[href="${url(item!.path!)}"]`).first()).toHaveAttribute(
    "hreflang",
    item!.target_lang!,
  );
});

for (const site of sites) {
  test(`${site.lang}: the favicon and the header's logo come from the CMS`, async ({ page }) => {
    // a language that borrows another's home redirects there: read one of its own pages instead
    const at = homeLocales.includes(site.lang)
      ? home(site.lang)
      : cmsPaths.find((p) => p.lang === site.lang)?.url;
    test.skip(!at, "no page in this language");
    await page.goto(at!);
    const icon = await page.locator('link[rel="icon"]').first().getAttribute("href");
    // an emoji or a Lucide name is drawn as SVG; nothing set: the site's own favicon.ico
    if (!site.favicon) expect(icon).toBe("/favicon.ico");
    else if (/^https?:/.test(site.favicon)) expect(icon).toBe(site.favicon);
    // a file in the CMS's media is served through the media address
    else if (site.favicon.includes("/")) expect(icon).toContain(site.favicon);
    else expect(icon).toMatch(/^data:image\/svg\+xml,/);
    const link = page
      .getByRole("banner")
      .locator(`a[href="${home(site.lang)}"]`)
      .first();
    if (!site.logo) return expect(link.locator("img")).toHaveCount(0);
    await expect(link.locator("img")).toBeVisible();
    // a wordmark names the site through its alternative text, without the title beside it
    if (site.logo_wordmark) await expect(link).toHaveAccessibleName(site.logo_alt ?? site.title ?? "");
    else await expect(link).toHaveAccessibleName(site.title ?? "");
  });
}
