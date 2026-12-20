import { expect, test } from "@playwright/test";
import { borrowedHomes, defaultLocale, home, homeLocales } from "./routes";

test("/ leads to the default language", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp(`${home(defaultLocale)}$`));
});

for (const locale of homeLocales) {
  test(`${home(locale)} is in ${locale}`, async ({ page }) => {
    await page.goto(home(locale));
    const html = page.locator("html");
    await expect(html).toHaveAttribute("lang", locale);
    await expect(html).toHaveAttribute("dir", /^(ltr|rtl)$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`${home(locale)}$`),
    );
  });
}

for (const { locale, to } of borrowedHomes) {
  test(`${home(locale)} has no home page of its own and leads to ${to}`, async ({ page }) => {
    await page.goto(home(locale));
    await expect(page).toHaveURL(new RegExp(`${to}$`));
  });
}

test("an unknown language is a 404", async ({ page }) => {
  for (const path of ["/xx/", "/no-such-page/"]) expect((await page.goto(path))?.status()).toBe(404);
});

test("an unknown address inside a language is a 404", async ({ page }) => {
  const path = `${home()}no-such-page/`;
  const response = await page.goto(path);
  // Server mode streams a page that is not prerendered: when the CMS answer is not cached yet, the
  // response has started with 200 before the page knows it does not exist. Next.js then marks it
  // noindex (a "soft 404", Next.js docs: loading.js, Status codes); the next request is a real 404.
  if (process.env.SITE_MODE === "server" && response?.status() === 200) {
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
    expect((await page.goto(path))?.status()).toBe(404);
  } else {
    expect(response?.status()).toBe(404);
  }
});

test("right-to-left languages get dir=rtl", async ({ page }) => {
  const rtl = homeLocales.find((l) => ["ar", "he", "fa", "ur"].includes(l.split("-")[0]));
  test.skip(!rtl, "no right-to-left language in the CMS");
  await page.goto(home(rtl));
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});
