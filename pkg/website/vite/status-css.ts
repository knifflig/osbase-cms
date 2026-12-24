// The plugin's status pages (the setup helper, "not on the website", "can't load": src/ui/views/status.ts
// in the plugin) in the website's design. `npm run build` builds src/status/status.css with this config
// into dist-status/status.css (committed: the plugin's own build and CI don't install the app), which the
// plugin's esbuild inlines as text into main.js and puts in a shadow root.
//
// - statusComponents writes src/status/generated/components.css before Tailwind runs: the status page's
//   classes, each with the classes of the app's component it looks like (@apply), taken from the
//   components' own class-variance-authority functions. So a change to the Button, the Badge or the Icon
//   tile reaches the status pages with the next build, and the two never drift apart.
// - statusShadow makes Tailwind's output work in a shadow root and keeps it small (Tailwind's own
//   optimizer is off: it would lower light-dark() for older browsers; this step minifies with Lightning
//   CSS for Obsidian's Chromium instead, see STATUS_TARGETS):
//   - Chromium ignores @property inside a shadow root, so the initial values of Tailwind's --tw-*
//     properties, which Tailwind gives only to browsers without @property (`@layer properties
//     { @supports (…) { … } }`), apply everywhere, and the @property rules go;
//   - the `@supports (color: color-mix(…))` blocks lose their condition (Obsidian's Chromium has
//     color-mix()), so the minifier merges them over their fallbacks;
//   - custom properties that nothing in the sheet reads (`var(--x)`) go: the tokens of the website's
//     other components, which the status pages don't use;
//   - declarations that a later one of the same property in the same rule overrides go (withoutOverridden),
//     and the components' has-* variants and ! modifiers, which match or override nothing on the pages,
//     are left out of @apply (utilities): so the sheet has none of the duplicates, :has and !important the
//     scanner's CSS lint warns about (scripts/scan-like-obsidian.mjs). Its one !important rule is the
//     reader's reduced motion (../src/reduced-motion.css, listed in ../scanner-exceptions.json);
//   - it leaves only the CSS file in dist-status (a CSS entry also makes an empty script).
//
// What was checked first: Tailwind 4 has no shadow-root mode (@tailwindcss/vite 4.3.5) and no option to
// emit the property fallback unconditionally or to leave out fallbacks; Lightning CSS (the minifier
// Tailwind uses, pinned to Tailwind's version) has the visitor API for the rest, except writing back
// nested rules, so the duplicates go with PostCSS (Vite's own, pinned); Vite builds a CSS file as an
// entry of its own.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'lightningcss';
import postcss from 'postcss';
import type { Plugin } from 'vite';
import { iconTileVariants } from '../src/components/reui/icon-tile.tsx';
import { badgeVariants } from '../src/components/ui/badge.tsx';
import { buttonVariants } from '../src/components/ui/button-variants.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const COMPONENTS_FILE = join(ROOT, 'src', 'status', 'generated', 'components.css');

/** A status page class and the app component classes it gets. */
export const STATUS_COMPONENTS: ReadonlyArray<{
	selector: string;
	component: string;
	classes: string;
}> = [
	// the page's icon: the Icon tile, soft, tinted by the page's kind (status.css sets the colour)
	{
		selector: '.osbase-cms-status-icon',
		component: 'IconTile soft lg',
		classes: iconTileVariants({ variant: 'soft', size: 'lg' }),
	},
	// the buttons: the main one as the Button, the others as the outline Button
	{
		selector: '.osbase-cms-status-button.is-cta',
		component: 'Button default lg',
		classes: buttonVariants({ variant: 'default', size: 'lg' }),
	},
	{
		selector: '.osbase-cms-status-button:not(.is-cta)',
		component: 'Button outline lg',
		classes: buttonVariants({ variant: 'outline', size: 'lg' }),
	},
	// how far the setup is: the Badge (the website's own, components/ui/badge.tsx)
	{
		selector: '.osbase-cms-status-count',
		component: 'Badge secondary',
		classes: badgeVariants({ variant: 'secondary' }),
	},
];

/**
 * The classes @apply gets. Left out: markers, not utilities (`group/button`), which @apply can't take
 * and which style nothing; and `has-*` variants (`has-data-[icon=inline-end]:pe-2`), which match nothing
 * on the status pages (their buttons hold their icon in a span without data-icon, the count holds text:
 * src/ui/views/status.ts) and would bring :has. The important modifier (`[&>svg]:size-3!`) goes from
 * the class: it would bring !important, and there is nothing to win over (no svg in the count).
 */
export function utilities(classes: string): string {
	return classes
		.split(/\s+/)
		.filter((c) => c !== '' && !/^(group|peer)(\/|$)/.test(c) && !/(^|:)has-/.test(c))
		.map((c) => c.replace(/!$/, ''))
		.join(' ');
}

/** The CSS of STATUS_COMPONENTS. */
export function componentsCss(): string {
	const rules = STATUS_COMPONENTS.map(({ selector, component, classes }) => `/* ${component} */\n${selector} {\n  @apply ${utilities(classes)};\n}`);
	return `/* written by vite/status-css.ts: do not edit */\n${rules.join('\n')}\n`;
}

export function statusComponents(): Plugin {
	return {
		name: 'cms:status-components',
		enforce: 'pre',
		buildStart() {
			mkdirSync(dirname(COMPONENTS_FILE), { recursive: true });
			writeFileSync(COMPONENTS_FILE, componentsCss());
		},
	};
}

/** Tailwind's property fallback without its condition: `@supports (…) { rules }` inside `@layer properties` becomes `rules`. */
export function unconditionalProperties(css: string): string {
	// the layer's block, not the statement that only names it (`@layer properties;`)
	const start = css.search(/@layer properties\s*\{/);
	if (start < 0) return css;
	const supports = css.indexOf('@supports', start);
	if (supports < 0) return css;
	const open = css.indexOf('{', supports);
	let depth = 0;
	for (let i = open; i < css.length; i++) {
		if (css[i] === '{') depth++;
		else if (css[i] === '}' && --depth === 0) return css.slice(0, supports) + css.slice(open + 1, i) + css.slice(i + 1);
	}
	return css;
}

/** The test Tailwind puts around a colour with color-mix(), after the colour without it. */
const COLOR_MIX = /@supports\s*\(color:\s*color-mix\(in lab,\s*red,\s*red\)\)\s*\{/g;

/**
 * Tailwind's fallbacks for browsers without color-mix() left out: each `@supports (color: color-mix(…))
 * { … }` becomes its content, and the fallback declaration just before it (the same property) goes.
 */
export function withoutColorMixFallbacks(css: string): string {
	let out = '';
	let from = 0;
	for (const m of css.matchAll(COLOR_MIX)) {
		if (m.index < from) continue;
		const open = m.index + m[0].length - 1;
		let depth = 0;
		let close = -1;
		for (let i = open; i < css.length && close < 0; i++) {
			if (css[i] === '{') depth++;
			else if (css[i] === '}' && --depth === 0) close = i;
		}
		if (close < 0) break;
		const inner = css.slice(open + 1, close);
		let before = css.slice(from, m.index);
		// one declaration right after its fallback (`color: x; @supports (…) { color: y }`): the fallback goes
		const prop = /^\s*(-*[\w-]+)\s*:[^;{}]*;?\s*$/.exec(inner)?.[1];
		if (prop !== undefined) {
			const fallback = new RegExp(`(^|[;{\\s])${prop}\\s*:[^;{}]*;\\s*$`).exec(before);
			if (fallback !== null) before = before.slice(0, fallback.index + (fallback[1] ?? '').length);
		}
		out += before + inner;
		from = close + 1;
	}
	return out + css.slice(from);
}

/** The oldest Chromium the sheet is written for: light-dark() (123) and color-mix() (111) stay as they are. Obsidian 1.13 (manifest.json's minAppVersion) runs a newer one. */
export const STATUS_TARGETS = { chrome: 123 << 16 };

/** Elements a shadow root never holds. */
const DOCUMENT_ONLY = new Set(['html', 'body']);

/**
 * The sheet without the declarations that a later one of the same property (and importance) in the same
 * rule overrides. Tailwind writes such pairs where two utilities meet in one rule (`content:
 * var(--tw-content)` once per after: utility, the `line-height` of text-sm before that of leading-tight),
 * and Lightning CSS keeps them when a value holds var(). The earlier one never applies: every value is one
 * the targets support (Lightning CSS parsed it for them), or holds var(), which never falls back to an
 * earlier declaration. PostCSS reads the nested rules Lightning CSS's visitor can't write back.
 */
export function withoutOverridden(css: string): string {
	const root = postcss.parse(css);
	root.walk((node) => {
		if (node.type !== 'rule' && node.type !== 'atrule') return;
		const seen = new Set<string>();
		const own = (node.nodes ?? []).filter((child): child is postcss.Declaration => child.type === 'decl');
		for (const decl of own.reverse()) {
			const key = `${decl.prop.toLowerCase()}${decl.important ? '!' : ''}`;
			if (seen.has(key)) decl.remove();
			else seen.add(key);
		}
	});
	return root.toString();
}

/** One minifying pass; `drop` lists custom properties to leave out. Returns the CSS and the custom properties it reads (`var()`). */
function pass(css: string, drop: ReadonlySet<string>): { css: string; reads: Set<string> } {
	const reads = new Set<string>();
	// the custom property being visited: its own name in its value (`--x: var(--x)`, as Tailwind's
	// @theme inline writes) is no read
	let within: string | null = null;
	const { code } = transform({
		filename: 'status.css',
		code: Buffer.from(css),
		minify: true,
		targets: STATUS_TARGETS,
		visitor: {
			Rule: {
				// a shadow root ignores @property
				property: () => [],
				// no element of a shadow root is <html> or <body>: the website's rules for them go
				style: (rule) => (rule.value.selectors.every((sel) => sel.length === 1 && sel[0]?.type === 'type' && DOCUMENT_ONLY.has(sel[0].name)) ? [] : undefined),
			},
			Declaration: (d) => {
				within = d.property === 'custom' ? d.value.name : null;
				return within !== null && drop.has(within) ? [] : undefined;
			},
			Variable: (v) => {
				if (v.name.ident !== within) reads.add(v.name.ident);
			},
		},
	});
	return { css: code.toString(), reads };
}

/**
 * The sheet for the status pages' shadow root: Tailwind's property fallback without its condition, no
 * @property, no color-mix() fallbacks, and no custom property that nothing reads (repeated until none is
 * left: a token may be read only by another unread one).
 */
export function shadowCss(css: string): string {
	let out = pass(withoutColorMixFallbacks(unconditionalProperties(css)), new Set());
	for (;;) {
		const defined = [...out.css.matchAll(/(?<![\w-])(--[\w-]+)\s*:/g)].map((m) => m[1] ?? '');
		const unread = new Set(defined.filter((name) => !out.reads.has(name)));
		if (unread.size === 0) return withoutOverridden(out.css);
		out = pass(out.css, unread);
	}
}

export function statusShadow(): Plugin {
	return {
		name: 'cms:status-shadow',
		enforce: 'post',
		generateBundle(_options, bundle) {
			for (const [name, file] of Object.entries(bundle)) {
				if (file.type === 'asset' && name.endsWith('.css')) file.source = shadowCss(String(file.source));
				else Reflect.deleteProperty(bundle, name);
			}
		},
	};
}
