// End-to-end tests of the built app against a real CMS (npm run test:e2e: build, e2e/prepare.mjs, then
// these): `vite preview` serves the test copy of the build (dist-e2e/root) at / and, as a static host would
// under a sub path, at /sub/path/ (dist-e2e/sub, with <base href="/sub/path/">). Every spec runs at /;
// site.spec.ts, which navigates with relative addresses ('en/journal'), runs under the sub path too (the
// d-*.spec.ts of sign-in, head and live use addresses from the root). E2E_MEMBER_EMAIL and
// E2E_MEMBER_PASSWORD turn on the members tests, E2E_LIVE the live-update one (e2e/d-*.spec.ts). Ports
// from E2E_PORT (and the next one), default 4191; a server already on them is never reused (it could serve
// another build), and --bypass-lock (Vite 8: "disable process locks") lets them run beside a dev server.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4191);
const preview = (outDir: string, base: string, p: number) => ({
	command: `npx vite preview --outDir ${outDir} --base ${base} --port ${p} --strictPort --bypass-lock`,
	url: `http://localhost:${p}${base}`,
	reuseExistingServer: false,
});

export default defineConfig({
	testDir: 'e2e',
	// e2e/*.test.ts are vitest tests of the e2e scripts
	testMatch: '**/*.spec.ts',
	// a published site has its own configs (playwright.published.config.ts, playwright.fixture.config.ts)
	testIgnore: '**/published*.spec.ts',
	globalSetup: './e2e/global-setup.ts',
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure' },
	projects: [
		{ name: 'root', use: { baseURL: `http://localhost:${port}/` } },
		{ name: 'sub path', testMatch: 'site.spec.ts', use: { baseURL: `http://localhost:${port + 1}/sub/path/` } },
	],
	webServer: [preview('dist-e2e/root', '/', port), preview('dist-e2e/sub', '/sub/path/', port + 1)],
});
