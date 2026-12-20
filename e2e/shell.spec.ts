import { expect, type Page, test } from "@playwright/test";
import { home, homeLocales, locales, pages } from "./routes";

test("the skip link is the first stop and jumps to the content", async ({ page }) => {
  await page.goto(home());
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: /skip to content|zum inhalt/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#content$/);
});

const languageSwitcher = (page: Page) =>
  page
    .getByRole("banner")
    .getByRole("navigation", { name: /language|sprache/i })
    .first();

test("the language switcher marks this page and links only pages in their own language", async ({ page }) => {
  test.skip(locales.length < 2, "one language only");
  const from = homeLocales[0];
  await page.goto(home(from));
  const links = await languageSwitcher(page).getByRole("link").all();
  test.skip(!links.length, "hidden: no other language has a page to offer here");
  expect(links.length).toBeGreaterThanOrEqual(2);
  await expect(languageSwitcher(page).locator('[aria-current="page"]')).toHaveAttribute("href", home(from));
  for (const link of links) {
    const lang = await link.getAttribute("lang");
    expect(await link.getAttribute("href")).toMatch(new RegExp(`^/${lang}/`));
  }
});

test("the language switcher leads to the other language's home page", async ({ page }) => {
  const [from, to] = homeLocales;
  test.skip(!to, "fewer than two languages with a home page of their own");
  await page.goto(home(from));
  await languageSwitcher(page).locator(`a[lang="${to}"]`).click();
  await expect(page).toHaveURL(new RegExp(`${home(to)}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", to);
});

test("the colour scheme follows the system until the visitor chooses, and the choice is kept", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(home("en"));
  const html = page.locator("html");
  // next-themes sets the system's side; nothing is stored before a choice
  await expect(html).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
  const toggle = page.getByRole("banner").getByRole("button", { name: "Switch to light mode" });
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("banner").getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
  // the choice is the one thing stored
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ theme: "light" });
  expect(await page.context().cookies()).toEqual([]);
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the menu opens the navigation in a sheet and closes after a link", async ({ page }) => {
    await page.goto(home("en"));
    await page.getByRole("button", { name: "Open menu" }).click();
    const sheet = page.getByRole("dialog", { name: "Menu" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("navigation", { name: "Main" })).toBeVisible();
    await sheet.getByRole("navigation", { name: "Main" }).getByRole("link").first().click();
    await expect(sheet).toBeHidden();
  });
});

for (const width of [375, 768, 1024, 1280]) {
  test(`no page scrolls sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of pages) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width} px`).toBeLessThanOrEqual(0);
    }
  });
}

test.describe("a main menu wider than the header bar", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  const bar = (page: Page) => page.getByRole("banner");
  const menuButton = (page: Page) => bar(page).getByRole("button", { name: /open menu|menü öffnen/i });

  test("fits: the menu sits in the bar and there is no menu button", async ({ page }) => {
    // the demo snapshot's menu fits at 1280 px; another CMS's may not
    test.skip(!!process.env.CMS_FIXTURE, "not the demo content");
    await page.goto(home());
    await expect(bar(page).getByRole("navigation", { name: /main|hauptmenü/i })).toBeVisible();
    await expect(menuButton(page)).toBeHidden();
  });

  test("does not fit: the bar shows the menu button, and the page does not scroll sideways", async ({
    page,
  }) => {
    await page.goto(home());
    // a much larger text size in the header stands in for a long CMS menu
    await page.addStyleTag({ content: "header nav :is(a, button) { font-size: 5rem; }" });
    await expect(menuButton(page)).toBeVisible();
    await expect(bar(page).getByRole("navigation", { name: /main|hauptmenü/i })).toBeHidden();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await menuButton(page).click();
    await expect(page.getByRole("dialog").getByRole("navigation", { name: /main|hauptmenü/i })).toBeVisible();
  });
});
