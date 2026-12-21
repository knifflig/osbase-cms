// Playwright against `vite preview` of a copy of the build with its own config.json (scripts/e2e-site.mjs, into the
// gitignored e2e/.site) and the session's dev stack: E2E_SUPABASE_URL, E2E_SUPABASE_KEY, E2E_CMS_SITE.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
	testDir: 'e2e',
	globalSetup: './e2e/global-setup.ts',
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: { command: `node scripts/e2e-site.mjs && npx vite preview --outDir e2e/.site --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: !process.env.CI },
});
