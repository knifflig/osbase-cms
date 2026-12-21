import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPrefetch } from './prefetch';
import { createRouter } from './router';

let stop = () => undefined as unknown;
afterEach(() => stop());

describe('prefetch', () => {
	it('fetches a site link when the pointer rests on it or it gets focus, never the current page or other sites', () => {
		window.history.replaceState(null, '', '/en');
		document.body.innerHTML = '<a id="a" href="/en/journal"><span>J</span></a><a id="b" href="https://x.example/en"></a><a id="c" href="/en"></a><a id="d" href="/en/r" target="_blank"></a>';
		const prefetch = vi.fn();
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
		const prefetch = vi.fn();
		const p = startPrefetch(window, createRouter(window), { prefetch, viewport: true });
		stop = p.stop;
		p.observe();
		p.observe();
		await vi.waitFor(() => expect(observed).toHaveLength(1));
		callback([{ isIntersecting: true, target: observed[0] } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
		await vi.waitFor(() => expect(prefetch).toHaveBeenCalledWith('/en/recipes'));
		vi.unstubAllGlobals();
	});
});
