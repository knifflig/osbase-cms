// npm run test:published:fixture (after npm run build): e2e/published-fixture.spec.ts against the Crumb &
// Co fixture published without a live CMS (e2e/published-fixture.mjs into dist-published/), served the way
// GitHub Pages serves a branch (e2e/pages-server.mjs) under /site/. The CMS's answers come from the
// fixture too (Playwright route mocks), so this runs in CI. PUBLISHED_FIXTURE_PORT: default 4310.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PUBLISHED_FIXTURE_PORT ?? 4310);
const site = `http://localhost:${port}/site/`;

export default defineConfig({
	testDir: 'e2e',
	testMatch: 'published-fixture.spec.ts',
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	timeout: 60_000,
	use: { ...devices['Desktop Chrome'], baseURL: site, trace: 'retain-on-failure' },
	webServer: {
		command: `node e2e/published-fixture.mjs dist-published ${site} && node e2e/pages-server.mjs ${port} /site/=dist-published`,
		url: site,
		reuseExistingServer: false,
	},
});
