// Code highlighting on demand (its own chunk, loaded only when a page has a code block, after the page
// has painted): Shiki's core with its JavaScript regex engine (no WebAssembly), each language and the two
// themes the styles expect (src/styles.css: --shiki-light, --shiki-dark) loaded when first needed.
// Languages are the starter's list (docs/lib/markdown/hast.ts) with their common aliases; any other
// language stays plain text.
import type { Root as Hast } from 'hast';
import type { HighlighterCore, LanguageRegistration } from 'shiki/core';

type Loader = () => Promise<{ default: LanguageRegistration[] }>;

const languages: Record<string, Loader> = {
	bash: () => import('@shikijs/langs/bash'),
	css: () => import('@shikijs/langs/css'),
	diff: () => import('@shikijs/langs/diff'),
	html: () => import('@shikijs/langs/html'),
	javascript: () => import('@shikijs/langs/javascript'),
	json: () => import('@shikijs/langs/json'),
	jsx: () => import('@shikijs/langs/jsx'),
	markdown: () => import('@shikijs/langs/markdown'),
	python: () => import('@shikijs/langs/python'),
	sql: () => import('@shikijs/langs/sql'),
	toml: () => import('@shikijs/langs/toml'),
	tsx: () => import('@shikijs/langs/tsx'),
	typescript: () => import('@shikijs/langs/typescript'),
	yaml: () => import('@shikijs/langs/yaml'),
};
const aliases: Record<string, string> = { sh: 'bash', shell: 'bash', shellscript: 'bash', zsh: 'bash', console: 'bash', js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', mts: 'typescript', yml: 'yaml', md: 'markdown', py: 'python', htm: 'html', jsonc: 'json' };

export const THEMES = { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' } as const;

/** The language Shiki knows a fence's language as, or null when it is not highlighted. */
export function languageOf(fence: string | null | undefined): string | null {
	const lang = fence?.toLowerCase().trim() ?? '';
	const name = aliases[lang] ?? lang;
	return name in languages ? name : null;
}

let core: Promise<HighlighterCore> | undefined;
const loaded = new Map<string, Promise<void>>();

function highlighter(): Promise<HighlighterCore> {
	core ??= Promise.all([import('shiki/core'), import('shiki/engine/javascript')]).then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
		createHighlighterCore({
			themes: [import('@shikijs/themes/github-light-high-contrast'), import('@shikijs/themes/github-dark-high-contrast')],
			langs: [],
			engine: createJavaScriptRegexEngine(),
		}),
	);
	return core;
}

/** The code as Shiki's hast (a <pre class="shiki"> with both themes as CSS variables), or null. */
export async function highlight(code: string, fence: string | null | undefined): Promise<Hast | null> {
	const lang = languageOf(fence);
	const load = lang ? languages[lang] : undefined;
	if (!lang || !load) return null;
	const shiki = await highlighter();
	let ready = loaded.get(lang);
	if (!ready) {
		ready = load().then((m) => shiki.loadLanguage(...m.default));
		loaded.set(lang, ready);
	}
	await ready;
	return shiki.codeToHast(code, { lang, themes: THEMES, defaultColor: false });
}
