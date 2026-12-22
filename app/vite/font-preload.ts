// Preloads the one font the first paint needs (the body face, Latin, variable weight), so text does not
// wait for the stylesheet to discover it. The font is emitted by the CSS (@fontsource-variable/schibsted-grotesk)
// under a hashed name; Vite preloads no fonts itself, so the link is added here from the bundle.
import type { Plugin } from 'vite';

export function fontPreload(match = /schibsted-grotesk-latin-wght-normal-[\w-]+\.woff2$/): Plugin {
	return {
		name: 'cms:font-preload',
		apply: 'build',
		transformIndexHtml: {
			order: 'post',
			handler(_html, ctx) {
				const file = Object.keys(ctx.bundle ?? {}).find((name) => match.test(name));
				if (!file) throw new Error(`No font matches ${match} in the build: update vite/font-preload.ts`);
				return [{ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `./${file}` }, injectTo: 'head' }];
			},
		},
	};
}
