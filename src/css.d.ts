/** A stylesheet bundled as text (esbuild.config.mjs, loader `.css: text`): only pkg/website/dist-status/status.css. */
declare module '*.css' {
	const text: string;
	export default text;
}
