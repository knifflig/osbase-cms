#!/usr/bin/env node
// Copied from osBase CMS's plugin repository (knifflig/osbase-cms, branch main, scripts/scan-like-obsidian.mjs
// at b812e63), where it scanned this app as pkg/website. Its dependencies are pinned as there, in
// scripts/scan/package.json (npm run lint:obsidian installs them): ESLint 9, which
// eslint-plugin-obsidianmd 0.6.0 and its plugins need, while the app itself uses ESLint 10. Keep it in
// step with the plugin's copy. Here it scans this repository (the default --root is two levels up).
//
// Lints the whole repository the way the Obsidian community directory's automated review does: its
// source-code scan (ESLint) and its CSS lint (stylelint). Errors fail the run; warnings fail it only
// beyond --max-warnings.
//
// What was checked.
// Source code: eslint-plugin-obsidianmd 0.6.0 (pinned in package.json; github.com/obsidianmd/eslint-plugin,
// MIT, tag 0.6.0 = commit a998a5992b7b, also master on 2026-12-24) exports no scanner configuration, only
// `configs.recommended`. Its docs/configuration.md, section "Community plugin scanner configuration",
// describes the scanner and its "Full scanner-equivalent configuration", which this script copies:
//   - the recommended config, with the scanner's fixed ignore list (SCANNER_IGNORES, copied from its
//     "Full scanner-equivalent configuration", less the two patterns the owner's review of 2026-12-24
//     shows the scanner does not apply: it linted app/e2e/global-setup.ts and app/playwright.config.ts),
//     which a plugin cannot extend; disable comments are honoured and unused ones are not reported;
//   - every file a tsconfig.json takes in (the nearest one above it, as typescript-eslint's
//     projectService finds it) is linted with type information; every other file without it, with the
//     type-aware rules off and the core no-implied-eval in their place;
//   - the scanner installs only the root's dependencies. So, by default, the repository is copied to a
//     temporary folder (the files git lists, uncommitted ones too) with only the root's node_modules:
//     a second package such as a website app gets its tsconfig.json but none of its own dependencies,
//     its imports stay unresolved, and the type-aware rules report what the scanner reports
//     (no-unsafe-*, unbound-method, "Unresolved `error` type"). --installed lints in place instead,
//     with every package's own dependencies (this app's `npm run lint:obsidian`);
//   - where eslint-plugin-obsidianmd 0.6.0 and the scanner (an unpublished build of it) differ, the
//     owner's review of 2026-12-24 decides (SCANNER_DIFFERENCES): the scanner reports no
//     prefer-active-doc; it reports every `*.createElement()` call (prefer-create-el) and `globalThis`
//     in a type too (no-global-this), outside a package that depends on obsidian; it runs the
//     Obsidian-runtime rules on the test helpers it lints
//     (a global-setup.ts); it skips dotfiles and does not report rules of plugins it lacks;
//   - the severities of the newest of the scanner's layers (a plugin submitted today): ERROR_RULES and
//     `[no-new-func]` findings of obsidianmd/rule-custom-message are Errors, every other finding is a
//     warning, and OFF_RULES do not run.
// CSS lint: the scanner's configuration is not published (checked on 2026-12-24: obsidianmd/eslint-plugin
// at a998a5992b7b, obsidianmd/obsidian-releases and obsidianmd/obsidian-api hold no stylelint or
// browserslist config), so it follows the warnings the owner's review of 2026-12-24 lists, over the same
// files (the ignore list above):
//   - stylelint-no-unsupported-browser-features 8.1.2 (stylelint 18.3.0, both pinned) for Obsidian
//     1.11.4's Chromium: its installer ships Electron 39.2.7 with Chromium 142.0.7444.235
//     (obsidian-versions.json of obsidian-launcher, 2026-12-23), so the browserslist is "chrome 142";
//     partial support is reported, as the scanner does;
//   - declaration-block-no-duplicate-properties, at-rule-no-unknown, declaration-no-important and
//     :has (selector-pseudo-class-disallowed-list), with the scanner's wording for the last two.
// Not reproduced: the scanner's content-based detection of bundled JavaScript (stood in for by names, as
// in the docs). Files the scan cannot parse are reported here as Errors, though the scanner only lists
// them to the reviewers.
//
// Run: node scripts/scan-like-obsidian.mjs [--root DIR] [--installed] [--warnings] [--max-warnings N]
//                                          [--json FILE] [--exceptions FILE]       (npm run lint:obsidian)
//   --root DIR          the repository to scan (default: this one); its files are the ones git lists
//   --installed         lint in place, with the dependencies installed there (default: like the scanner)
//   --warnings          also list every warning, not only their count per rule
//   --max-warnings N    fail when there are more than N warnings (default: no limit)
//   --json FILE         write every finding to FILE as JSON
//   --exceptions FILE   a JSON list of {file, rule, reason}: findings of that rule in that file are
//                       listed as documented, with their reason, and not counted; an entry without a
//                       reason, or one that matches no finding (stale), is an Error
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';
import { minimatch } from 'minimatch';
import stylelint from 'stylelint';
import noUnsupportedBrowserFeatures from 'stylelint-no-unsupported-browser-features';
import tseslint from 'typescript-eslint';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name) => {
	const i = args.indexOf(name);
	return i === -1 ? undefined : args[i + 1];
};
const root = path.resolve(option('--root') ?? path.join(here, '..', '..'));
const installed = args.includes('--installed');
const listWarnings = args.includes('--warnings');
const maxWarnings = option('--max-warnings') === undefined ? Infinity : Number(option('--max-warnings'));
const jsonFile = option('--json');
const exceptions = option('--exceptions') ? JSON.parse(readFileSync(path.resolve(option('--exceptions')), 'utf8')) : [];
const text = (value) => typeof value === 'string' && value.trim() !== '';
if (!Array.isArray(exceptions) || !exceptions.every((e) => text(e?.file) && text(e?.rule) && text(e?.reason))) {
	console.error(`scan-like-obsidian: ${option('--exceptions')} must be a JSON list of {file, rule, reason}, each with a reason`);
	process.exit(2);
}

// docs/configuration.md: "Full scanner-equivalent configuration", globalIgnores, without '**/e2e/**'
// and '**/playwright.config.*' (see the head)
const SCANNER_IGNORES = [
	'main.js', '**/*.min.js', '**/{dist,build,out,release}/**/*.{js,cjs,mjs,jsx}',
	'node_modules', 'dist', 'build', 'pkg', 'test-vault', '.obsidian', '**/.obsidian/**',
	'esbuild.config.mjs', 'version-bump.mjs',
	'**/*.test.*', '**/*.tests.*', '**/*.spec.*', '**/*.specs.*', '**/test/**', '**/tests/**', '**/__tests__/**',
	'**/mocks/**', '**/__mocks__/**', '**/*.cjs', '**/*.mjs', '**/*.cts', '**/*.mts', '**/vite*',
	'**/scripts/**', '**/docs/**',
	'**/i18n/**', '**/i18next/**', '**/locale/**', '**/locales/**', '**/translations/**', '**/l10n/**',
	'.pnpm-store', '**/*.spec.ts', '**/testUtils**', 'automation/**',
	'**/e2e-tests/**', '**/*.e2e.*', '**/wdio.conf.*', '**/wdio.*.conf.*',
	'**/{astro,babel,commitlint,docusaurus,esbuild,eslint,jest,oxlint,postcss,prettier,rolldown,rollup,stylelint,svelte,tailwind,tsdown,tsup,uno,webpack}.config.*',
	'**/{eslint,jest}.*.config.*', '**/jest.setup.*', '**/.{babelrc,eslintrc,mocharc,prettierrc}.*',
];
// ESLint's reading of a global ignore pattern: the path itself or anything below it
const ignored = (file) => SCANNER_IGNORES.some((p) => minimatch(file, p, { dot: true }) || minimatch(file, `${p}/**`, { dot: true }));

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
// SCANNER_DIFFERENCES (see the head): the test-helper files the plugin's recommended config exempts from
// its Obsidian-runtime rules (its TEST_FILES) but the scanner lints and checks
const SCANNER_LINTED_TEST_HELPERS = ['**/{test-setup,setupTests,global-setup,*-global-setup}.*', '**/*.{setup,testing}.*', '**/e2e/**', '**/playwright.config.*'];
// the scanner's wider readings of two rules, run as no-restricted-syntax and reported under their name
const WIDER = [
	{ selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='createElement']", rule: 'obsidianmd/prefer-create-el', message: "Uses `document.createElement` instead of Obsidian's `createEl` helpers" },
	{ selector: "TSTypeQuery > Identifier[name='globalThis']", rule: 'obsidianmd/no-global-this', message: "Avoid using 'globalThis'. Use 'window' or 'activeWindow' for popout window compatibility." },
];
const severityOf = (message) => {
	if (!message.ruleId) return message.fatal ? 'error' : 'warning';
	if (ERROR_RULES.has(message.ruleId)) return 'error';
	if (message.ruleId === 'obsidianmd/rule-custom-message' && message.message.startsWith('[no-new-func]')) return 'error';
	return 'warning';
};

// the repository's files, as the scanner gets them from a checkout (new, not yet committed files too)
const all = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
	.split('\0')
	.filter((f) => f && existsSync(path.join(root, f)) && statSync(path.join(root, f)).isFile());
// the scanner's file globs leave out dotfiles (such as .size-limit.js)
const visible = all.filter((f) => !f.split('/').some((part) => part.startsWith('.')));
const SOURCE = /\.(ts|cts|mts|tsx|js|cjs|mjs|jsx)$/;
const sources = visible.filter((f) => SOURCE.test(f) || ['package.json', 'manifest.json', 'LICENSE', 'LICENSE.md', 'LICENSE.txt'].includes(f));
const styles = visible.filter((f) => f.endsWith('.css') && !ignored(f));

// like the scanner: a checkout with only the root's dependencies
let scanRoot = root;
if (!installed) {
	scanRoot = mkdtempSync(path.join(os.tmpdir(), 'scan-like-obsidian-'));
	for (const f of all) {
		mkdirSync(path.dirname(path.join(scanRoot, f)), { recursive: true });
		copyFileSync(path.join(root, f), path.join(scanRoot, f));
	}
	if (existsSync(path.join(root, 'node_modules'))) symlinkSync(path.join(root, 'node_modules'), path.join(scanRoot, 'node_modules'), 'dir');
}
const cleanUp = () => {
	if (scanRoot !== root) rmSync(scanRoot, { recursive: true, force: true });
};

// the files their nearest tsconfig.json takes in get type information
const configs = new Map();
const filesOf = (config) => {
	if (!configs.has(config)) {
		const read = ts.readConfigFile(config, ts.sys.readFile);
		const parsed = ts.parseJsonConfigFileContent(read.config ?? {}, ts.sys, path.dirname(config));
		configs.set(config, new Set(parsed.fileNames.map((f) => path.resolve(f))));
	}
	return configs.get(config);
};
const typed = new Set();
const obsidianTyped = new Set(); // taken in by a tsconfig.json of a package that depends on obsidian
const dependsOnObsidian = (dir) => {
	for (; ; dir = path.dirname(dir)) {
		const pkg = path.join(dir, 'package.json');
		if (existsSync(pkg)) {
			const json = JSON.parse(readFileSync(pkg, 'utf8'));
			return Boolean(json.dependencies?.obsidian ?? json.devDependencies?.obsidian ?? json.peerDependencies?.obsidian);
		}
		if (dir === scanRoot || dir === path.dirname(dir)) return false;
	}
};
for (const f of sources) {
	for (let dir = path.dirname(path.join(scanRoot, f)); ; dir = path.dirname(dir)) {
		const config = path.join(dir, 'tsconfig.json');
		if (existsSync(config)) {
			if (filesOf(config).has(path.join(scanRoot, f))) {
				typed.add(f);
				if (dependsOnObsidian(dir)) obsidianTyped.add(f);
			}
			break;
		}
		if (dir === scanRoot || dir === path.dirname(dir)) break;
	}
}
const escape = (f) => f.replace(/[*?{}[\]()!+@]/g, '\\$&');
const typeCheckedOff = Object.fromEntries([
	...Object.keys(tseslint.configs.disableTypeChecked.rules ?? {}),
	...Object.keys(obsidianmd.ruleConfigs.recommendedTypeChecked),
].map((rule) => [rule, 'off']));

const config = defineConfig([
	{ languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: scanRoot } } },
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
	// SCANNER_DIFFERENCES
	{ files: ['**/*.{ts,cts,mts,tsx,js,cjs,mjs,jsx}'], rules: { 'obsidianmd/prefer-active-doc': 'off' } },
	...obsidianmd.configs.recommended
		.filter((block) => block.ignores?.includes('**/{test,tests,__tests__,mocks,__mocks__,e2e,e2e-tests}/**'))
		.map((block) => ({
			files: block.files.flatMap((ext) => SCANNER_LINTED_TEST_HELPERS.map((helper) => [ext, helper])),
			rules: Object.fromEntries(Object.entries(block.rules).filter(([rule]) => rule !== 'obsidianmd/prefer-active-doc')),
		})),
	{
		// outside the code of a package that depends on obsidian: there, with Obsidian's typings, the
		// scanner reads both rules as 0.6.0 does (it does not report host.document.createElement in
		// src/adapters/website-host.ts)
		files: ['**/*.{ts,cts,mts,tsx}'],
		ignores: [...obsidianTyped].map(escape),
		rules: { 'no-restricted-syntax': ['warn', ...WIDER.map(({ selector, message }) => ({ selector, message }))] },
	},
	{ files: ['manifest.json'], rules: { 'obsidianmd/validate-manifest': 'off' } },
	{ files: ['LICENSE', 'LICENSE.md', 'LICENSE.txt'], rules: { 'obsidianmd/validate-license': 'off' } },
	{ linterOptions: { reportUnusedDisableDirectives: 'off', reportUnusedInlineConfigs: 'off' } },
	globalIgnores(SCANNER_IGNORES),
]);

const findings = [];
try {
	const eslint = new ESLint({ cwd: scanRoot, overrideConfigFile: true, overrideConfig: config, warnIgnored: false, errorOnUnmatchedPattern: false });
	for (const result of await eslint.lintFiles(sources.map((f) => path.join(scanRoot, f)))) {
		const file = path.relative(scanRoot, result.filePath).split(path.sep).join('/');
		for (const message of result.messages) {
			// a rule of a plugin the scanner does not load (an own config's disable comment) is not reported
			if (/^Definition for rule '.*' was not found/.test(message.message)) continue;
			const wider = message.ruleId === 'no-restricted-syntax' && WIDER.find((w) => w.message === message.message);
			if (wider) {
				if (result.messages.some((m) => m.ruleId === wider.rule && m.line === message.line)) continue;
				message.ruleId = wider.rule;
			}
			findings.push({
				kind: 'js', file, line: message.line ?? 0, column: message.column ?? 0,
				rule: message.ruleId ?? (message.fatal ? 'parse error' : '-'), message: message.message, severity: severityOf(message),
			});
		}
	}

	// the CSS lint
	const OBSIDIAN = 'Obsidian 1.11.4 (Chrome 142)';
	const css = styles.length === 0 ? { results: [] } : await stylelint.lint({
		files: styles.map((f) => path.join(scanRoot, f)),
		cwd: scanRoot,
		config: {
			plugins: [noUnsupportedBrowserFeatures],
			rules: {
				'plugin/no-unsupported-browser-features': [true, { browsers: ['chrome 142'], ignorePartialSupport: false, severity: 'warning' }],
				'declaration-block-no-duplicate-properties': [true, { severity: 'warning' }],
				'at-rule-no-unknown': [true, { severity: 'warning' }],
				'declaration-no-important': [true, { severity: 'warning', message: 'Avoid !important — override styles by increasing selector specificity or using CSS variables instead.' }],
				'selector-pseudo-class-disallowed-list': [['has'], { severity: 'warning', message: 'Avoid :has — it can cause significant performance issues due to broad selector invalidation.' }],
			},
		},
	});
	for (const result of css.results) {
		const file = path.relative(scanRoot, result.source).split(path.sep).join('/');
		for (const w of result.warnings) {
			findings.push({
				kind: 'css', file, line: w.line ?? 0, column: w.column ?? 0, rule: w.rule,
				message: w.text.replace(/ \([\w/-]+\)$/, '').replace(/Chrome 142/g, OBSIDIAN),
				severity: w.rule === 'CssSyntaxError' ? 'error' : 'warning',
			});
		}
		for (const w of result.parseErrors ?? []) findings.push({ kind: 'css', file, line: w.line ?? 0, column: w.column ?? 0, rule: 'parse error', message: w.text, severity: 'error' });
	}
} finally {
	cleanUp();
}

const documented = [];
const errors = [];
const used = new Set();
const warnings = new Map();
let warningCount = 0;
for (const f of findings) {
	const line = `${f.file}:${f.line}:${f.column}  ${f.rule}  ${f.message}`;
	const exception = exceptions.find((e) => e.file === f.file && e.rule === f.rule);
	if (exception) {
		used.add(exception);
		documented.push(`${line}  (documented: ${exception.reason})`);
	} else if (f.severity === 'error') {
		errors.push(line);
	} else {
		warningCount++;
		warnings.set(f.rule, (warnings.get(f.rule) ?? 0) + 1);
		if (listWarnings) console.log(`warning ${line}`);
	}
}
// a stale exception would hide the next finding of its rule in its file without a reason that fits it
for (const e of exceptions) if (!used.has(e)) errors.push(`${e.file}  ${e.rule}  an exception that matches no finding: remove it from ${option('--exceptions')}`);
if (jsonFile) writeFileSync(jsonFile, JSON.stringify(findings, null, '\t') + '\n');
for (const line of documented) console.log(`documented ${line}`);
for (const line of errors) console.log(`error ${line}`);
const top = [...warnings].sort((a, b) => b[1] - a[1]).map(([rule, n]) => `${n} ${rule}`);
console.log(`scan-like-obsidian: ${sources.length} source files, ${styles.length} CSS files, ${errors.length} errors, ${warningCount} warnings${top.length ? ` (${top.join(', ')})` : ''}${documented.length ? `, ${documented.length} documented` : ''}`);
process.exit(errors.length || warningCount > maxWarnings ? 1 : 0);
