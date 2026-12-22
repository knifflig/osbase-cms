/**
 * The version the settings show: the plugin's version, and for a build that is not the release tag's
 * own commit (a development build) the short commit hash, so a test version is told apart from the
 * release users get. esbuild.config.mjs leaves the hash out when HEAD carries the version's tag.
 */
export function versionText(version: string, commit: string): string {
	const hash = commit.trim();
	return hash === '' ? `Version: ${version}` : `Version: ${version} ${hash}`;
}
