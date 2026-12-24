// The publisher's renderer (src/export/render.tsx) as one Node module, dist/export/render.js, built after
// the client (npm run build): the app's views, messages and head manager with React's prerender, and
// every library bundled, so the file runs without node_modules. CSS imports render nothing (the snapshot
// uses the client build's stylesheet). Not part of the first page or its budgets (.size-limit.js reads
// the client's manifest only).
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { formatOnly, precompileMessages } from './vite/precompile-messages.ts';

const manifest = new URL('../../manifest.json', import.meta.url);
const version = (JSON.parse(readFileSync(existsSync(manifest) ? manifest : new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

/** Stylesheets as empty modules: Tailwind runs in the client build only. */
const noCss = (): Plugin => ({
	name: 'cms:export-no-css',
	enforce: 'pre',
	load: (id) => (/\.css($|\?)/.test(id) ? '' : null),
});

export default defineConfig({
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
