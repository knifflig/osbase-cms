import obsidianmd from 'eslint-plugin-obsidianmd';

// The plugin reads only the CMS folders (src/adapters/folders.ts), never a list of every file in the vault.
const NO_VAULT_LISTING = { selector: 'MemberExpression[property.name=/^(getFiles|getMarkdownFiles|getAllLoadedFiles|getAllFolders)$/]', message: 'Walk only the CMS folders: filesIn (src/adapters/folders.ts).' };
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
		// the website: a subtree of obase-cms-starter with its own lint (.github/workflows/checks.yml, job docs)
		'docs',
		// the website app: its own package with its own lint (.github/workflows/checks.yml, job app)
		'app',
		'.worktrees',
		'.obsidian-cache',
		'.obsidian-userdata',
		'.setup-state',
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
			// text to copy is shown in a box (src/ui/modals/copy.ts); only src/adapters/clipboard.ts writes to the clipboard
			'no-restricted-properties': ['error', { object: 'navigator', property: 'clipboard', message: 'Show the text with showToCopy (src/ui/modals/copy.ts).' }],
			'@typescript-eslint/no-floating-promises': 'error',
			// Obsidian internals without a public API are read only in src/adapters (see below)
			'no-restricted-syntax': ['error', { selector: 'MemberExpression[property.name=/^(plugins|internalPlugins|metadataTypeManager)$/]', message: 'Obsidian internals are read only in src/adapters.' }, NO_VAULT_LISTING],
		},
	},
	{
		files: ['src/adapters/**/*.ts'],
		rules: { 'no-restricted-syntax': ['error', NO_VAULT_LISTING] },
	},
	{
		// the settings' one copy button (Publishing → Address on this computer)
		files: ['src/adapters/clipboard.ts'],
		rules: { 'no-restricted-properties': 'off' },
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
