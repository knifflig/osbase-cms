// A small least-recently-used map: reading or writing a key makes it the newest; past `max` keys the
// oldest goes. In memory only (the privacy rule: no storage for anonymous visitors).
// Own code: lru-cache and quick-lru were checked; both are bigger for features this needs none of (TTL,
// size accounting, disposal), and a Map, which keeps insertion order, already does the work.
export class Lru<K, V> {
	readonly #map = new Map<K, V>();
	constructor(readonly max: number) {
		if (max < 1) throw new RangeError('An Lru needs room for at least one entry');
	}

	get size(): number {
		return this.#map.size;
	}

	get(key: K): V | undefined {
		const value = this.#map.get(key);
		if (value !== undefined) {
			this.#map.delete(key);
			this.#map.set(key, value);
		}
		return value;
	}

	/** The value without making it the newest. */
	peek(key: K): V | undefined {
		return this.#map.get(key);
	}

	has(key: K): boolean {
		return this.#map.has(key);
	}

	set(key: K, value: V): this {
		this.#map.delete(key);
		this.#map.set(key, value);
		while (this.#map.size > this.max) this.#map.delete(this.#map.keys().next().value as K);
		return this;
	}

	delete(key: K): boolean {
		return this.#map.delete(key);
	}

	clear(): void {
		this.#map.clear();
	}

	keys(): IterableIterator<K> {
		return this.#map.keys();
	}
}
