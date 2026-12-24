import { describe, expect, it } from 'vitest';
import { Lru } from './lru';

describe('Lru', () => {
	it('drops the least recently used key past its size; get makes a key the newest, peek does not', () => {
		const lru = new Lru<string, number>(2);
		lru.set('a', 1).set('b', 2);
		expect(lru.get('a')).toBe(1);
		lru.set('c', 3);
		expect([...lru.keys()]).toEqual(['a', 'c']);
		expect(lru.peek('a')).toBe(1);
		lru.set('d', 4);
		expect(lru.has('a')).toBe(false);
		expect(lru.size).toBe(2);
	});
	it('replaces a value and refreshes its place; delete and clear', () => {
		const lru = new Lru<string, number>(2);
		lru.set('a', 1).set('b', 2).set('a', 3).set('c', 4);
		expect([...lru.keys()]).toEqual(['a', 'c']);
		expect(lru.delete('a')).toBe(true);
		lru.clear();
		expect(lru.size).toBe(0);
		expect(() => new Lru(0)).toThrow(RangeError);
	});
});
