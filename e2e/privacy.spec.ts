import { expect, test } from "@playwright/test";
import { home, mediaBase, pages } from "./routes";

// Default build: nothing on the device, nothing sent to other hosts than the site's own media function
// (CMS images; lib/media/media-base.ts).
// With E2E_ANALYTICS=1 the build has a provider whose consent is required (checks.sh and CI build it with
// NEXT_PUBLIC_ANALYTICS_PROVIDER=umami and a script on analytics.invalid): nothing loads before Accept.
const analytics = process.env.E2E_ANALYTICS === "1";
const tracker = "https://analytics.invalid/script.js";

test.describe("default build", () => {
  test.skip(analytics, "build with analytics");

  for (const path of pages) {
    test(`${path} stores nothing and talks only to its own origin`, async ({ page, context, baseURL }) => {
      const foreign: string[] = [];
      page.on("request", (r) => {
        const url = new URL(r.url());
        if (["data:", "blob:"].includes(url.protocol) || url.origin === new URL(baseURL!).origin) return;
        if (mediaBase && r.url().startsWith(`${mediaBase}/`)) return;
        foreign.push(r.url());
      });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(foreign).toEqual([]);
      expect(await context.cookies()).toEqual([]);
      expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
      await expect(page.locator("#consent-texts")).toHaveCount(0);
    });
  }
});

test.describe("with analytics that needs consent", () => {
  test.skip(!analytics, "default build");

  test("nothing loads before consent; accept and reject weigh the same", async ({ page }) => {
    const loaded: string[] = [];
    await page.route("https://analytics.invalid/**", (route) => {
      loaded.push(route.request().url());
      return route.fulfill({ contentType: "text/javascript", body: "window.__tracked = true;" });
    });
    await page.goto(home());
    const accept = page.getByRole("button", { name: /^(accept|akzeptieren)$/i });
    const reject = page.getByRole("button", { name: /^(reject|ablehnen)$/i });
    await expect(accept).toBeVisible();
    expect(loaded).toEqual([]);

    const [a, r] = [await accept.boundingBox(), await reject.boundingBox()];
    expect(Math.round(a!.height)).toBe(Math.round(r!.height));
    const style = (b: typeof accept) => b.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await style(accept)).toBe(await style(reject));

    await accept.click();
    await expect.poll(() => loaded).toEqual([tracker]);
  });

  test("rejecting keeps the tracker away, and the footer reopens the choice", async ({ page }) => {
    const loaded: string[] = [];
    await page.route("https://analytics.invalid/**", (route) => {
      loaded.push(route.request().url());
      return route.fulfill({ contentType: "text/javascript", body: "" });
    });
    await page.goto(home());
    await page.getByRole("button", { name: /^(reject|ablehnen)$/i }).click();
    await page.reload();
    await page.waitForLoadState("networkidle");
    expect(loaded).toEqual([]);
    await page
      .getByRole("contentinfo")
      .getByRole("button", { name: /privacy settings|datenschutz/i })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
});
