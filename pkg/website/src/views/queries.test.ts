import { describe, expect, it } from 'vitest';
import type { MediaRow } from '@/cms/schemas';
import { linkedPeople, toCards } from './cards';
import { categoriesWithPosts, listingTitle, newestFirst, postTree, relatedPosts, sentenceCase, storageKeys } from './queries';
import type { ListEntry } from './rows';

const e = (path: string, r: Partial<ListEntry> = {}): ListEntry =>
	({ area: 'content', base: 'posts', lang: 'en', slug: path.split('/').at(-1), path, title: path, meta_title: null, description: null, excerpt: null, date: null, updated: null, published: true, featured: null, noindex: null, canonical: null, order: null, position: null, depth: 0, tags: null, cover: null, cover_alt: null, banner: null, banner_alt: null, og_image: null, icon: null, parent: null, prev: null, next: null, post: null, post_title: null, same: null, relations: null, translations: null, body: null, data: null, word_count: null, reading_time: null, ...r }) as ListEntry;
const cat = (path: string) => ({ category: [{ path, slug: path, title: path }] });

describe('what the views work out', () => {
	it('sorts newest first, undated last', () => {
		const list = [e('/b'), e('/a', { date: '2026-01-01' }), e('/c', { date: '2026-02-01' })].sort(newestFirst);
		expect(list.map((x) => x.path)).toEqual(['/c', '/a', '/b']);
	});

	it('orders a blog\'s categories as the collection does, only those with posts', () => {
		const items = [e('/cat/bread', { area: 'collection', position: 2 }), e('/cat/pastry', { area: 'collection', position: 1 }), e('/cat/bread/sour', { area: 'collection', position: 1, parent: '/cat/bread' }), e('/cat/empty', { area: 'collection', position: 0 })];
		const posts = [e('/p1', { relations: cat('/cat/bread/sour') }), e('/p2', { relations: cat('/cat/bread') }), e('/p3', { relations: cat('/cat/pastry') })];
		expect(categoriesWithPosts(posts, items).map((c) => c.path)).toEqual(['/cat/pastry', '/cat/bread', '/cat/bread/sour']);
		expect(categoriesWithPosts([e('/x')], items)).toEqual([]);
	});

	it('picks related posts: shared categories first, one page per post, never the own post', () => {
		const entry = e('/book/ch1', { post: '/book', relations: cat('/c/bread') });
		const pages = [entry, e('/book', { post: '/book' }), e('/new', { date: '2026-03-01' }), e('/bread1', { date: '2025-01-01', relations: cat('/c/bread') }), e('/other/a', { post: '/other', date: '2026-02-01' }), e('/other/b', { post: '/other', date: '2026-02-02' })];
		expect(relatedPosts(entry, pages, 3).map((p) => p.path)).toEqual(['/bread1', '/new', '/other/b']);
		expect(relatedPosts(entry, pages, 0)).toEqual([]);
	});

	it('builds a multipage post\'s tree in reading order, and none for a single post', () => {
		const pages = [e('/book', { post: '/book' }), e('/book/b', { post: '/book', position: 2 }), e('/book/a', { post: '/book', position: 1 }), e('/book/a/x', { post: '/book', parent: '/book/a' })];
		const tree = postTree('/book', pages);
		expect(tree?.[0]?.entry.path).toBe('/book');
		expect(tree?.[0]?.children.map((n) => n.entry.path)).toEqual(['/book/a', '/book/b']);
		expect(tree?.[0]?.children[0]?.children.map((n) => n.entry.path)).toEqual(['/book/a/x']);
		expect(postTree('/single', [e('/single')])).toBeNull();
	});

	it('names listings and properties, and keeps only storage keys', () => {
		expect(listingTitle({ title: null, base: 'posts' })).toBe('Posts');
		expect(listingTitle({ title: 'Journal', base: 'posts' })).toBe('Journal');
		expect(sentenceCase('reading-list')).toBe('Reading list');
		expect(storageKeys(['b/x.jpg', 'https://x.example/a.png', null, 'a/y.png', 'b/x.jpg'])).toEqual(['a/y.png', 'b/x.jpg']);
	});

	it('makes cards and people with their images', () => {
		const media = new Map([['k/c.jpg', { key: 'k/c.jpg' } as MediaRow]]);
		const [card] = toCards([e('/book/ch', { post: '/book', post_title: 'Book', cover: 'k/c.jpg', cover_alt: 'Alt', excerpt: 'Ex', relations: cat('/c') })], media);
		expect(card).toMatchObject({ path: '/book/ch', description: 'Ex', postTitle: 'Book', imageAlt: 'Alt', category: { path: '/c' } });
		expect(card?.image?.key).toBe('k/c.jpg');
		const people = linkedPeople({ relations: { authors: [{ path: '/a/mia', slug: 'mia', title: 'Mia' }, { path: null, slug: 'x', title: 'X' }] } }, 'authors', [e('/a/mia', { cover: 'k/c.jpg', description: 'Baker' })], media);
		expect(people).toEqual([
			{ title: 'Mia', path: '/a/mia', description: 'Baker', image: media.get('k/c.jpg') },
			{ title: 'X', path: null, description: null, image: undefined },
		]);
	});
});
