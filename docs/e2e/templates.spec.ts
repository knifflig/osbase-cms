import { expect, type Page, test } from "@playwright/test";
import { cmsPaths, defaultLocale, entries, home, menus, url } from "./routes";

// The page templates and their components (components/site/): the header's menu panels, the footer, a
// post's contents and "Keep reading", a book's sidebar, the overview's category tabs and "Show more", and
// the copy button of code blocks. Each test finds its page in the snapshot and skips when there is none.

const inLang = entries.filter((e) => e.lang === defaultLocale);
const isBook = (post: string) => entries.some((e) => e.post === post && e.depth > 0);
/** Posts of one page (not a book or a series). */
const singlePosts = inLang.filter((e) => e.area === "content" && e.post === e.path && !isBook(e.path));
/** Pages of multipage posts, below the start page. */
const bookPages = inLang.filter((e) => e.area === "content" && e.post && e.depth > 0);
const overview = cmsPaths.find(
  (p) => p.kind === "listing" && p.area === "content" && p.lang === defaultLocale,
);

/** The first of `paths` whose page has `locator`, opened; null when none has. */
async function firstWith(page: Page, paths: string[], locator: (page: Page) => ReturnType<Page["locator"]>) {
  for (const path of paths) {
    await page.goto(url(path));
    if (await locator(page).count()) return path;
  }
  return null;
}

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("a menu item with children opens its panel from the keyboard and closes on Escape", async ({
    page,
  }) => {
    await page.goto(home());
    const nav = page.getByRole("banner").getByRole("navigation", { name: /main|hauptmenü/i });
    const trigger = nav.getByRole("button").first();
    test.skip(!(await trigger.count()), "no main menu item has children");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    // the panel lists the item itself first, then its children
    const label = (await trigger.innerText()).trim();
    await expect(
      page.locator('[data-slot="navigation-menu-content"]').getByRole("link", { name: label, exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();
  });

  test("an open menu panel stays under its item while the page scrolls", async ({ page }) => {
    await page.goto(home());
    const trigger = page
      .getByRole("banner")
      .getByRole("navigation", { name: /main|hauptmenü/i })
      .getByRole("button")
      .first();
    test.skip(!(await trigger.count()), "no main menu item has children");
    await page.evaluate(() => (document.body.style.minHeight = "300vh"));
    await trigger.click();
    const panel = page.locator('[data-slot="navigation-menu-content"]');
    await expect(panel).toBeVisible();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    const top = async () => (await panel.boundingBox())!.y;
    const before = await top();
    await page.mouse.wheel(0, 400);
    await page.waitForFunction(() => window.scrollY > 0);
    // read at once: a panel that follows the page would still be moving
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
  });

  test("a post lists its sections, and each entry leads to its heading", async ({ page }) => {
    const contents = (p: Page) => p.getByRole("navigation", { name: /on this page|auf dieser seite/i });
    const path = await firstWith(
      page,
      [...singlePosts, ...bookPages].map((e) => e.path),
      contents,
    );
    test.skip(!path, "no post with sections");
    const links = await contents(page).getByRole("link").all();
    for (const link of links) {
      const id = decodeURIComponent((await link.getAttribute("href"))!.slice(1));
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    await links.at(-1)!.click();
    await expect(page).toHaveURL(/#.+$/);
    await expect(contents(page).locator('[aria-current="true"]')).toHaveCount(1);
  });

  test("a book page shows the book's contents with this page marked, breadcrumbs and a pager", async ({
    page,
  }) => {
    const entry = bookPages[0];
    test.skip(!entry, "no multipage post");
    await page.goto(url(entry.path));
    const sidebar = page.getByRole("navigation", { name: /^(contents|inhalt)$/i });
    await expect(sidebar).toBeVisible();
    await expect(sidebar.locator('[aria-current="page"]')).toHaveAttribute("href", url(entry.path));
    await expect(
      page
        .getByRole("navigation", { name: /breadcrumbs|brotkrümel/i })
        .locator(`a[href="${url(entry.post!)}"]`),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: /pages of this post|seiten dieses beitrags/i }),
    ).toBeVisible();
  });
});

test.describe("on a wide screen, from page to page", () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  const titleBox = (p: Page) => p.locator("main h1").first().boundingBox();
  /** The bottom of the description's space: where the body begins. */
  const headerEnd = async (p: Page) => {
    const box = (await p.locator('main [data-slot="description"]').first().boundingBox())!;
    return box.y + box.height;
  };

  test("every page's title starts at the same place, overviews too; the home's starts under the logo", async ({
    page,
  }) => {
    // the home page opens with the brand's hero (components/site/home-hero.tsx), flush with the header's logo
    await page.goto(home());
    const logo = (await page.getByRole("banner").getByRole("link").first().boundingBox())!;
    expect(Math.round((await titleBox(page))!.x)).toBe(Math.round(logo.x));
    const paths = [
      overview?.url,
      singlePosts[0] && url(singlePosts[0].path),
      inLang.filter((e) => e.area === "page")[1] && url(inLang.filter((e) => e.area === "page")[1].path),
    ].filter(Boolean) as string[];
    const xs = [];
    for (const path of paths) {
      await page.goto(path);
      xs.push(Math.round((await titleBox(page))!.x));
    }
    expect(new Set(xs).size, paths.join(" ")).toBe(1);
  });

  test("the body starts at the same height on every post and page, however long the title and description", async ({
    page,
  }) => {
    const pages = inLang.filter((e) => e.area === "page" && url(e.path) !== home());
    let compared = 0;
    for (const group of [singlePosts, pages]) {
      const ends = new Map<string, number>();
      for (const entry of group.slice(0, 4)) {
        await page.goto(url(entry.path));
        ends.set(
          `${entry.path} ${entry.title.length}/${entry.description?.length ?? 0}`,
          Math.round(await headerEnd(page)),
        );
      }
      if (ends.size < 2) continue;
      compared++;
      expect(new Set(ends.values()).size, JSON.stringify([...ends])).toBe(1);
    }
    test.skip(!compared, "no two posts or pages to compare");
  });

  test("a description keeps its box: longer text shrinks into three rows at most", async ({ page }) => {
    const about = inLang.find((e) => e.area === "page" && e.description && url(e.path) !== home());
    test.skip(!about, "no page with a description");
    await page.goto(url(about!.path));
    const box = page.locator('main [data-slot="description"]').first();
    const before = (await box.boundingBox())!;
    for (const n of [60, 200, 600]) {
      const rows = await box.locator("p").evaluate((p, n) => {
        p.textContent = "word ".repeat(n / 5);
        p.style.setProperty("--chars", String(n));
        const style = getComputedStyle(p);
        return p.getBoundingClientRect().height / parseFloat(style.lineHeight);
      }, n);
      const after = (await box.boundingBox())!;
      expect(after.height, `${n} characters`).toBeCloseTo(before.height, 0);
      // the box holds at most three rows of the shrunk text
      expect(rows, `${n} characters`).toBeLessThanOrEqual(3.05);
    }
  });

  test("the header's item stays marked on every page of its section", async ({ page }) => {
    const item = menus.find(
      (m) => m.menu === "header" && m.lang === defaultLocale && m.depth === 0 && m.path === overview?.path,
    );
    const post = singlePosts.find((e) => overview && e.path.startsWith(`${overview.path}/`));
    test.skip(!item || !post, "no header item for the overview, or no post below it");
    await page.goto(url(post!.path));
    const nav = page.getByRole("banner").getByRole("navigation", { name: /main|hauptmenü/i });
    await expect(nav.locator(`a[href="${url(item!.path!)}"]`).first()).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(nav.locator("[data-here]")).toHaveCount(1);
  });
});

test.describe("on a 16:9 screen", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  const contents = (p: Page) =>
    p.getByRole("navigation", { name: /on this page|auf dieser seite/i }).locator("visible=true");

  test("“On this page” starts in the upper part of the screen, on posts and pages", async ({ page }) => {
    const pages = inLang.filter((e) => e.area === "page").map((e) => e.path);
    for (const group of [singlePosts.map((e) => e.path), pages]) {
      const path = await firstWith(page, group, contents);
      if (!path) continue;
      const box = await contents(page).first().boundingBox();
      expect(box!.y, path).toBeLessThanOrEqual(1080 * 0.4);
    }
  });

  test("a single post on the overview is one card of a three-column grid", async ({ page }) => {
    test.skip(!overview, "no content overview");
    await page.goto(overview!.url);
    const [card, grid] = await page
      .locator("main article")
      .first()
      .evaluate((el) => {
        let g = el.parentElement!;
        while (getComputedStyle(g).display !== "grid") g = g.parentElement!;
        return [el.getBoundingClientRect().width, g.getBoundingClientRect().width];
      });
    expect(card).toBeLessThanOrEqual(grid / 3 + 1);
  });
});

test("the footer is one quiet bar with the template's link", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(home());
  const footer = page.getByRole("contentinfo");
  expect((await footer.boundingBox())!.height).toBeLessThanOrEqual(120);
  await expect(footer).not.toContainText(/elsewhere|anderswo/i);
  const star = footer.locator('a[href="https://github.com/knifflig/obase-cms-starter"]');
  if (process.env.FLAG_TEMPLATE_LINK === "false") await expect(star).toHaveCount(0);
  else await expect(star).toHaveAccessibleName(/star.*obase-cms-starter/i);
  // the site's links elsewhere are icons named by their host; a GitHub one only without the star button
  const others = footer.locator('a[href^="http"]:not([href*="knifflig/obase-cms-starter"]):not(nav a)');
  for (const link of await others.all()) await expect(link).toHaveAccessibleName(/^[a-z0-9.-]+\.[a-z]+$/);
  if (process.env.FLAG_TEMPLATE_LINK !== "false")
    await expect(others.and(footer.locator('a[href*="github.com"]'))).toHaveCount(0);
});

test("the footer links the home page (its claim) and the footer menu", async ({ page }) => {
  await page.goto(home());
  const footer = page.getByRole("contentinfo");
  await expect(footer.locator(`a[href="${home()}"]`).first()).toBeVisible();
  const items = menus.filter((m) => m.menu === "footer" && m.lang === defaultLocale && m.path);
  test.skip(!items.length, "no footer menu");
  const nav = footer.getByRole("navigation", { name: /footer|fußzeile/i });
  for (const item of items) await expect(nav.locator(`a[href="${url(item.path!)}"]`).first()).toBeVisible();
});

test("a menu item that leads to another site opens a new tab, shows an arrow and says so", async ({
  page,
}) => {
  const items = menus.filter((m) => m.lang === defaultLocale && m.url);
  test.skip(!items.length, "no menu item with a URL");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(home());
  for (const item of items) {
    const where = item.menu === "footer" ? page.getByRole("contentinfo") : page.getByRole("banner");
    const link = where.locator(`a[href="${item.url}"]`).first();
    // sub-items sit in a closed panel; a header that runs out of room moves its items into the menu button
    if (item.menu !== "footer" && (item.depth > 0 || !(await link.isVisible()))) continue;
    await expect(link).toBeVisible();
    await expect(link.locator("svg")).toBeVisible();
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(link).toHaveAccessibleName(new RegExp(`^${RegExp.escape(item.label)}\\s*\\(.+\\)$`));
  }
});

test("a post ends with other posts to keep reading, never itself", async ({ page }) => {
  const keepReading = (p: Page) => p.getByRole("region", { name: /keep reading|weiterlesen/i });
  const path = await firstWith(
    page,
    singlePosts.map((e) => e.path),
    keepReading,
  );
  test.skip(!path, "no post with related posts");
  const links = keepReading(page).getByRole("link");
  await expect(links.first()).toBeVisible();
  await expect(keepReading(page).locator(`a[href="${url(path!)}"]`)).toHaveCount(0);
});

test("the overview's category tabs are pages, and the current one is marked", async ({ page }) => {
  test.skip(!overview, "no content overview");
  await page.goto(overview!.url);
  const tabs = page.getByRole("navigation", { name: /categories|kategorien/i });
  test.skip(!(await tabs.count()), "no post has a category");
  await expect(tabs.locator('[aria-current="page"]')).toHaveAttribute("href", overview!.url);
  const category = tabs.getByRole("link").nth(1);
  const href = (await category.getAttribute("href"))!;
  const before = (await tabs.boundingBox())!;
  await category.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  const after = page.getByRole("navigation", { name: /categories|kategorien/i });
  await expect(after.locator('[aria-current="page"]')).toHaveAttribute("href", href);
  // whatever the two titles and descriptions, the tabs stay where they were
  expect(Math.abs((await after.boundingBox())!.y - before.y)).toBeLessThanOrEqual(1);
});

test("Show more reveals the next posts and moves focus to the first of them", async ({ page }) => {
  test.skip(!overview, "no content overview");
  await page.goto(overview!.url);
  const button = page.getByRole("button", { name: /show more|mehr anzeigen/i });
  test.skip(!(await button.count()), "too few posts for a second page");
  const hidden = page.locator("li[data-more]");
  const before = await hidden.count();
  await button.click();
  await expect.poll(() => hidden.count()).toBeLessThan(before);
  await expect(page.locator("li:focus")).toHaveCount(1);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the overview shows every post and no Show more button", async ({ page }) => {
    test.skip(!overview, "no content overview");
    await page.goto(overview!.url);
    await expect(page.getByRole("button", { name: /show more|mehr anzeigen/i })).toBeHidden();
    for (const item of await page.locator("main li[data-more]").all()) await expect(item).toBeVisible();
  });
});

test("a code block's button copies its text and says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const copy = (p: Page) => p.getByRole("button", { name: /copy code|code kopieren/i });
  const path = await firstWith(
    page,
    inLang.filter((e) => e.area === "content").map((e) => e.path),
    copy,
  );
  test.skip(!path, "no code block");
  const block = page.locator("main pre").first();
  await block.hover();
  await copy(page).first().click();
  await expect(page.getByRole("button", { name: /copied|kopiert/i }).first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await block.innerText());
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("a book page's title starts at the same height as a page's or a post's", async ({ page }) => {
    const other = singlePosts[0] ?? inLang.find((e) => e.area === "page");
    test.skip(!bookPages.length || !other, "no book page, or nothing to compare it with");
    const top = async (path: string) => {
      await page.goto(url(path));
      return Math.round((await page.locator("main h1").first().boundingBox())!.y);
    };
    const book = bookPages[0];
    expect(await top(book.path)).toBe(await top(other!.path));
    expect(await top(book.post!)).toBe(await top(other!.path));
  });

  test("the menu sheet marks the current page", async ({ page }) => {
    const item = menus.find((m) => m.menu === "header" && m.lang === defaultLocale && m.path);
    test.skip(!item, "no main menu item with a page");
    await page.goto(url(item!.path!));
    await page.getByRole("button", { name: /open menu|menü öffnen/i }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.locator('[aria-current="page"]').first()).toHaveAttribute("href", url(item!.path!));
  });
});
