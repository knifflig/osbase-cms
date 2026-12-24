// The category tabs of a content base in one language (data.ts reads, queries.ts works them out).
import { derived, entries } from './data';
import { categoriesWithPosts } from './queries';

export function categoryTabs(base: string, lang: string): Promise<{ path: string; title: string }[]> {
	return derived(`categories?${lang}\n${base}`, async () => {
		const [posts, items] = await Promise.all([entries({ area: 'content', base, lang }), entries({ area: 'collection', lang })]);
		return categoriesWithPosts(posts, items).map((c) => ({ path: c.path, title: c.title }));
	});
}
