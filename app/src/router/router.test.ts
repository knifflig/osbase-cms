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
	it("keeps the page for a link to one of its anchors, under any <base href> (\"On this page\" led to the home page)", () => {
		window.history.replaceState(null, '', '/en/docs/how-to');
		const router = createRouter(window);
		stop = router.start();
		// <base href="/"> resolves #grow-your-site to /#grow-your-site, the home page
		expect(click(link('#grow-your-site')).defaultPrevented).toBe(true);
		expect(window.location.pathname).toBe('/en/docs/how-to');
		expect(window.location.hash).toBe('#grow-your-site');
		expect(router.location()).toMatchObject({ path: '/en/docs/how-to', anchor: 'grow-your-site' });
		window.history.replaceState(null, '', '/en/docs/how-to?x=1#a');
		const again = createRouter(window);
		stop();
		stop = again.start();
		click(link('#b'));
		expect(window.location.pathname + window.location.search + window.location.hash).toBe('/en/docs/how-to?x=1#b');
	});
	it('moves focus to the target of the skip link without a history entry', () => {
		window.history.replaceState(null, '', '/en/docs/how-to');
		const router = createRouter(window);
		stop = router.start();
		const main = document.createElement('main');
		main.id = 'main';
		main.tabIndex = -1;
		document.body.append(main);
		const length = window.history.length;
		expect(click(link('#main', { 'data-router-ignore': '' })).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(main);
		expect(window.history.length).toBe(length);
		expect(window.location.pathname).toBe('/en/docs/how-to');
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
	it("leaves the links inside a part marked data-router-ignore to the browser (a published page's snapshot while it is shown)", () => {
		const router = createRouter(window);
		stop = router.start();
		const snapshot = document.createElement('div');
		snapshot.setAttribute('data-router-ignore', '');
		document.body.append(snapshot);
		const a = link('/en/journal');
		snapshot.append(a);
		expect(click(a.firstElementChild as Element).defaultPrevented).toBe(false);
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
		// a heading link: the router keeps the route in front of the anchor
		expect(click(link('#main')).defaultPrevented).toBe(true);
		expect(router.location()).toMatchObject({ path: '/en/journal', search: '?q=1', anchor: 'main' });
		expect(window.location.hash).toBe('#/en/journal?q=1#main');
		// the browser going to an anchor by itself (typed into the address bar) is put back the same way
		window.location.hash = '#other';
		await vi.waitFor(() => expect(router.location().anchor).toBe('other'));
		expect(window.location.hash).toBe('#/en/journal?q=1#other');
	});
});

describe('in a frame whose base is another document (about:srcdoc, the iOS preview)', () => {
	// happy-dom cannot load about:srcdoc: a stand-in window whose History API refuses, as browsers do,
	// any URL that is not this document's own address with another fragment
	function srcdocWindow() {
		const entries: string[] = [];
		const location = { href: 'about:srcdoc', pathname: 'srcdoc', search: '', hash: '' };
		const write = (_state: unknown, _title: string, url?: string | URL | null) => {
			if (url == null) return;
			const target = String(url);
			if (target.replace(/#.*$/, '') !== 'about:srcdoc') throw new DOMException(`cannot create ${target}`, 'SecurityError');
			location.href = target;
			location.hash = target.slice(target.indexOf('#'));
			entries.push(target);
		};
		const win = {
			document: { baseURI: 'capacitor://localhost/_capacitor_file_/site/' },
			location,
			history: { state: null, replaceState: write, pushState: write },
			scrollY: 0,
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
		} as unknown as Window;
		return { win, entries };
	}

	it('changes only the fragment of this document in hash mode', () => {
		const { win, entries } = srcdocWindow();
		const router = createRouter(win, 'hash');
		router.navigate('/en/journal?q=1#top');
		router.navigate('/de', { replace: true });
		expect(entries).toEqual(['about:srcdoc#/en/journal?q=1#top', 'about:srcdoc#/de']);
		expect(router.location().path).toBe('/de');
		// links still point at the site's own address (base path + fragment)
		expect(router.href('/en')).toBe('/_capacitor_file_/site/#/en');
	});
});
