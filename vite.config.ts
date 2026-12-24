// The website's build. base './' keeps asset URLs relative, and index.html's <base href> says where
// the site lives (the plugin's local server: "/"; a host: its base path), so deep links work.
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { bootInline } from './vite/boot-inline.ts';
import { fontPreload } from './vite/font-preload.ts';
import { formatOnly, precompileMessages } from './vite/precompile-messages.ts';
import { spaFiles } from './vite/spa-files.ts';
import { tailwindSources } from './vite/tailwind-sources.ts';

// the web app's own version: the footer's reference shows it when the config names no plugin version
const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

export default defineConfig({
	base: './',
	define: { __APP_VERSION__: JSON.stringify(version) },
	plugins: [tailwindSources(), bootInline(), precompileMessages(), react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss(), fontPreload(), spaFiles()],
	resolve: { alias: [formatOnly, { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) }] },
	// every browser of the es2023 target supports modulepreload: no polyfill in the first page
	build: { target: 'es2023', manifest: true, sourcemap: true, modulePreload: { polyfill: false } },
	test: {
		environment: 'happy-dom',
		setupFiles: ['src/test/setup.ts'],
		// use-intl runs through Vite in tests too, so its formatter is the precompiled-message one
		server: { deps: { inline: ['use-intl'] } },
		include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', 'vite/**/*.test.ts', 'e2e/**/*.test.ts'],
	},
});
