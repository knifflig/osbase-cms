// npm run test:published: e2e/published.spec.ts against a published site (scripts/publish.mjs), served the
// way GitHub Pages serves a branch (e2e/pages-server.mjs) under a sub path.
// - PUBLISHED_DIR: the published folder (publish it with --site-url http://localhost:<port><base>)
// - PUBLISHED_BASE: its sub path, default /site/
// - PUBLISHED_TODAY_DIR (optional): the build as an app shell without snapshots (dist with that base and a
//   config.json), served at /today/, to compare the time to content with
// - PUBLISHED_PORT: default 4300
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PUBLISHED_PORT ?? 4300);
const base = process.env.PUBLISHED_BASE ?? '/site/';
const dir = process.env.PUBLISHED_DIR;
if (!dir) throw new Error('test:published: set PUBLISHED_DIR to a published folder (scripts/publish.mjs)');
const today = process.env.PUBLISHED_TODAY_DIR;
if (today) process.env.PUBLISHED_TODAY_BASE = '/today/';
const mounts = [`${base}=${dir}`, ...(today ? [`/today/=${today}`] : [])];

export default defineConfig({
	testDir: 'e2e',
	testMatch: 'published.spec.ts',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	reporter: 'list',
	timeout: 180_000,
	use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${port}${base}`, trace: 'retain-on-failure' },
	webServer: { command: `node e2e/pages-server.mjs ${port} ${mounts.map((m) => `'${m}'`).join(' ')}`, url: `http://localhost:${port}${base}`, reuseExistingServer: false },
});
