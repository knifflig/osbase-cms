import { describe, expect, it } from 'vitest';
import { isPrerelease, parsePin, releaseOf, validVersion, webappAllowed, webappTag } from '../../../src/core/website/webapp';

describe('the pinned web app', () => {
	it('versions are x.y.z or the prerelease x.y.z-pre.n', () => {
		for (const v of ['1.0.0', '1.0.0-pre.1', '10.20.30-pre.12']) expect(validVersion(v)).toBe(true);
		for (const v of ['1.0', 'v1.0.0', '1.0.0-pre1', '1.0.0-rc.1', '1.0.0-pre.', '', 'webapp-1.0.0']) expect(validVersion(v)).toBe(false);
		expect(isPrerelease('1.0.0-pre.2')).toBe(true);
		expect(isPrerelease('1.0.0')).toBe(false);
		expect(isPrerelease('1.0.0-rc.1')).toBe(false);
		expect(releaseOf('1.0.0-pre.10')).toBe('1.0.0');
		expect(releaseOf('1.0.0')).toBe('1.0.0');
		expect(webappTag('1.0.0-pre.1')).toBe('webapp-1.0.0-pre.1');
	});

	it('a released plugin uses only released web apps; a plugin prerelease any', () => {
		expect(webappAllowed('1.1.1', '1.0.0')).toBe(true);
		expect(webappAllowed('1.1.1', '1.0.0-pre.1')).toBe(false);
		expect(webappAllowed('1.1.1-pre.1', '1.0.0-pre.1')).toBe(true);
		expect(webappAllowed('1.1.1-pre.1', '1.0.0')).toBe(true);
		// what is no version is never allowed
		expect(webappAllowed('1.1', '1.0.0')).toBe(false);
		expect(webappAllowed('1.1.1-pre.1', 'latest')).toBe(false);
	});

	it('reads pkg/webapp/webapp.json', () => {
		const sha256 = 'a'.repeat(64);
		expect(parsePin(JSON.stringify({ version: '1.0.0-pre.1', sha256 }))).toEqual({ version: '1.0.0-pre.1', sha256 });
		expect(parsePin(JSON.stringify({ version: '1.0.0', sha256: 'A'.repeat(64) }))).toBeNull();
		expect(parsePin(JSON.stringify({ version: '1.0', sha256 }))).toBeNull();
		expect(parsePin(JSON.stringify({ version: 1, sha256 }))).toBeNull();
		expect(parsePin('{')).toBeNull();
	});
});
