import { describe, expect, it } from 'vitest';
import { textDirection } from './direction';

describe('textDirection', () => {
	it('knows right-to-left languages', () => {
		expect(textDirection('ar')).toBe('rtl');
		expect(textDirection('de-CH')).toBe('ltr');
	});
	it('reads a language tag that is not one as left to right instead of throwing', () => {
		expect(textDirection('')).toBe('ltr');
		expect(textDirection('not a tag!')).toBe('ltr');
	});
});
