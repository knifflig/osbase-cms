// The plugin's status pages (the setup helper, "not on the website", "can't load": src/ui/views/status.ts
// in the plugin) in the website's design. `npm run build` builds src/status/status.css with this config
// into dist-status/status.css (committed: the plugin's own build and CI don't install the app), which the
// plugin's esbuild inlines as text into main.js and puts in a shadow root.
//
// - statusComponents writes src/status/generated/components.css before Tailwind runs: the status page's
//   classes, each with the classes of the app's component it looks like (@apply), taken from the
//   components' own class-variance-authority functions. So a change to the Button, the Badge or the Icon
//   tile reaches the status pages with the next build, and the two never drift apart.
// - statusShadow makes Tailwind's output work in a shadow root: Chromium ignores @property inside one,
//   so the initial values of Tailwind's --tw-* properties, which Tailwind gives only to browsers without
//   @property (`@layer properties { @supports (…) { … } }`), apply everywhere; and it leaves only the CSS
//   file in dist-status (a CSS entry also makes an empty script).
//
// What was checked first: Tailwind 4 has no shadow-root mode (@tailwindcss/vite 4.3.5) and no option to
// emit the property fallback unconditionally; Vite builds a CSS file as an entry of its own.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { iconTileVariants } from '../src/components/reui/icon-tile.tsx';
import { badgeVariants } from '../src/components/ui/badge.tsx';
import { buttonVariants } from '../src/components/ui/button-variants.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const COMPONENTS_FILE = join(ROOT, 'src', 'status', 'generated', 'components.css');

/** A status page class and the app component classes it gets. */
export const STATUS_COMPONENTS: ReadonlyArray<{ selector: string; component: string; classes: string }> = [
	// the page's icon: the Icon tile, soft, tinted by the page's kind (status.css sets the colour)
	{ selector: '.osbase-cms-status-icon', component: 'IconTile soft lg', classes: iconTileVariants({ variant: 'soft', size: 'lg' }) },
	// the buttons: the main one as the Button, the others as the outline Button
	{ selector: '.osbase-cms-status-button.is-cta', component: 'Button default lg', classes: buttonVariants({ variant: 'default', size: 'lg' }) },
	{ selector: '.osbase-cms-status-button:not(.is-cta)', component: 'Button outline lg', classes: buttonVariants({ variant: 'outline', size: 'lg' }) },
	// how far the setup is: the Badge (the website's own, components/ui/badge.tsx)
	{ selector: '.osbase-cms-status-count', component: 'Badge secondary', classes: badgeVariants({ variant: 'secondary' }) },
];

/** Class names that are markers, not utilities (`group/button`): @apply can't take them, and they style nothing. */
function utilities(classes: string): string {
	return classes
		.split(/\s+/)
		.filter((c) => c !== '' && !/^(group|peer)(\/|$)/.test(c))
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
	const start = css.indexOf('@layer properties');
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

export function statusShadow(): Plugin {
	return {
		name: 'cms:status-shadow',
		enforce: 'post',
		generateBundle(_options, bundle) {
			for (const [name, file] of Object.entries(bundle)) {
				if (file.type === 'asset' && name.endsWith('.css')) file.source = unconditionalProperties(String(file.source));
				else Reflect.deleteProperty(bundle, name);
			}
		},
	};
}
