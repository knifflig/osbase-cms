import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Resolved } from '@/cms/schemas';
import { resolveScoped } from './scoped';

const row = (path: string, kind: 'entry' | 'listing', area: string, base: string, lang = 'en') => ({ path, kind, area, base, lang });
const rows = [
	row('/en/recipes', 'listing', 'content', 'recipes'),
	row('/en/journal', 'listing', 'content', 'posts'),
	row('/de/rezepte', 'listing', 'content', 'recipes', 'de'),
	row('/en/categories/bread', 'entry', 'collection', 'categories'),
	row('/en/categories/pastry', 'entry', 'collection', 'categories'),
	row('/en/authors/x', 'entry', 'collection', 'authors'),
	row('/de/kategorien/brot', 'entry', 'collection', 'categories', 'de'),
];
const posts: Record<string, { path: string; relations: Record<string, { path: string }[]> }[]> = {
	recipes: [{ path: '/en/recipes/focaccia', relations: { category: [{ path: '/en/categories/bread' }], authors: [{ path: '/en/authors/x' }] } }],
	posts: [{ path: '/en/journal/croissants', relations: { category: [{ path: '/en/categories/pastry' }] } }],
};

vi.mock('./data', () => ({
	paths: async () => rows,
	entries: async ({ base }: { base: string }) => posts[base] ?? [],
	derived: (_key: string, run: () => unknown) => run(),
}));
vi.mock('@/cms/client', () => ({ cms: () => ({ shell: () => ({ sites: [{ lang: 'en', prefix: '/en' }, { lang: 'de', prefix: '/de' }] }) }) }));

const resolve = vi.fn(async (path: string) => ({ kind: 'entry', lang: 'en', entry: { path, area: 'collection', translations: path === '/en/categories/bread' ? { de: '/de/kategorien/brot' } : null } }) as unknown as Resolved);

beforeEach(() => resolve.mockClear());

describe('a collection entry under a content base', () => {
	it('is the category with the base, its translations under the same base', async () => {
		const page = await resolveScoped('/en/recipes/categories/bread', resolve);
		expect(page).toMatchObject({ scope: { base: 'recipes', target: '/en/categories/bread', translations: { en: '/en/recipes/categories/bread', de: '/de/rezepte/kategorien/brot' } } });
	});
	it('is not found for a category none of the base’s posts is in', async () => {
		expect(await resolveScoped('/en/recipes/categories/pastry', resolve)).toBeNull();
		expect(await resolveScoped('/en/journal/categories/bread', resolve)).toBeNull();
		expect(resolve).not.toHaveBeenCalled();
	});
	it('is not found for an entry the base’s posts link through another property', async () => {
		expect(await resolveScoped('/en/recipes/authors/x', resolve)).toBeNull();
	});
});
