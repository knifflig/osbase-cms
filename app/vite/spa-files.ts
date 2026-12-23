// The static host's files that depend on the build: 404.html, a copy of index.html, for hosts whose only
// fallback for unknown paths is a 404 page (GitHub Pages); the app routes from there. public/_redirects
// covers hosts with a real fallback (/* /index.html 200).
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export function spaFiles(): Plugin {
	let outDir = 'dist';
	return {
		name: 'cms:spa-files',
		apply: 'build',
		configResolved(config) {
			outDir = join(config.root, config.build.outDir);
		},
		writeBundle() {
			copyFileSync(join(outDir, 'index.html'), join(outDir, '404.html'));
		},
	};
}
