// The plugin's status pages' stylesheet (src/status/status.css) into dist-status/status.css, apart from
// the website's build: none of the website's pages loads it, so its budgets don't change. See
// vite/status-css.ts.
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { statusComponents, statusShadow } from './vite/status-css.ts';

export default defineConfig({
	base: './',
	// Tailwind's optimizer and Vite's minifier are off: statusShadow minifies for Obsidian's Chromium
	plugins: [statusComponents(), tailwindcss({ optimize: false }), statusShadow()],
	build: {
		outDir: 'dist-status',
		emptyOutDir: true,
		copyPublicDir: false,
		target: 'chrome123',
		cssMinify: false,
		rollupOptions: {
			input: { status: 'src/status/status.css' },
			output: { assetFileNames: '[name][extname]' },
		},
	},
});
