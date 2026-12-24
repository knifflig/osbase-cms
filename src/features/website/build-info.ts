/**
 * What esbuild.config.mjs writes into main.js (esbuild `define`):
 *  - `__WEBAPP_VERSION__` and `__WEBAPP_SHA256__`: the web app pinned in the committed
 *    pkg/webapp/webapp.json (`npm run webapp:pin`), its version and the SHA-256 of its zip; the
 *    plugin downloads `website-<v>.zip` from the web app release its version picks (webappSource in
 *    src/core/website/webapp.ts);
 *  - `__WEBSITE_DEV_DIST__`: a development build's absolute path of `webapp/dist`, the build of the
 *    checkout's `./webapp` worktree (branch `webapp`), where the website is used from instead of a
 *    download; '' in a release build;
 *  - `__PLUGIN_COMMIT__`: the short commit hash a development build's settings show next to the
 *    version; '' in a release build.
 * So the release build depends on committed files only and gives the same main.js anywhere.
 * Outside esbuild (the tests) all are ''.
 */
declare const __WEBAPP_VERSION__: string | undefined;
declare const __WEBAPP_SHA256__: string | undefined;
declare const __WEBSITE_DEV_DIST__: string | undefined;
declare const __PLUGIN_COMMIT__: string | undefined;

export interface BuildInfo {
	/** The pinned web app's version ('' when none is pinned). */
	webapp: string;
	/** The SHA-256 of the pinned web app's zip. */
	sha256: string;
	devDist: string;
}

export const BUILD_INFO: BuildInfo = {
	webapp: typeof __WEBAPP_VERSION__ === 'string' ? __WEBAPP_VERSION__ : '',
	sha256: typeof __WEBAPP_SHA256__ === 'string' ? __WEBAPP_SHA256__ : '',
	devDist: typeof __WEBSITE_DEV_DIST__ === 'string' ? __WEBSITE_DEV_DIST__ : '',
};

/** The commit of this build ('' for a release, see above). */
export const PLUGIN_COMMIT: string = typeof __PLUGIN_COMMIT__ === 'string' ? __PLUGIN_COMMIT__ : '';
