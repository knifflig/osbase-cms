import { describe, expect, it } from 'vitest';
import { publishStatus } from './status';

const now = Date.parse('2026-12-22T12:00:00Z');
const e = (over: Partial<Parameters<typeof publishStatus>[0]>) => ({ published: false, date: null, draft: null, expires: null, ...over });

describe('the publishing status of an entry', () => {
	it('is none for a published entry', () => expect(publishStatus(e({ published: true, draft: true }), now)).toBeNull());
	it('is draft when the note says so, also with a date to come', () => expect(publishStatus(e({ draft: true, date: '2027-01-01' }), now)).toBe('draft'));
	it('is scheduled while its date is to come', () => expect(publishStatus(e({ date: '2027-01-01' }), now)).toBe('scheduled'));
	it('is expired once its expiry has passed', () => expect(publishStatus(e({ date: '2026-01-01', expires: '2026-06-01' }), now)).toBe('expired'));
	it('is expired before scheduled when both apply', () => expect(publishStatus(e({ date: '2027-01-01', expires: '2026-06-01' }), now)).toBe('expired'));
	it('is scheduled for a date in the past that the CMS has not published yet', () => expect(publishStatus(e({ date: '2026-01-01' }), now)).toBe('scheduled'));
	it('is scheduled while its expiry is still to come', () => expect(publishStatus(e({ date: '2027-01-01', expires: '2027-06-01' }), now)).toBe('scheduled'));
	it('is draft for any other reason', () => expect(publishStatus(e({}), now)).toBe('draft'));
});
