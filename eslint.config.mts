import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'esbuild.config.mjs',
		'version-bump.mjs',
		'versions.json',
		'main.js',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
		'vitest.config.ts',
		'wdio.conf.mts',
		'tests',
		'scripts',
		'supabase',
		'vault',
		'mockups',
		'.worktrees',
		'.obsidian-cache',
		'.obsidian-userdata',
		'.obsidian-userdata-mockups',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json'],
				},
				// tsconfig.json has no Node types (like the registry's scanner), so this file uses the DOM's URL
				tsconfigRootDir: decodeURIComponent(new URL('.', import.meta.url).pathname),
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		// the registry's checks on manifest.json, the id included (turned on for the first submission)
		files: ['manifest.json'],
		rules: { 'obsidianmd/validate-manifest': ['error', { checkId: true }] },
	},
	{
		files: ['src/**/*.ts'],
		rules: {
			'obsidianmd/ui/sentence-case': ['warn', { acronyms: ['SQL', 'URL', 'ID'] }],
			// logs go through LogTape (src/log); its console sink is the only console output
			'no-console': 'error',
			'@typescript-eslint/no-floating-promises': 'error',
			// Obsidian internals without a public API are read only in src/adapters (see below)
			'no-restricted-syntax': ['error', { selector: 'MemberExpression[property.name=/^(plugins|internalPlugins|metadataTypeManager)$/]', message: 'Obsidian internals are read only in src/adapters.' }],
		},
	},
	{
		files: ['src/adapters/**/*.ts'],
		rules: { 'no-restricted-syntax': 'off' },
	},
	{
		// the functional core: pure TypeScript, no Obsidian API and nothing from the outer layers
		files: ['src/core/**/*.ts'],
		rules: {
			'no-restricted-imports': ['error', {
				paths: [{ name: 'obsidian', message: 'src/core is pure: use the Obsidian API in src/adapters or src/features.' }],
				patterns: [{ group: ['**/adapters/**', '**/features/**', '**/ui/**', '**/log/**', '**/main'], message: 'src/core depends on nothing outside src/core.' }],
			}],
		},
	},
);
