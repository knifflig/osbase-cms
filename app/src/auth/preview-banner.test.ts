import { describe, expect, it } from 'vitest';
import type { Resolved } from '@/cms/schemas';
import { crumb } from '@/test/cms';
import { previewOf } from './preview-banner';

const post = (crumb.resolve as unknown as Record<string, Extract<Resolved, { kind: 'entry' }>>)['/en/journal/sourdough-course/mix-the-dough'];

describe('the preview banner', () => {
	it('shows over a shared draft only: an editor\'s unpublished entry has a badge instead (the banner made the page jump)', () => {
		if (!post) throw new Error('fixture');
		expect(previewOf(post)).toBeNull();
		expect(previewOf({ ...post, entry: { ...post.entry, published: false } })).toBeNull();
		expect(previewOf({ ...post, entry: { ...post.entry, published: false }, shared: true } as Resolved)).toBe('shared');
		expect(previewOf({ kind: 'not-found' })).toBeNull();
		expect(previewOf(null)).toBeNull();
	});
});
