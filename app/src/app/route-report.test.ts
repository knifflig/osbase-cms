import { describe, expect, it, vi } from 'vitest';
import { reportRoute, ROUTE_MESSAGE } from './route-report';

function fakeRouter(start: string) {
	let path = start;
	const listeners = new Set<() => void>();
	return {
		location: () => ({ path, search: '', anchor: '' }) as never,
		subscribe: (l: () => void) => (listeners.add(l), () => listeners.delete(l)),
		go(next: string) {
			path = next;
			for (const l of listeners) l();
		},
	};
}

/** This window, with a parent of its own. */
const framed = () => {
	const parent = { postMessage: vi.fn() };
	const win = Object.create(window, { parent: { value: parent } }) as Window;
	return { win, parent };
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('reportRoute', () => {
	it('posts the path and title at start, after each navigation and when the title changes, once each', async () => {
		document.title = 'Home';
		const { win, parent } = framed();
		const router = fakeRouter('/en');
		const stop = reportRoute(win, router, true);
		router.go('/en/about');
		router.go('/en/about');
		document.title = 'About';
		await flush();
		stop();
		router.go('/de');
		document.title = 'Start';
		await flush();
		expect(parent.postMessage.mock.calls).toEqual([
			[{ type: ROUTE_MESSAGE, path: '/en', title: 'Home' }, '*'],
			[{ type: ROUTE_MESSAGE, path: '/en/about', title: 'Home' }, '*'],
			[{ type: ROUTE_MESSAGE, path: '/en/about', title: 'About' }, '*'],
		]);
	});

	it('posts nothing outside preview mode', () => {
		const { win, parent } = framed();
		const router = fakeRouter('/en');
		reportRoute(win, router, false);
		reportRoute(win, router, undefined);
		router.go('/en/about');
		expect(parent.postMessage).not.toHaveBeenCalled();
	});

	it('posts nothing when the app is not in a frame', () => {
		const spy = vi.spyOn(window, 'postMessage');
		reportRoute(window, fakeRouter('/en'), true);
		expect(spy).not.toHaveBeenCalled();
		spy.mockRestore();
	});
});
