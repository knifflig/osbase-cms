/**
 * What esbuild.config.mjs writes into main.js (esbuild `define`):
 *  - `__WEBSITE_SHA256__`: the SHA-256 of `website-<version>.zip` of this release (release.yml builds
 *    the zip first); '' in a development build;
 *  - `__WEBSITE_DEV_DIST__`: a development build's absolute path of `app/dist` in its checkout, where
 *    the website is used from instead of a download; '' in a release build.
 * Outside esbuild (the tests) both are ''.
 */
declare const __WEBSITE_SHA256__: string | undefined;
declare const __WEBSITE_DEV_DIST__: string | undefined;

export interface BuildInfo {
	sha256: string;
	devDist: string;
}

export const BUILD_INFO: BuildInfo = {
	sha256: typeof __WEBSITE_SHA256__ === 'string' ? __WEBSITE_SHA256__ : '',
	devDist: typeof __WEBSITE_DEV_DIST__ === 'string' ? __WEBSITE_DEV_DIST__ : '',
};
