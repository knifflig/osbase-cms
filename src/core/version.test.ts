import { expect, test } from 'vitest';
import { versionText } from './version';

test('a release shows its version, a development build also its commit', () => {
	expect(versionText('1.0.3', '')).toBe('Version: 1.0.3');
	expect(versionText('1.0.3', '  ')).toBe('Version: 1.0.3');
	expect(versionText('1.0.3', 'bbf35b7')).toBe('Version: 1.0.3 bbf35b7');
});
