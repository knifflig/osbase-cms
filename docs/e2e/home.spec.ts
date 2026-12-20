import { expect, test } from "@playwright/test";
import { home } from "./routes";

test("the home page shows the site's title and a heading", async ({ page }) => {
  await page.goto(home());
  await expect(page.getByRole("banner").getByRole("link").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the dev flag decides the footer's status link; the header has the CMS menu only", async ({ page }) => {
  await page.goto(home());
  const link = page.getByRole("contentinfo").getByRole("link", { name: /^status$/i });
  if (process.env.FLAG_DEV === "true") await expect(link).toHaveAttribute("href", "/status/");
  else await expect(link).toHaveCount(0);
  await expect(page.getByRole("banner").locator('a[href="/status/"]')).toHaveCount(0);
});

test("/status/ reports the Supabase connection", async ({ page }) => {
  await page.goto("/status/");
  const connection = page.locator("section[data-state]");
  // the same state the build (static) or the request (server) saw; a fixture build has no Supabase
  await expect(connection).toHaveAttribute("data-state", process.env.E2E_EXPECT_STATE ?? /.+/);
});
