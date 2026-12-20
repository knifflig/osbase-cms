import { expect, test } from "@playwright/test";

test("status reports the mode and the connection in detail", async ({ page }) => {
  await page.goto("/status/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const connection = page.locator("section[data-state]");
  await expect(connection.locator("dd").first()).toHaveText(
    process.env.SITE_MODE === "server" ? "server" : "static",
  );
});

test("server-only routes exist in server mode only", async ({ request }) => {
  const health = await request.get("/api/health/");
  if (process.env.SITE_MODE === "server") expect([200, 503]).toContain(health.status());
  else expect(health.status()).toBe(404);
});
