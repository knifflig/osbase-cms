import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPrefetch } from './prefetch';
import { createRouter } from './router';

let stop = () => undefined as unknown;
afterEach(() => stop());

describe('prefetch', () => {
	it('fetches a site link when the pointer rests on it or it gets focus, never the current page or other sites', () => {
		window.history.replaceState(null, '', '/en');
		document.body.innerHTML = '<a id="a" href="/en/journal"><span>J</span></a><a id="b" href="https://x.example/en"></a><a id="c" href="/en"></a><a id="d" href="/en/r" target="_blank"></a>';
		const prefetch = vi.fn(() => Promise.resolve());
		const p = startPrefetch(window, createRouter(window), { prefetch, viewport: false });
		stop = p.stop;
		const over = (id: string) => document.getElementById(id)?.firstElementChild?.dispatchEvent(new Event('pointerover', { bubbles: true })) ?? document.getElementById(id)?.dispatchEvent(new Event('pointerover', { bubbles: true }));
		over('a');
		over('b');
		over('c');
		over('d');
		document.getElementById('a')?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		expect(prefetch.mock.calls).toEqual([['/en/journal'], ['/en/journal']]);
	});
	it('takes a prefetch that rejects on hover as a hint: no unhandled rejection', async () => {
		window.history.replaceState(null, '', '/en');
		document.body.innerHTML = '<a id="a" href="/en/journal"></a>';
		// a plain function: a vi.fn would watch (and so handle) the promise it returns
		const asked: string[] = [];
		const prefetch = (path: string) => (asked.push(path), Promise.reject(new Error('offline')));
		const p = startPrefetch(window, createRouter(window), { prefetch, viewport: false });
		stop = p.stop;
		const unhandled: unknown[] = [];
		const note = (reason: unknown) => unhandled.push(reason);
		process.on('unhandledRejection', note);
		document.getElementById('a')?.dispatchEvent(new Event('pointerover', { bubbles: true }));
		await new Promise((r) => setTimeout(r, 10));
		process.off('unhandledRejection', note);
		expect(asked).toEqual(['/en/journal']);
		expect(unhandled).toEqual([]);
	});
	it('fetches links that come into the viewport, each once', async () => {
		const observed: Element[] = [];
		let callback: IntersectionObserverCallback = () => undefined;
		class FakeObserver {
			constructor(cb: IntersectionObserverCallback) {
				callback = cb;
			}
			observe(el: Element) {
				observed.push(el);
			}
			unobserve() {}
			disconnect() {}
		}
		vi.stubGlobal('IntersectionObserver', FakeObserver);
		window.history.replaceState(null, '', '/en');
		document.body.innerHTML = '<a href="/en/recipes"></a>';
		const prefetch = vi.fn(() => Promise.resolve());
		const p = startPrefetch(window, createRouter(window), { prefetch, viewport: true });
		stop = p.stop;
		p.observe();
		p.observe();
		await vi.waitFor(() => expect(observed).toHaveLength(1));
		callback([{ isIntersecting: true, target: observed[0] } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
		await vi.waitFor(() => expect(prefetch).toHaveBeenCalledWith('/en/recipes'));
		vi.unstubAllGlobals();
	});
	it('runs viewport prefetches two at a time, at most `limit` per page', async () => {
		let callback: IntersectionObserverCallback = () => undefined;
		const observed: Element[] = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(cb: IntersectionObserverCallback) {
					callback = cb;
				}
				observe(el: Element) {
					observed.push(el);
				}
				unobserve() {}
				disconnect() {}
			},
		);
		window.history.replaceState(null, '', '/en');
		document.body.innerHTML = Array.from({ length: 6 }, (_, i) => `<a href="/en/r${i}"></a>`).join('');
		const finish: (() => void)[] = [];
		const prefetch = vi.fn(() => new Promise<void>((r) => finish.push(r)));
		const p = startPrefetch(window, createRouter(window), { prefetch, viewport: true, concurrency: 2, limit: 4 });
		stop = p.stop;
		p.observe();
		await vi.waitFor(() => expect(observed).toHaveLength(6));
		callback(observed.map((target) => ({ isIntersecting: true, target }) as unknown as IntersectionObserverEntry), {} as IntersectionObserver);
		await vi.waitFor(() => expect(prefetch).toHaveBeenCalledTimes(2));
		await new Promise((r) => setTimeout(r, 300));
		expect(prefetch).toHaveBeenCalledTimes(2);
		finish.shift()?.();
		await vi.waitFor(() => expect(prefetch).toHaveBeenCalledTimes(3));
		finish.shift()?.();
		finish.shift()?.();
		await vi.waitFor(() => expect(prefetch).toHaveBeenCalledTimes(4));
		finish.shift()?.();
		await new Promise((r) => setTimeout(r, 300));
		expect(prefetch).toHaveBeenCalledTimes(4);
		vi.unstubAllGlobals();
	});
});
