import { defineConfig, devices } from "@playwright/test";

// End-to-end tests against the built site (`npm run build` first): static mode serves out/, server
// mode runs `next start`. Chromium only; `SETUP_E2E=1 scripts/setup.sh` installs it.
const server = process.env.SITE_MODE === "server";
const port = 4173;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: server ? `next start -p ${port}` : `serve out -l ${port} --no-clipboard`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
