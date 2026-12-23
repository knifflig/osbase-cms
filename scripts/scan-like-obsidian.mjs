#!/usr/bin/env node
// Lints the whole repository the way the Obsidian community directory's automated review does, and
// fails on the findings that block a release there: its Errors. Warnings are advisory and only counted.
//
// What was checked (eslint-plugin-obsidianmd 0.6.0, pinned in package.json): the package exports no
// scanner configuration, only `configs.recommended`. Its docs/configuration.md at tag 0.6.0, section
// "Community plugin scanner configuration" (the same text on master on 2026-12-23), describes the
// scanner, and this script follows it:
//   - the recommended config, with the scanner's fixed ignore list (SCANNER_IGNORES, copied from its
//     "Full scanner-equivalent configuration"), which a plugin cannot extend; disable comments are
//     honoured and unused ones are not reported;
//   - files a tsconfig.json takes in are linted with type information (projectService, the root as
//     tsconfigRootDir); every other file without it, with the type-aware rules off and the core
//     no-implied-eval in their place. The scanner installs only the root's dependencies, so the website
//     app (app/, its own package) has no types there: it is linted without type information here;
//   - the severities of the newest of the scanner's layers (a plugin submitted today): ERROR_RULES and
//     `[no-new-func]` findings of obsidianmd/rule-custom-message are Errors, every other finding is a
//     warning, and OFF_RULES do not run.
// Not reproduced: the scanner's CSS lint (its findings are warnings) and its content-based detection of
// bundled JavaScript (stood in for by names, as in the docs). Files the scan cannot parse are reported
// here as Errors, though the scanner only lists them to the reviewers.
//
// Run: node scripts/scan-like-obsidian.mjs [--root DIR] [--warnings]   (npm run lint:obsidian)
//   --root DIR   the repository to scan (default: this one); its files are the ones git lists
//   --warnings   also list every warning, not only their count per rule
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';
import tseslint from 'typescript-eslint';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name) => {
	const i = args.indexOf(name);
	return i === -1 ? undefined : args[i + 1];
};
const root = path.resolve(option('--root') ?? path.join(here, '..'));
const listWarnings = args.includes('--warnings');

// docs/configuration.md: "Full scanner-equivalent configuration", globalIgnores
const SCANNER_IGNORES = [
	'main.js', '**/*.min.js', '**/{dist,build,out,release}/**/*.{js,cjs,mjs,jsx}',
	'node_modules', 'dist', 'build', 'pkg', 'test-vault', '.obsidian', '**/.obsidian/**',
	'esbuild.config.mjs', 'version-bump.mjs',
	'**/*.test.*', '**/*.tests.*', '**/*.spec.*', '**/*.specs.*', '**/test/**', '**/tests/**', '**/__tests__/**',
	'**/mocks/**', '**/__mocks__/**', '**/*.cjs', '**/*.mjs', '**/*.cts', '**/*.mts', '**/vite*',
	'**/scripts/**', '**/docs/**',
	'**/i18n/**', '**/i18next/**', '**/locale/**', '**/locales/**', '**/translations/**', '**/l10n/**',
	'.pnpm-store', '**/*.spec.ts', '**/testUtils**', 'automation/**',
	'**/e2e/**', '**/e2e-tests/**', '**/*.e2e.*', '**/wdio.conf.*', '**/wdio.*.conf.*', '**/playwright.config.*',
	'**/{astro,babel,commitlint,docusaurus,esbuild,eslint,jest,oxlint,postcss,prettier,rolldown,rollup,stylelint,svelte,tailwind,tsdown,tsup,uno,webpack}.config.*',
	'**/{eslint,jest}.*.config.*', '**/jest.setup.*', '**/.{babelrc,eslintrc,mocharc,prettierrc}.*',
];

// "Rule severity adjustments" and "Security findings": the rules that stay or become Errors in the
// newest layer; every other rule reports a warning
const ERROR_RULES = new Set([
	'no-eval', 'no-implied-eval', '@typescript-eslint/no-implied-eval', 'no-new-func',
	'no-unsanitized/method', 'no-unsanitized/property',
	'obsidianmd/regex-lookbehind', 'obsidianmd/no-forbidden-elements',
	'eslint-comments/no-unlimited-disable', 'eslint-comments/require-description',
	'eslint-comments/disable-enable-pair', 'eslint-comments/no-restricted-disable',
	'obsidianmd/settings-tab/no-manual-html-headings', 'obsidianmd/settings-tab/no-problematic-settings-headings',
	'obsidianmd/sample-names', 'obsidianmd/no-sample-code', 'obsidianmd/platform', 'obsidianmd/no-plugin-as-component',
	'obsidianmd/detach-leaves', 'obsidianmd/no-static-styles-assignment', 'obsidianmd/no-view-references-in-plugin',
	'obsidianmd/no-unsupported-api',
]);
// "Some rules are disabled because the scanner handles them separately or they produce too many false
// positives" (no-unsafe-* and the two command-id rules are back on in the newest layer)
const OFF_RULES = [
	'no-undef', '@typescript-eslint/restrict-template-expressions', '@typescript-eslint/no-base-to-string',
	'import/no-unresolved', 'obsidianmd/ui/sentence-case', 'obsidianmd/ui/sentence-case-json',
	'obsidianmd/ui/sentence-case-locale-module',
];
const severityOf = (message) => {
	if (!message.ruleId) return message.fatal ? 'error' : 'warning';
	if (ERROR_RULES.has(message.ruleId)) return 'error';
	if (message.ruleId === 'obsidianmd/rule-custom-message' && message.message.startsWith('[no-new-func]')) return 'error';
	return 'warning';
};

// the repository's files, as the scanner gets them from a checkout (new, not yet committed files too)
const SOURCE = /\.(ts|cts|mts|tsx|js|cjs|mjs|jsx)$/;
const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
	.split('\0')
	.filter((f) => f && (SOURCE.test(f) || ['package.json', 'manifest.json', 'LICENSE', 'LICENSE.md', 'LICENSE.txt'].includes(f)))
	.filter((f) => existsSync(path.join(root, f)) && statSync(path.join(root, f)).isFile());

// the files the root tsconfig.json takes in get type information
const typed = new Set();
const tsconfig = path.join(root, 'tsconfig.json');
if (existsSync(tsconfig)) {
	const read = ts.readConfigFile(tsconfig, ts.sys.readFile);
	const parsed = ts.parseJsonConfigFileContent(read.config ?? {}, ts.sys, root);
	for (const file of parsed.fileNames) typed.add(path.relative(root, file).split(path.sep).join('/'));
}
const escape = (f) => f.replace(/[*?{}[\]()!+@]/g, '\\$&');
const typeCheckedOff = Object.fromEntries([
	...Object.keys(tseslint.configs.disableTypeChecked.rules ?? {}),
	...Object.keys(obsidianmd.ruleConfigs.recommendedTypeChecked),
].map((rule) => [rule, 'off']));

const config = defineConfig([
	{ languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: root } } },
	...obsidianmd.configs.recommended,
	{ files: ['**/*.{ts,cts,mts,tsx,js,cjs,mjs,jsx}'], rules: Object.fromEntries(OFF_RULES.map((rule) => [rule, 'off'])) },
	{ files: ['**/*.{ts,cts,mts,tsx}'], rules: { '@typescript-eslint/no-implied-eval': 'error' } },
	{ files: ['**/*.{js,cjs,mjs,jsx}'], rules: { 'no-implied-eval': 'error' } },
	{
		// "Files no tsconfig covers": no type information, the type-aware rules off
		files: ['**/*.{ts,cts,mts,tsx,js,cjs,mjs,jsx}'],
		ignores: [...typed].map(escape),
		languageOptions: { parserOptions: { projectService: false, project: null, program: null } },
		rules: { ...typeCheckedOff, 'no-implied-eval': 'error' },
	},
	{ files: ['manifest.json'], rules: { 'obsidianmd/validate-manifest': 'off' } },
	{ files: ['LICENSE', 'LICENSE.md', 'LICENSE.txt'], rules: { 'obsidianmd/validate-license': 'off' } },
	{ linterOptions: { reportUnusedDisableDirectives: 'off', reportUnusedInlineConfigs: 'off' } },
	globalIgnores(SCANNER_IGNORES),
]);

const eslint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: config, warnIgnored: false, errorOnUnmatchedPattern: false });
const results = await eslint.lintFiles(listed.map((f) => path.join(root, f)));

const errors = [];
const warnings = new Map();
let warningCount = 0;
let files = 0;
for (const result of results) {
	files++;
	const file = path.relative(root, result.filePath);
	for (const message of result.messages) {
		const where = `${file}:${message.line ?? 0}:${message.column ?? 0}`;
		const line = `${where}  ${message.ruleId ?? (message.fatal ? 'parse error' : '-')}  ${message.message}`;
		if (severityOf(message) === 'error') {
			errors.push(line);
		} else {
			warningCount++;
			const rule = message.ruleId ?? '-';
			warnings.set(rule, (warnings.get(rule) ?? 0) + 1);
			if (listWarnings) console.log(`warning ${line}`);
		}
	}
}
for (const line of errors) console.log(`error ${line}`);
const top = [...warnings].sort((a, b) => b[1] - a[1]).map(([rule, n]) => `${n} ${rule}`);
console.log(`scan-like-obsidian: ${files} files, ${errors.length} errors, ${warningCount} warnings${top.length ? ` (${top.join(', ')})` : ''}`);
process.exit(errors.length ? 1 : 0);
