// The website's build. base './' keeps asset URLs relative, and index.html's <base href> says where
// the site lives (the plugin's local server: "/"; a host: its base path), so deep links work.
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	base: './',
	plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
	resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
	build: { target: 'es2023', manifest: true, sourcemap: true },
	test: { environment: 'happy-dom', include: ['src/**/*.test.{ts,tsx}'] },
});
