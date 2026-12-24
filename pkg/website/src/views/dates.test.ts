import { describe, expect, it } from 'vitest';
import { formatDate, shownUpdate } from './dates';

describe('dates', () => {
	it('formats in the language, in UTC', () => {
		expect(formatDate('2026-11-14T23:30:00-02:00', 'en')).toBe('November 15, 2026');
		expect(formatDate('2026-11-14T07:30:00Z', 'de')).toBe('14. November 2026');
	});

	it('shows Updated only on a later day than the publish date', () => {
		expect(shownUpdate({ date: '2026-11-14T07:30:00Z', updated: '2026-11-14T22:00:00Z' })).toBeNull();
		expect(shownUpdate({ date: '2026-11-14T07:30:00Z', updated: '2026-11-15T00:10:00Z' })).toBe('2026-11-15T00:10:00Z');
		expect(shownUpdate({ date: '2026-11-14T07:30:00Z', updated: '2026-11-13T00:00:00Z' })).toBeNull();
		expect(shownUpdate({ date: null, updated: '2026-11-13T00:00:00Z' })).toBe('2026-11-13T00:00:00Z');
		expect(shownUpdate({ date: '2026-11-14T07:30:00Z', updated: null })).toBeNull();
	});

	it('compares days in the given time zone', () => {
		// 23:00 UTC on the 14th is the 15th in Berlin; 07:30 UTC is still the 14th
		expect(shownUpdate({ date: '2026-11-14T07:30:00Z', updated: '2026-11-14T23:00:00Z' }, 'Europe/Berlin')).toBe('2026-11-14T23:00:00Z');
	});
});
