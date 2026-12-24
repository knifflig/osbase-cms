import { describe, expect, it, vi } from 'vitest';
import { asChange, createChangeQueue, touchesMenus, type Batch } from './changes';

function queue(opts: { delay?: number; maxWait?: number } = {}) {
	let now = 0;
	const timers = new Map<number, { fn: () => void; at: number }>();
	let id = 0;
	const batches: Batch[] = [];
	const q = createChangeQueue((b) => batches.push(b), {
		...opts,
		timers: {
			set: (fn, ms) => {
				timers.set(++id, { fn, at: now + ms });
				return id;
			},
			clear: (h) => void timers.delete(h as number),
			now: () => now,
		},
	});
	const advance = (ms: number) => {
		now += ms;
		for (const [key, t] of [...timers]) {
			if (t.at > now) continue;
			timers.delete(key);
			t.fn();
		}
	};
	return { q, batches, advance };
}

describe('change batches', () => {
	it('gather every message until a second passes without one', () => {
		const { q, batches, advance } = queue();
		q.push({ paths: ['/en/a'], bases: ['posts'] });
		advance(600);
		q.push({ paths: ['/en/b', '/en/a'] });
		advance(900);
		expect(batches).toEqual([]);
		advance(100);
		expect(batches).toEqual([{ all: false, paths: ['/en/a', '/en/b'], bases: ['posts'] }]);
	});
	it('turn into all: true when one message says so', () => {
		const { q, batches, advance } = queue();
		q.push({ paths: ['/en/a'] });
		q.push({ all: true });
		advance(1000);
		expect(batches).toEqual([{ all: true }]);
	});
	it('do not wait longer than maxWait under a steady stream', () => {
		const { q, batches, advance } = queue({ delay: 1000, maxWait: 3000 });
		for (let i = 0; i < 10; i++) {
			q.push({ paths: [`/en/${i}`] });
			advance(500);
		}
		expect(batches.length).toBeGreaterThanOrEqual(1);
		expect((batches[0] as { paths: string[] }).paths).toHaveLength(6);
	});
	it('stop drops a waiting batch', () => {
		const { q, batches, advance } = queue();
		q.push({ all: true });
		q.stop();
		advance(5000);
		expect(batches).toEqual([]);
	});
	it('use the window timers by default', () => {
		vi.useFakeTimers();
		const apply = vi.fn();
		createChangeQueue(apply).push({ all: true });
		vi.advanceTimersByTime(999);
		expect(apply).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(apply).toHaveBeenCalledWith({ all: true });
		vi.useRealTimers();
	});
});

describe('payloads', () => {
	it('accept the contract shapes, with the id Realtime adds', () => {
		expect(asChange({ all: true, id: 'x' })).toEqual({ all: true });
		expect(asChange({ paths: ['/en/a'], bases: ['posts'], id: 'x' })).toEqual({ paths: ['/en/a'], bases: ['posts'] });
		expect(asChange({ paths: ['/en/a'] })).toEqual({ paths: ['/en/a'] });
	});
	it('reject anything else', () => {
		for (const bad of [null, 'all', { all: false }, { paths: '/en/a' }, { paths: [1] }, { paths: [], bases: 'x' }]) expect(asChange(bad)).toBeNull();
	});
	it('touch the menus when a menu item address changed', () => {
		expect(touchesMenus({ all: true }, [])).toBe(true);
		expect(touchesMenus({ all: false, paths: ['/en/about'], bases: [] }, ['/en/about', null])).toBe(true);
		expect(touchesMenus({ all: false, paths: ['/en/x'], bases: [] }, ['/en/about'])).toBe(false);
	});
});
