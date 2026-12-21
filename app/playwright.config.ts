// End-to-end tests of the built app against a real CMS (npm run test:e2e: build, e2e/prepare.mjs, then
// these): `vite preview` serves the build at / and, as a static host would under a sub path, at
// /sub/path/ (dist-sub, the same build with <base href="/sub/path/">). Every spec runs in both projects;
// specs navigate with relative addresses ('en/journal'), so they work under either base.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure' },
	projects: [
		{ name: 'root', use: { baseURL: 'http://localhost:4191/' } },
		{ name: 'sub path', use: { baseURL: 'http://localhost:4192/sub/path/' } },
	],
	webServer: [
		{ command: 'npx vite preview --port 4191 --strictPort --bypass-lock', url: 'http://localhost:4191/', reuseExistingServer: !process.env.CI },
		{ command: 'npx vite preview --outDir dist-sub --base /sub/path/ --port 4192 --strictPort --bypass-lock', url: 'http://localhost:4192/sub/path/', reuseExistingServer: !process.env.CI },
	],
});
