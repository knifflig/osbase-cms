/** A stylesheet bundled as text (esbuild.config.mjs, loader `.css: text`): only app/dist-status/status.css. */
declare module '*.css' {
	const text: string;
	export default text;
}
