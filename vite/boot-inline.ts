// Puts the boot script (src/boot/inline.ts and what it imports) into index.html as one inline, minified
// classic script, in place of <!--cms:boot-->, so it runs before the app's bundle is even requested.
// Checked first: Vite inlines no TypeScript into HTML by itself (an inline <script type="module"> stays a
// module, which waits for parsing, and `?raw` does not compile); its own build() in library mode (IIFE)
// does, so that is what runs here. Fails the build when the script outgrows its budget.
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'vite';

const ENTRY = fileURLToPath(new URL('../src/boot/inline.ts', import.meta.url));
const MARK = '<!--cms:boot-->';

/**
 * The boot script's budget: bytes minified and gzipped (as served); it sits in every page's HTML. 2450
 * minified since its requests and elements go through src/lib/http.ts and src/lib/dom.ts (2404 bytes,
 * about 1300 gzipped, at the change); 2800 since it asks cms_api_version() first and names the vault id
 * by API major (src/cms/naming.ts: 2714 bytes, 1422 gzipped, at the change). The gzip budget is unchanged.
 */
export const BOOT_BUDGET = { minified: 2800, gzip: 1536 };

export async function compileBoot(): Promise<string> {
	const output = await build({
		configFile: false,
		logLevel: 'silent',
		resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
		build: {
			write: false,
			target: 'es2022',
			minify: true,
			lib: { entry: ENTRY, formats: ['iife'], name: 'cmsBoot', fileName: 'boot' },
		},
	});
	const result = Array.isArray(output) ? output[0] : output;
	if (!result || !('output' in result)) throw new Error('The boot script did not compile');
	const chunk = result.output.find((o) => o.type === 'chunk');
	if (!chunk || chunk.type !== 'chunk') throw new Error('The boot script did not compile');
	return chunk.code.trim().replace(/^var cmsBoot=/, '');
}

export function bootInline(): Plugin {
	let code: Promise<string> | undefined;
	return {
		name: 'cms:boot-inline',
		async transformIndexHtml(html) {
			if (!html.includes(MARK)) throw new Error(`index.html has no ${MARK}`);
			code ??= compileBoot();
			const js = await code;
			const gzip = gzipSync(js).length;
			if (js.length > BOOT_BUDGET.minified || gzip > BOOT_BUDGET.gzip) {
				throw new Error(`The boot script is ${js.length} bytes (${gzip} gzipped), over its budget (${BOOT_BUDGET.minified}, ${BOOT_BUDGET.gzip} gzipped)`);
			}
			return html.replace(MARK, `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
		},
		handleHotUpdate({ file }) {
			if (file.includes('/src/boot/')) code = undefined;
		},
	};
}
