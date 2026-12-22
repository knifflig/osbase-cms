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

const framed = () => {
	const parent = { postMessage: vi.fn() };
	return { win: { parent } as unknown as Window, parent };
};

describe('reportRoute', () => {
	it('posts the path to the parent at start and after each navigation, once per address', () => {
		const { win, parent } = framed();
		const router = fakeRouter('/en');
		const stop = reportRoute(win, router, true);
		router.go('/en/about');
		router.go('/en/about');
		stop();
		router.go('/de');
		expect(parent.postMessage.mock.calls).toEqual([
			[{ type: ROUTE_MESSAGE, path: '/en' }, '*'],
			[{ type: ROUTE_MESSAGE, path: '/en/about' }, '*'],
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
		const win = { postMessage: vi.fn() } as unknown as Window & { parent: Window };
		(win as { parent: Window }).parent = win;
		reportRoute(win, fakeRouter('/en'), true);
		expect((win.postMessage as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
	});
});
