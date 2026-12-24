import { describe, expect, it } from 'vitest';
import { languageName } from './names';

describe('languageName', () => {
	it('names a language in itself', () => {
		expect(languageName('de')).toBe('Deutsch');
	});
	it('falls back to the code for something that is not a language tag', () => {
		expect(languageName('not a tag!')).toBe('not a tag!');
	});
});
