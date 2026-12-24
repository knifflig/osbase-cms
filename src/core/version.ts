/**
 * The version the settings show: the plugin's version, and for a development build the short commit
 * hash, so a test version is told apart from the release users get. esbuild.config.mjs writes no
 * commit into the release build (`npm run build`), and none into a development build of the commit
 * that carries the version's tag.
 */
export function versionText(version: string, commit: string): string {
	const hash = commit.trim();
	return hash === '' ? `Version: ${version}` : `Version: ${version} ${hash}`;
}
