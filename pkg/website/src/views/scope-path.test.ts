import { describe, expect, it } from 'vitest';
import { matchScoped, postsLinking, scopedAddress, scopedTranslations } from './scope-path';

const row = (path: string, kind: 'entry' | 'listing', area: string, base: string, lang = 'en') => ({ path, kind, area, base, lang });
const rows = [
	row('/en/recipes', 'listing', 'content', 'recipes'),
	row('/en/recipes/focaccia', 'entry', 'content', 'recipes'),
	row('/en/journal', 'listing', 'content', 'posts'),
	row('/en/categories', 'listing', 'collection', 'categories'),
	row('/en/categories/bread', 'entry', 'collection', 'categories'),
	row('/en/categories/bread/sourdough', 'entry', 'collection', 'categories'),
	row('/en/authors/mia', 'entry', 'collection', 'authors'),
	row('/en/about', 'entry', 'page', 'pages'),
	row('/de/rezepte', 'listing', 'content', 'recipes', 'de'),
	row('/de/kategorien/brot', 'entry', 'collection', 'categories', 'de'),
	// a recipe whose slug is the collection's route
	row('/en/recipes/categories', 'entry', 'content', 'recipes'),
];
const prefixes: Record<string, string> = { en: '/en', de: '/de' };
const match = (path: string) => matchScoped(path, rows, (lang) => prefixes[lang]);

describe('base-scoped collection addresses', () => {
	it('finds the base, the collection and the entry', () => {
		expect(match('/en/recipes/categories/bread')).toEqual({ lang: 'en', base: 'recipes', overview: '/en/recipes', collection: 'categories', target: '/en/categories/bread' });
		expect(match('/en/journal/categories/bread')?.base).toBe('posts');
		expect(match('/de/rezepte/kategorien/brot')?.target).toBe('/de/kategorien/brot');
	});

	it('takes the whole rest of the address for a nested entry', () => {
		expect(match('/en/recipes/categories/bread/sourdough')?.target).toBe('/en/categories/bread/sourdough');
	});

	it('leaves a real entry at the address alone', () => {
		expect(match('/en/recipes/categories')).toBeNull();
		expect(match('/en/recipes/focaccia')).toBeNull();
	});

	it('knows nothing of unknown parts', () => {
		expect(match('/en/cakes/categories/bread')).toBeNull(); // no such base
		expect(match('/en/recipes/categories/rye')).toBeNull(); // no such entry
		expect(match('/en/recipes/about')).toBeNull(); // a page, not a collection entry
		expect(match('/en/recipes/kategorien/brot')).toBeNull(); // another language's entry
		expect(match('/en/categories/bread')).toBeNull(); // the entry's own address
		expect(matchScoped('/en/recipes/categories/bread', rows, () => undefined)).toBeNull(); // no prefix known
	});

	it('works without a language prefix', () => {
		const plain = [row('/recipes', 'listing', 'content', 'recipes'), row('/categories/bread', 'entry', 'collection', 'categories')];
		expect(matchScoped('/recipes/categories/bread', plain, () => '')?.target).toBe('/categories/bread');
		expect(scopedAddress('/recipes', '/categories/bread', '')).toBe('/recipes/categories/bread');
	});

	it('composes the address of an entry under a base', () => {
		expect(scopedAddress('/en/recipes', '/en/categories/bread/sourdough', '/en')).toBe('/en/recipes/categories/bread/sourdough');
		expect(scopedAddress('/en/recipes', '/de/kategorien/brot', '/en')).toBe('/de/kategorien/brot');
	});

	it('finds the posts that link to an entry through one link property', () => {
		const posts = [
			{ path: '/a', relations: { category: [{ path: '/en/categories/bread' }], authors: [{ path: '/en/authors/mia' }] } },
			{ path: '/b', relations: { category: [{ path: '/en/categories/bread/sourdough' }, { path: null }] } },
			{ path: '/c', relations: null },
		];
		expect(postsLinking(posts, '/en/categories/bread', 'category').map((p) => p.path)).toEqual(['/a']);
		expect(postsLinking(posts, '/en/authors/mia', 'category')).toEqual([]);
		expect(postsLinking(posts, '/en/categories/pastry', 'category')).toEqual([]);
	});

	it('puts the translations under the same base, or leaves them where the base has no overview', () => {
		const self = { lang: 'en', path: '/en/recipes/categories/bread' };
		expect(scopedTranslations({ de: '/de/kategorien/brot', fr: '/fr/categories/pain' }, 'recipes', self, rows, (lang) => ({ ...prefixes, fr: '/fr' })[lang])).toEqual({
			en: '/en/recipes/categories/bread',
			de: '/de/rezepte/kategorien/brot',
			fr: '/fr/categories/pain',
		});
		expect(scopedTranslations({ de: '/de/kategorien/brot' }, 'posts', self, rows, (lang) => prefixes[lang])).toEqual({ en: self.path, de: '/de/kategorien/brot' });
		expect(scopedTranslations(null, 'recipes', self, rows, (lang) => prefixes[lang])).toEqual({ en: self.path });
	});
});
