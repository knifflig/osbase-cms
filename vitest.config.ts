/**
 * Tests, as pytest organises them: projects by level, shared fixtures (tests/fixtures.ts, vitest's
 * `test.extend`), coverage with a threshold that fails the run.
 *  - unit: src/core and the pure parts of src/log and src/ui (no Obsidian).
 *  - integration: features, adapters, settings tab and plugin lifecycle against tests/mocks/obsidian.ts,
 *    an in-memory stand-in for the Obsidian API.
 *  - e2e (tests/e2e, `npm run test:e2e`): real Obsidian through wdio-obsidian-service, not run here.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';

/** esbuild bundles supabase/*.sql as text (esbuild.config.mjs, loader `.sql: text`); the same here. */
const sqlAsText: Plugin = {
	name: 'sql-as-text',
	transform(code: string, id: string) {
		return id.endsWith('.sql') ? { code: `export default ${JSON.stringify(code)};`, map: null } : null;
	},
};

/**
 * esbuild bundles the status pages' stylesheet (pkg/website/dist-status/status.css) as text, too. Vite would
 * compile a .css import as CSS, so the import is resolved to a module of its own that exports the text.
 */
const STATUS_CSS = fileURLToPath(new URL('./pkg/website/dist-status/status.css', import.meta.url));
const cssAsText: Plugin = {
	name: 'css-as-text',
	enforce: 'pre',
	resolveId(id: string) {
		return id.endsWith('/dist-status/status.css') ? '\0status-css' : null;
	},
	load(id: string) {
		return id === '\0status-css' ? `export default ${JSON.stringify(readFileSync(STATUS_CSS, 'utf8'))};` : null;
	},
};

const obsidianMock = fileURLToPath(new URL('./tests/mocks/obsidian.ts', import.meta.url));

export default defineConfig({
	plugins: [sqlAsText, cssAsText],
	test: {
		projects: [
			{ test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node' } },
			{
				resolve: { alias: { obsidian: obsidianMock } },
				test: { name: 'integration', include: ['tests/integration/**/*.test.ts'], environment: 'node', setupFiles: ['tests/setup.ts'] },
			},
		],
		coverage: {
			provider: 'v8',
			include: ['src/**/*.ts'],
			exclude: ['src/**/*.d.ts'],
			reporter: ['text-summary', 'text'],
			// `npm test` fails below these
			thresholds: { lines: 95, branches: 90, functions: 95, statements: 95 },
		},
	},
});
