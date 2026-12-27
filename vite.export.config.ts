// The publisher as two Node modules in dist/export, built after the client (npm run build), each with every
// library bundled, so both run without node_modules (in the unpacked release zip):
// - the renderer (src/export/render.tsx), render.js: the app's views, messages and head manager with
//   React's prerender;
// - with --mode publish, the publisher itself (src/export/publish.ts), publish.js: the command line, with
//   happy-dom; it loads render.js beside it at run time, never bundles it. CSS imports render nothing (the snapshot
// uses the client build's stylesheet). Not part of the first page or its budgets (.size-limit.js reads
// the client's manifest only).
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { formatOnly, precompileMessages } from './vite/precompile-messages.ts';

// the web app's own version: the footer's reference shows it when the config names no plugin version
const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

/** Stylesheets as empty modules: Tailwind runs in the client build only. */
const noCss = (): Plugin => ({
	name: 'cms:export-no-css',
	enforce: 'pre',
	load: (id) => (/\.css($|\?)/.test(id) ? '' : null),
});

const renderer = defineConfig({
	define: { __APP_VERSION__: JSON.stringify(version) },
	plugins: [noCss(), precompileMessages(), react()],
	resolve: { alias: [formatOnly, { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) }] },
	publicDir: false,
	ssr: { noExternal: true, target: 'node' },
	build: {
		ssr: 'src/export/render.tsx',
		outDir: 'dist/export',
		emptyOutDir: true,
		target: 'node22',
		sourcemap: false,
		minify: true,
		rollupOptions: {
			output: { entryFileNames: 'render.js', inlineDynamicImports: true },
			// "use no memo" keeps the React Compiler out of the client build's shell; here it means nothing
			onwarn: (warning, warn) => (warning.code === 'MODULE_LEVEL_DIRECTIVE' ? undefined : warn(warning)),
		},
	},
});

/** The publisher: plain Node code, no React; built into the same folder after the renderer. */
const publisher = defineConfig({
	resolve: { alias: [{ find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) }] },
	publicDir: false,
	ssr: { noExternal: true, target: 'node' },
	build: {
		ssr: 'src/export/publish.ts',
		outDir: 'dist/export',
		emptyOutDir: false,
		target: 'node22',
		sourcemap: false,
		minify: true,
		rollupOptions: {
			// the renderer stays a file of its own beside publish.js, loaded at run time
			external: (id) => id === './render.js',
			output: { entryFileNames: 'publish.js', codeSplitting: false },
		},
	},
});

export default defineConfig(({ mode }) => (mode === 'publish' ? publisher : renderer));
