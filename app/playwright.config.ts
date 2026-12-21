// Playwright against `vite preview` (the built site) and the session's dev stack. e2e/global-setup.ts writes
// dist/config.json (gitignored) from the environment: CMS_E2E_URL and CMS_E2E_KEY (default: the docs
// site's DOCS_SUPABASE_URL and DOCS_SUPABASE_PUBLISHABLE_KEY), CMS_E2E_SITE.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
	testDir: 'e2e',
	globalSetup: './e2e/global-setup.ts',
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: { command: `npx vite preview --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: !process.env.CI },
});
