import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { home, pages } from "./routes";

// Every page, on a phone and a wide screen, light and dark, against WCAG 2.0, 2.1 and 2.2 A and AA; also
// with the mobile menu sheet and a header menu panel open. No violation is allowed. AAA goals (PRODUCT.md)
// are checked by hand with the verify-ui skill; axe's AAA rules are not stable.
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const schemes = ["light", "dark"] as const;

// Base UI's focus guards (invisible spans beside an open popup that hand focus into and out of it) are
// aria-hidden and focusable on purpose; axe's aria-hidden-focus rule cannot tell, so they are left out.
async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(tags)
    .exclude("[data-base-ui-focus-guard]")
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
}

for (const [device, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["wide", { width: 1280, height: 900 }],
] as const) {
  test.describe(`${device} (${viewport.width} px)`, () => {
    test.use({ viewport });
    for (const path of pages) {
      for (const colorScheme of schemes) {
        test(`${path} has no WCAG A/AA violations (${colorScheme})`, async ({ page }) => {
          await page.emulateMedia({ colorScheme });
          await page.goto(path);
          await expectNoViolations(page);
        });
      }
    }
  });
}

for (const colorScheme of schemes) {
  test.describe(`open menus (${colorScheme})`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ colorScheme }));

    test("the mobile menu sheet has no WCAG A/AA violations", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(home());
      await page.getByRole("button", { name: /open menu|menü öffnen/i }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
      await expectNoViolations(page);
    });

    test("an open header menu panel has no WCAG A/AA violations", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(home());
      const trigger = page
        .getByRole("banner")
        .getByRole("navigation", { name: /main|hauptmenü/i })
        .getByRole("button")
        .first();
      // the demo snapshot's menu has a submenu; another CMS may have none
      if (!process.env.CMS_FIXTURE) await expect(trigger).toBeVisible();
      else test.skip(!(await trigger.count()), "no main menu item has children");
      await trigger.click();
      await expect(page.locator('[data-slot="navigation-menu-content"]')).toBeVisible();
      // contrast is measured once the panel has faded in
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
      await expectNoViolations(page);
    });
  });
}

// One focus style (app/globals.css): every stop in the keyboard order shows the solid 2px outline in the
// focus colour, 2px off the element, shadcn/ui's buttons and inputs included, and no half-transparent ring.
for (const [device, width] of [
  ["phone", 375],
  ["wide", 1280],
] as const) {
  test(`each keyboard stop on the home page shows the one focus outline (${device})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(home());
    // --focus as the browser resolves it (a light-dark() pair), from a probe element
    const focus = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement("div"));
      probe.style.outlineColor = "var(--focus)";
      const color = getComputedStyle(probe).outlineColor;
      probe.remove();
      return color;
    });
    let stops = 0;
    for (; stops < 40; stops++) {
      await page.keyboard.press("Tab");
      // shadcn's transition-all animates the outline in: read it once settled
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
      const style = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const s = getComputedStyle(el);
        return {
          what: `${el.tagName.toLowerCase()} ${el.textContent?.trim().slice(0, 30) || el.getAttribute("aria-label")}`,
          outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineOffset} ${s.outlineColor}`,
          // any shadow left that is not transparent
          ring: s.boxShadow.replaceAll("rgba(0, 0, 0, 0)", ""),
        };
      });
      if (!style) break;
      expect(style.outline, style.what).toBe(`solid 2px 2px ${focus}`);
      expect(style.ring, style.what).not.toMatch(/rgba?\(|oklch\(|oklab\(/);
    }
    // the skip link, the header and the page's links at least
    expect(stops).toBeGreaterThan(5);
  });
}
