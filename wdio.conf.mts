/**
 * End-to-end tests in real Obsidian (`npm run test:e2e`): wdio-obsidian-service 3.5.0 with WebdriverIO
 * 9.33.1 and Mocha, set up as its README and sample plugin do. It downloads Obsidian into
 * .obsidian-cache, sandboxes it, loads this plugin (manifest.json + main.js: run `npm run build` first)
 * into a copy of tests/e2e/vault, and runs tests/e2e/specs. Versions: 1.13.4, the oldest public release
 * at or above the plugin's minAppVersion (1.13.2 was a beta, downloadable with an Insiders account only),
 * and the latest release; E2E_VERSIONS=latest runs one.
 */
import * as path from 'node:path';

const versions = (process.env['E2E_VERSIONS'] ?? '1.13.4,latest').split(',').map((v) => v.trim()).filter((v) => v !== '');

export const config: WebdriverIO.Config = {
	runner: 'local',
	framework: 'mocha',
	specs: ['./tests/e2e/specs/**/*.e2e.ts'],
	maxInstances: 2,
	capabilities: versions.map((v) => ({
		browserName: 'obsidian',
		browserVersion: v,
		'wdio:obsidianOptions': {
			installerVersion: 'earliest',
			plugins: ['.'],
			vault: 'tests/e2e/vault',
		},
	})),
	services: ['obsidian'],
	reporters: ['obsidian'],
	cacheDir: path.resolve('.obsidian-cache'),
	mochaOpts: { ui: 'bdd', timeout: 60_000 },
	logLevel: 'warn',
	tsConfigPath: path.resolve('tests/e2e/tsconfig.json'),
};
