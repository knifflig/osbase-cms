import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRouter } from './router';

const setBase = (href: string) => document.querySelector('base')?.setAttribute('href', href);
// what the router decided, before the test stops the browser's own navigation (happy-dom would load it)
const click = (el: Element, init: MouseEventInit = {}) => {
	let intercepted = false;
	const after = (e: Event) => {
		intercepted = e.defaultPrevented;
		e.preventDefault();
	};
	window.addEventListener('click', after);
	el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
	window.removeEventListener('click', after);
	return { defaultPrevented: intercepted };
};
const link = (href: string, attrs: Record<string, string> = {}) => {
	const a = document.createElement('a');
	a.href = href;
	for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
	a.append(document.createElement('span'));
	document.body.append(a);
	return a;
};

let stop: () => void = () => undefined;
beforeEach(() => {
	setBase('/');
	window.history.replaceState(null, '', '/en');
	document.body.innerHTML = '';
});
afterEach(() => {
	stop();
	setBase('/');
});

describe('history mode', () => {
	it('builds hrefs and reads addresses relative to <base href>', () => {
		setBase('/site/');
		window.history.replaceState(null, '', '/site/en/journal/?q=1#top');
		const router = createRouter(window);
		expect(router.location()).toMatchObject({ path: '/en/journal', search: '?q=1', anchor: 'top' });
		expect(router.href('/en/recipes/focaccia')).toBe('/site/en/recipes/focaccia');
		expect(router.href('/en/recipes?page=2#list')).toBe('/site/en/recipes?page=2#list');
		expect(router.toPath(new URL('http://localhost:3000/site/de'))).toBe('/de');
		expect(router.toPath(new URL('http://localhost:3000/other/de'))).toBeNull();
		expect(router.toPath(new URL('https://elsewhere.example/site/de'))).toBeNull();
	});
	it('intercepts clicks on site links and pushes an entry; back restores the address', async () => {
		const router = createRouter(window);
		stop = router.start();
		const listener = vi.fn();
		router.subscribe(listener);
		const event = click(link('/en/journal').firstElementChild as Element);
		expect(event.defaultPrevented).toBe(true);
		expect(window.location.pathname).toBe('/en/journal');
		expect(router.location().path).toBe('/en/journal');
		expect(listener).toHaveBeenCalledTimes(1);
		window.history.back();
		await vi.waitFor(() => expect(router.location().path).toBe('/en'));
	});
	it('leaves other links to the browser', () => {
		const router = createRouter(window);
		stop = router.start();
		for (const [href, attrs, init] of [
			['https://elsewhere.example/x', {}, {}],
			['/en/file.pdf', { download: '' }, {}],
			['/en/journal', { target: '_blank' }, {}],
			['/en/journal', { 'data-router-ignore': '' }, {}],
			['/en/journal', {}, { ctrlKey: true }],
			['/en#heading', {}, {}],
			['/media/menu.pdf', {}, {}],
			['/en/feed.xml', {}, {}],
		] as const) {
			expect(click(link(href, attrs), init).defaultPrevented).toBe(false);
		}
		expect(router.location().path).toBe('/en');
	});
	it('restores the scroll position of an entry on back, and starts a new one at the top or its anchor', async () => {
		const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
		const router = createRouter(window);
		stop = router.start();
		Object.defineProperty(window, 'scrollY', { value: 640, configurable: true });
		router.navigate('/en/journal');
		router.restoreScroll(router.location());
		expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
		router.restoreScroll(router.location());
		expect(scrollTo).toHaveBeenCalledTimes(1);
		const heading = document.createElement('h2');
		heading.id = 'mix';
		heading.scrollIntoView = vi.fn();
		document.body.append(heading);
		router.navigate('/en/recipes#mix');
		router.restoreScroll(router.location());
		expect(heading.scrollIntoView).toHaveBeenCalled();
		window.history.go(-2);
		await vi.waitFor(() => expect(router.location().path).toBe('/en'));
		router.restoreScroll(router.location());
		expect(scrollTo).toHaveBeenLastCalledWith(0, 640);
		scrollTo.mockRestore();
	});
	it('reads a malformed escape as it is instead of throwing (start and back/forward)', async () => {
		window.history.replaceState(null, '', '/en#100%');
		const router = createRouter(window);
		expect(router.location()).toMatchObject({ path: '/en', anchor: '100%' });
		stop = router.start();
		router.navigate('/en/journal');
		window.history.replaceState(null, '', '/en/%E0%A4%A#50%');
		window.history.back();
		await vi.waitFor(() => expect(router.location().path).toBe('/en'));
		expect(router.location().anchor).toBe('100%');
	});
	it('treats the base without its trailing slash as the home', () => {
		setBase('/site/');
		window.history.replaceState(null, '', '/site');
		expect(createRouter(window).location().path).toBe('/');
	});
	it('replaces the entry for redirects', () => {
		const router = createRouter(window);
		stop = router.start();
		const length = window.history.length;
		router.navigate('/en/new', { replace: true });
		expect(window.history.length).toBe(length);
		expect(window.location.pathname).toBe('/en/new');
	});
});

describe('hash mode', () => {
	it('keeps the address in the fragment', async () => {
		window.history.replaceState(null, '', '/#/en/journal');
		const router = createRouter(window, 'hash');
		stop = router.start();
		expect(router.location().path).toBe('/en/journal');
		expect(router.href('/de')).toBe('/#/de');
		expect(click(link('#/de')).defaultPrevented).toBe(true);
		expect(window.location.hash).toBe('#/de');
		expect(router.location().path).toBe('/de');
		window.location.hash = '#/en/recipes';
		await vi.waitFor(() => expect(router.location().path).toBe('/en/recipes'));
	});
	it('keeps the query and the anchor of a link', () => {
		window.history.replaceState(null, '', '/#/en');
		const router = createRouter(window, 'hash');
		stop = router.start();
		expect(click(link('#/en/recipes?page=2#list')).defaultPrevented).toBe(true);
		expect(router.location()).toMatchObject({ path: '/en/recipes', search: '?page=2', anchor: 'list' });
		expect(window.location.hash).toBe('#/en/recipes?page=2#list');
		expect(click(link('/en/journal?q=1#top')).defaultPrevented).toBe(true);
		expect(router.location()).toMatchObject({ path: '/en/journal', search: '?q=1', anchor: 'top' });
	});
	it('takes a fragment without #/ as an anchor in the page and keeps the route', async () => {
		window.history.replaceState(null, '', '/#main');
		expect(createRouter(window, 'hash').location()).toMatchObject({ path: '/', anchor: 'main' });
		window.history.replaceState(null, '', '/#/en/journal?q=1');
		const router = createRouter(window, 'hash');
		stop = router.start();
		// a skip link or heading link: the browser goes to the anchor itself
		expect(click(link('#main')).defaultPrevented).toBe(false);
		window.location.hash = '#main';
		await vi.waitFor(() => expect(router.location().anchor).toBe('main'));
		expect(router.location()).toMatchObject({ path: '/en/journal', search: '?q=1' });
		expect(window.location.hash).toBe('#/en/journal?q=1#main');
	});
});
