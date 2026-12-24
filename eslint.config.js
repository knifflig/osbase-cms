import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Code that comes from the shadcn and ReUI registries (npm run ui:sync), kept as the registries ship it
// so a later sync shows only real changes: checked by TypeScript, but not held to this app's own style.
const VENDORED = ['src/components/ui/**', 'src/components/reui/**', 'src/hooks/**'];

const BARRELS = ['@/components/ui', '@/components/ui/index', '@/components/reui', '@/components/reui/index'].map((name) => ({
	name,
	message: 'Import the component file itself.',
}));

export default tseslint.config(
	{ ignores: ['dist', 'dist-e2e', 'dist-published', 'test-results', 'playwright-report', 'node_modules', 'src/generated'] },
	js.configs.recommended,
	...tseslint.configs.strict,
	reactHooks.configs.flat.recommended,
	{
		languageOptions: { globals: { ...globals.browser } },
		rules: {
			'no-console': 'error',
			// direct imports only: a barrel file would pull unused components into the build
			'no-restricted-imports': [
				'error',
				{ paths: BARRELS },
			],
		},
	},
	{
		// the CMS client sits below the views and the app: what it needs from them is passed in (src/app/init.ts)
		files: ['src/cms/**'],
		ignores: ['src/cms/**/*.test.ts'],
		rules: {
			'no-restricted-imports': ['error', { paths: BARRELS, patterns: [{ group: ['@/views/*', '@/app/*', '@/components/*'], message: 'src/cms must not import the views, the app or components: pass what it needs in.' }] }],
		},
	},
	// one door to the network and one maker of elements (src/lib/http.ts, src/lib/dom.ts): the only places
	// Obsidian's community scanner names (it asks for Obsidian's requestUrl and createEl, which no browser
	// has), documented in scanner-exceptions.json
	{
		files: ['src/**/*.{ts,tsx}'],
		ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/lib/http.ts'],
		rules: { 'no-restricted-globals': ['error', { name: 'fetch', message: 'Use http from @/lib/http.' }] },
	},
	{
		files: ['src/**/*.{ts,tsx}'],
		ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/lib/dom.ts'],
		rules: {
			'no-restricted-syntax': ['error', { selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='createElement']", message: 'Use element from @/lib/dom.' }],
		},
	},
	// the app's warnings to a site owner (src/app/warn.ts): the only console output
	{ files: ['src/app/warn.ts'], rules: { 'no-console': ['error', { allow: ['warn'] }] } },
	// command-line scripts copied from the plugin's repository: they report on the console
	{ files: ['scripts/website-zip.mjs', 'scripts/scan/**'], rules: { 'no-console': 'off' } },
	{ files: ['scripts/**', 'vite.config.ts', 'vite/**', '.size-limit.js', 'e2e/**', 'playwright.config.ts'], languageOptions: { globals: { ...globals.node } } },
	{
		files: VENDORED,
		linterOptions: { reportUnusedDisableDirectives: 'off' },
		rules: {
			'no-console': 'off',
			'no-control-regex': 'off',
			'no-irregular-whitespace': 'off',
			'no-useless-assignment': 'off',
			'@typescript-eslint/no-explicit-any': 'off',
			'@typescript-eslint/no-non-null-assertion': 'off',
			'@typescript-eslint/no-unused-vars': 'off',
			'@typescript-eslint/no-invalid-void-type': 'off',
			'react-hooks/exhaustive-deps': 'off',
			'react-hooks/refs': 'off',
			'react-hooks/set-state-in-effect': 'off',
			'react-hooks/purity': 'off',
			'react-hooks/immutability': 'off',
			'react-hooks/incompatible-library': 'off',
			'react-hooks/preserve-manual-memoization': 'off',
		},
	},
);
