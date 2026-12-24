// Precompiles the ICU messages (src/messages/*.json) at build time, so the browser needs only use-intl's
// small formatter instead of intl-messageformat's parser. Checked first: use-intl (4.16) supports exactly
// this (next-intl's `precompile` option does the same): its core imports `use-intl/format-message`, which
// is aliased to `use-intl/format-message/format-only`, and the messages are compiled with
// @eloqnt/icu-minify/compile. Only the wiring is own code.
import compile from '@eloqnt/icu-minify/compile';
import { readFileSync } from 'node:fs';
import type { Alias, Plugin } from 'vite';

type Tree = { [key: string]: string | Tree };

export function compileTree(tree: Tree): unknown {
	return Object.fromEntries(Object.entries(tree).map(([key, value]) => [key, typeof value === 'string' ? compile(value) : compileTree(value)]));
}

/** The alias that makes use-intl format precompiled messages. */
export const formatOnly: Alias = { find: /^use-intl\/format-message$/, replacement: 'use-intl/format-message/format-only' };

export function precompileMessages(match = /\/src\/messages\/[^/]+\.json$/): Plugin {
	return {
		name: 'cms:precompile-messages',
		enforce: 'pre',
		load(id) {
			const file = id.split('?')[0] ?? id;
			if (!match.test(file)) return null;
			return JSON.stringify(compileTree(JSON.parse(readFileSync(file, 'utf8')) as Tree));
		},
	};
}
