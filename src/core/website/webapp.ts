/**
 * The web app osBase CMS delivers, as the plugin pins it. The app lives on the orphan branch `webapp`
 * with a version line of its own: a push there makes the prerelease `webapp-<v>-pre.<n>`, the
 * workflow promote.yml (target webapp) the release `webapp-<v>` with byte-identical files; both carry
 * `website-<v>.zip` and its `.sha256` (the same names in both). main's `pkg/webapp/webapp.json` pins
 * one web app build, `{ "version": "1.0.0-pre.1" | "1.0.0", "sha256": "<hex>" }`
 * (`npm run webapp:pin`), and the release build writes both into main.js (esbuild.config.mjs). The
 * plugin pins the web app, not the web app the plugin: as a promoted release carries the same zip, the
 * hash names the build under both tags, and promoting the web app needs no new pin.
 *
 * Where a plugin downloads the pinned build from (webappSource), chosen by the plugin's own version
 * (the manifest version it runs as), so the same main.js serves both: a plugin prerelease
 * `x.y.z-pre.n` from `webapp-<pin version>`; a released plugin `x.y.z` only from a web app release,
 * `webapp-<releaseOf(pin version)>`. The pinned hash is checked either way. A development build serves
 * the local `./webapp` checkout's build and otherwise downloads like a prerelease.
 *
 * No imports: scripts/webapp-pin.mjs loads this file with Node's type stripping.
 */

/** A version of the plugin or the web app: `x.y.z` or the prerelease `x.y.z-pre.n`. */
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-pre\.(\d+))?$/;

/** Whether `version` is a release or prerelease version as the workflows make them. */
export function validVersion(version: string): boolean {
	return VERSION.test(version);
}

/** Whether `version` is a prerelease (`x.y.z-pre.n`). */
export function isPrerelease(version: string): boolean {
	return VERSION.exec(version)?.[4] !== undefined;
}

/** The version without its prerelease part: `1.0.0-pre.2` → `1.0.0`. */
export function releaseOf(version: string): string {
	return version.replace(/-pre\.\d+$/, '');
}

/**
 * The web app version whose release `webapp-<version>` a plugin of `pluginVersion` downloads the pinned
 * build `pinVersion` from (see above): the pin itself for a plugin prerelease, its release for a
 * released plugin. Null when either is no version.
 */
export function webappSource(pluginVersion: string, pinVersion: string): string | null {
	if (!validVersion(pluginVersion) || !validVersion(pinVersion)) return null;
	return isPrerelease(pluginVersion) ? pinVersion : releaseOf(pinVersion);
}

/** The release tag of a web app version: `webapp-<version>`. */
export function webappTag(version: string): string {
	return `webapp-${version}`;
}

/** The pinned web app (pkg/webapp/webapp.json). */
export interface PinnedWebapp {
	version: string;
	sha256: string;
}

/** The pin in `text`, if it is one: a valid version and a SHA-256 (64 hex digits, lower case). */
export function parsePin(text: string): PinnedWebapp | null {
	try {
		const v = JSON.parse(text) as Partial<Record<keyof PinnedWebapp, unknown>>;
		if (typeof v.version !== 'string' || typeof v.sha256 !== 'string') return null;
		return validVersion(v.version) && /^[0-9a-f]{64}$/.test(v.sha256) ? { version: v.version, sha256: v.sha256 } : null;
	} catch {
		// not JSON: no pin
		return null;
	}
}
