import { afterEach, describe, expect, it } from 'vitest';
import type { Resolved } from './schemas';
import { forgetShapes, rememberShapes, shapeOf } from './shapes';

const entry = (e: Record<string, unknown>) => ({ kind: 'entry', entry: { path: '/en/x', post: null, next: null, prev: null, ...e } }) as unknown as Resolved;

afterEach(forgetShapes);

describe('shapeOf', () => {
	it('takes the shape from the answer', () => {
		expect(shapeOf('/en/x', entry({ area: 'content' }))).toBe('post');
		expect(shapeOf('/en/x', entry({ area: 'content', post: '/en/book' }))).toBe('book');
		expect(shapeOf('/en/x', entry({ area: 'page' }))).toBe('page');
		expect(shapeOf('/en/x', entry({ area: 'collection' }))).toBe('collection');
		expect(shapeOf('/en/x', { kind: 'listing' } as Resolved)).toBe('listing');
		expect(shapeOf('/en/x', { kind: 'not-found' } as Resolved)).toBe('generic');
	});
	it('else from cms_paths rows, else generic', () => {
		expect(shapeOf('/en/recipes')).toBe('generic');
		rememberShapes([
			{ path: '/en/recipes', kind: 'listing', area: 'content' },
			{ path: '/en/recipes/focaccia', kind: 'entry', area: 'content' },
			{ path: '/en/authors/mia', kind: 'entry', area: 'collection' },
		]);
		expect(shapeOf('/en/recipes')).toBe('listing');
		expect(shapeOf('/en/recipes/focaccia')).toBe('post');
		expect(shapeOf('/en/authors/mia')).toBe('collection');
	});
});
