/** A stylesheet bundled as text (esbuild.config.mjs, loader `.css: text`): only pkg/webapp/status.css (the pinned web app's status/status.css). */
declare module '*.css' {
	const text: string;
	export default text;
}
