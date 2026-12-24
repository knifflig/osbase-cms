import { describe, expect, it, vi } from 'vitest';
import { mayBeScoped, scopedPage } from './scoped-pages';

const resolveScoped = vi.fn(async () => null);
vi.mock('@/views/scoped', () => ({ resolveScoped }));

describe('the lookup of base-scoped pages', () => {
	it('tells addresses with room for a base, a collection and a slug', () => {
		expect(mayBeScoped('/en/recipes/categories/bread')).toBe(true);
		expect(mayBeScoped('/recipes/categories/bread')).toBe(true);
		// three segments may be a site without a language prefix
		expect(mayBeScoped('/en/recipes/categories')).toBe(true);
		expect(mayBeScoped('/en/recipes')).toBe(false);
		expect(mayBeScoped('/en/nope')).toBe(false);
		expect(mayBeScoped('/')).toBe(false);
	});
	it('never loads the views’ resolver for a short address', async () => {
		const resolve = vi.fn();
		await expect(scopedPage('/en/nope', resolve)).resolves.toBeNull();
		expect(resolveScoped).not.toHaveBeenCalled();
		await scopedPage('/en/recipes/categories/bread', resolve);
		expect(resolveScoped).toHaveBeenCalledWith('/en/recipes/categories/bread', resolve);
	});
});
