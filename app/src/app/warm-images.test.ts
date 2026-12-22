import { describe, expect, it, vi } from 'vitest';
import { estimateBytes, imageWarmer, loadImage, type ImageJob, type Limits } from './warm-images';

const job = (key: string, tier: number, { url = `https://cdn.test/${key}`, estimate = 1000 }: { url?: string | null; estimate?: number } = {}): ImageJob => ({
	key,
	tier,
	url: () => Promise.resolve(url),
	estimate,
});

/** A queue with idle time at once and loads the test sees in the order they start. */
function harness({ limits = { count: 100, bytes: 1e9 }, slow = () => false, busy = () => false, bytes = (): number | null => 0, concurrency = 1 }: { limits?: Limits; slow?: () => boolean; busy?: () => boolean; bytes?: (url: string) => number | null; concurrency?: number } = {}) {
	const loaded: string[] = [];
	const warmer = imageWarmer({
		load: (url) => {
			loaded.push(url.replace('https://cdn.test/', ''));
			return Promise.resolve(bytes(url));
		},
		idle: (fn) => void Promise.resolve().then(fn),
		wait: () => new Promise((r) => setTimeout(r, 1)),
		busy,
		slow,
		limits,
		concurrency,
	});
	return { warmer, loaded };
}

describe('imageWarmer', () => {
	it('loads the lowest tier first, in the order added within a tier, each file once', async () => {
		const { warmer, loaded } = harness();
		warmer.add([job('rest-a', 3), job('cover-other', 2), job('own-lazy', 0), job('cover-linked', 1), job('rest-b', 3), job('own-lazy', 0)]);
		await warmer.settled();
		expect(loaded).toEqual(['own-lazy', 'cover-linked', 'cover-other', 'rest-a', 'rest-b']);
		// a file added again later is not loaded again
		warmer.add([job('cover-linked', 1)]);
		await warmer.settled();
		expect(loaded).toHaveLength(5);
	});

	it('takes a lower tier added while it runs before the rest of the queue', async () => {
		const { warmer, loaded } = harness();
		warmer.add([job('a', 3), job('b', 3), job('c', 3)]);
		warmer.add([job('first', 1)]);
		await warmer.settled();
		expect(loaded.indexOf('first')).toBeLessThan(loaded.indexOf('b'));
	});

	it('loads two at a time', async () => {
		let open = 0;
		let most = 0;
		const warmer = imageWarmer({
			load: async () => {
				open += 1;
				most = Math.max(most, open);
				await new Promise((r) => setTimeout(r, 2));
				open -= 1;
				return 10;
			},
			idle: (fn) => void Promise.resolve().then(fn),
			busy: () => false,
			slow: () => false,
			limits: { count: 100, bytes: 1e9 },
		});
		warmer.add(['a', 'b', 'c', 'd', 'e'].map((k) => job(k, 1)));
		await warmer.settled();
		expect(most).toBe(2);
		expect(warmer.spent().count).toBe(5);
	});

	it('stops at the cap of images a visit', async () => {
		const { warmer, loaded } = harness({ limits: { count: 3, bytes: 1e9 } });
		warmer.add(['a', 'b', 'c', 'd', 'e'].map((k) => job(k, 2)));
		await warmer.settled();
		expect(loaded).toEqual(['a', 'b', 'c']);
		expect(warmer.open()).toBe(false);
		warmer.add([job('f', 0)]);
		await warmer.settled();
		expect(loaded).toHaveLength(3);
	});

	it('stops at the cap of bytes, counting the estimate when the browser does not say', async () => {
		const { warmer, loaded } = harness({ limits: { count: 100, bytes: 2500 }, bytes: (url) => (url.endsWith('/sized') ? 2000 : 0) });
		warmer.add([job('sized', 1), job('unsized', 1, { estimate: 600 }), job('late', 1)]);
		await warmer.settled();
		expect(loaded).toEqual(['sized', 'unsized']);
		expect(warmer.spent()).toEqual({ count: 2, bytes: 2600 });
	});

	it('does not count an image that was in already, nor one that cannot load', async () => {
		const { warmer, loaded } = harness({ bytes: (url) => (url.endsWith('in') ? null : 5) });
		warmer.add([job('in', 0), job('unsigned', 1, { url: null }), job('new', 1)]);
		await warmer.settled();
		expect(loaded).toEqual(['in', 'new']);
		expect(warmer.spent()).toEqual({ count: 1, bytes: 5 });
	});

	it('goes on after a load that fails', async () => {
		const warmer = imageWarmer({
			load: (url) => (url.endsWith('bad') ? Promise.reject(new Error('404')) : Promise.resolve(1)),
			idle: (fn) => void Promise.resolve().then(fn),
			busy: () => false,
			slow: () => false,
			limits: { count: 10, bytes: 1e9 },
		});
		warmer.add([job('bad', 0), job('good', 0)]);
		await warmer.settled();
		expect(warmer.spent().count).toBe(1);
	});

	it('stops with Save-Data or 2G, and when stopped', async () => {
		let slow = false;
		const { warmer, loaded } = harness({ slow: () => slow, bytes: () => {
			slow = true;
			return 1;
		} });
		warmer.add([job('a', 1), job('b', 1), job('c', 1)]);
		await warmer.settled();
		expect(loaded).toEqual(['a']);

		const other = harness();
		other.warmer.stop();
		other.warmer.add([job('x', 0)]);
		await other.warmer.settled();
		expect(other.loaded).toEqual([]);
	});

	it('waits while a navigation loads', async () => {
		let busy = true;
		const { warmer, loaded } = harness({ busy: () => busy });
		warmer.add([job('a', 1)]);
		await new Promise((r) => setTimeout(r, 10));
		expect(loaded).toEqual([]);
		busy = false;
		await warmer.settled();
		expect(loaded).toEqual(['a']);
	});
});

describe('estimateBytes', () => {
	it('a quarter of a byte per pixel, 250 KB without a size', () => {
		expect(estimateBytes({ width: 2000, height: 1000 })).toBe(500_000);
		expect(estimateBytes({ width: null, height: 1000 })).toBe(250_000);
	});
});

describe('loadImage', () => {
	it('fetches and decodes at low priority, keeps the image, and reports its bytes', async () => {
		const made: HTMLImageElement[] = [];
		class FakeImage {
			decoding = '';
			fetchPriority = '';
			src = '';
			constructor() {
				made.push(this as unknown as HTMLImageElement);
			}
			decode() {
				return Promise.resolve();
			}
		}
		const win = {
			Image: FakeImage,
			document: { querySelectorAll: () => [] },
			performance: { getEntriesByName: vi.fn(() => [{ encodedBodySize: 1234, transferSize: 0 }]) },
		} as unknown as Window;
		const keep = new Set<HTMLImageElement>();
		expect(await loadImage('https://cdn.test/a.jpg', win, keep)).toBe(1234);
		expect(made[0]).toMatchObject({ src: 'https://cdn.test/a.jpg', fetchPriority: 'low', decoding: 'async' });
		expect([...keep]).toEqual(made);
	});

	it('skips an image of the same URL that the page shows complete already', async () => {
		const win = { document: { querySelectorAll: () => [{ complete: true, naturalWidth: 10, currentSrc: 'https://cdn.test/a.jpg' }] } } as unknown as Window;
		expect(await loadImage('https://cdn.test/a.jpg', win, new Set())).toBeNull();
	});
});
