import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');

describe('README', () => {
	// The badge shows GitHub's latest release, which Promote sets to the plugin's release only: no
	// prerelease (every push to main makes one) and no web app release (webapp-<v>).
	it('shows only the latest plugin release in the release badge', () => {
		const badge = /https:\/\/img\.shields\.io\/github\/v\/release\/[^"\s)]+/.exec(readme)?.[0];
		expect(badge).toBeDefined();
		expect(badge).not.toContain('include_prereleases');
		expect(badge).not.toContain('sort=semver');
	});
});
