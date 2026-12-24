// The website's router (own code: the CMS resolves every address with cms_resolve, so a router library
// would add only weight). One catch-all; every address is relative to document.baseURI (index.html's
// <base href>), so the site works under any base path.
// - history mode: the History API, with clicks on same-origin links under the base intercepted
// - hash mode: the address in the fragment (#/en/post), for hosts that cannot serve index.html everywhere;
//   a fragment without `#/` (#main, a heading's id) is an anchor inside the page, and the route stays
// - a link to an anchor of the page (href="#id") is taken in both modes: the browser would resolve it
//   against <base href> and go to the home page (or, in an about:srcdoc frame, to another document)
// - links to files (a path whose last segment has an extension) are left to the browser
// - back/forward, and the scroll position of each history entry restored (in memory only)
import { cmsPath, decode, inDocument } from '@/boot/start';

export type Mode = 'history' | 'hash';

export type Location = {
	/** the CMS address: /en/journal/post */
	path: string;
	/** the query string, with its '?' ('' when none) */
	search: string;
	/** the fragment inside the page (a heading id), without '#' */
	anchor: string;
	/** this history entry's key: scroll positions are kept per entry */
	key: string;
};

export type Router = ReturnType<typeof createRouter>;

let counter = 0;
const newKey = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export function createRouter(win: Window, mode: Mode = 'history') {
	const hashMode = mode === 'hash';
	const listeners = new Set<() => void>();
	const scrolls = new Map<string, number>();
	let pending: { key: string; y?: number } | null = null;

	const base = () => new URL(win.document.baseURI);

	function read(): Location {
		const loc = win.location;
		const state = win.history.state as { key?: unknown } | null;
		const inner = loc.hash.slice(1);
		const routed = hashMode && inner.startsWith('/');
		const search = hashMode ? (routed ? (/\?[^#]*/.exec(inner)?.[0] ?? '') : '') : loc.search;
		const anchor = routed ? (inner.split('#')[1] ?? '') : inner;
		return { path: cmsPath(loc, win.document.baseURI, hashMode), search, anchor: decode(anchor), key: typeof state?.key === 'string' ? state.key : 'initial' };
	}

	let current = read();
	const update = () => {
		const next = read();
		if (next.path === current.path && next.search === current.search && next.anchor === current.anchor && next.key === current.key) return;
		current = next;
		for (const listener of listeners) listener();
	};

	/** The href of a CMS address (with an optional ?query and #anchor) for this site. */
	function href(to: string): string {
		const [, path = '/', rest = ''] = /^([^?#]*)(.*)$/.exec(to) ?? [];
		const clean = `/${path.replace(/^\/+|\/+$/g, '')}`;
		const b = base();
		if (hashMode) return `${b.pathname}#${clean}${rest}`;
		return `${new URL(clean.slice(1), b).pathname}${rest}`;
	}

	/**
	 * The history entry's URL of a CMS address. Hash mode keeps this document and changes only the
	 * fragment, so it also works in an about:srcdoc or blob: frame, whose base is another document.
	 */
	function entry(to: string): string {
		const target = href(to);
		return hashMode ? inDocument(win.location, target.slice(target.indexOf('#'))) : target;
	}

	/** The CMS address a URL leads to, or null when it is outside this site (another origin or base). */
	function toPath(url: URL): string | null {
		const b = base();
		if (url.origin !== b.origin) return null;
		if (/\.\w+$/.test(url.pathname) && !(hashMode && url.hash.startsWith('#/'))) return null;
		if (hashMode) {
			if (url.hash.startsWith('#/')) return cmsPath(url, b.href, true);
			return url.pathname === b.pathname ? null : url.pathname.startsWith(b.pathname) ? cmsPath(url, b.href, false) : null;
		}
		return url.pathname.startsWith(b.pathname) || `${url.pathname}/` === b.pathname ? cmsPath(url, b.href, false) : null;
	}

	/** Goes to a CMS address (or an href of this site); the new entry starts at its anchor or the top. */
	function navigate(to: string, { replace = false } = {}): void {
		scrolls.set(current.key, win.scrollY);
		const key = newKey();
		win.history[replace ? 'replaceState' : 'pushState']({ key }, '', entry(to));
		pending = { key };
		update();
	}

	function onPop() {
		const hash = win.location.hash;
		// hash mode, the browser went to an anchor (#main): put the route back in front of it
		if (hashMode && hash.length > 1 && hash[1] !== '/') win.history.replaceState({ key: newKey() }, '', entry(`${current.path}${current.search}${hash}`));
		const state = win.history.state as { key?: unknown } | null;
		const key = typeof state?.key === 'string' ? state.key : 'initial';
		pending = { key, y: scrolls.get(key) };
		update();
	}

	function onClick(event: MouseEvent) {
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const link = (event.target as Element | null)?.closest?.('a');
		if (!link || !link.hasAttribute('href') || link.hasAttribute('download')) return;
		if (link.target && link.target !== '_self') return;
		// an anchor of this page (#grow-your-site: "On this page", [[#Heading]], footnotes, a note's HTML).
		// The browser would resolve it against <base href> (the site's root, or the parent document of an
		// about:srcdoc frame) and leave the page for the home page: keep the route, go to the anchor
		const raw = link.getAttribute('href') ?? '';
		if (raw.startsWith('#') && !raw.startsWith('#/')) {
			event.preventDefault();
			if (link.hasAttribute('data-router-ignore')) {
				// the skip link: focus the target, no history entry
				const target = raw.length > 1 ? win.document.getElementById(decode(raw.slice(1))) : null;
				target?.scrollIntoView();
				target?.focus({ preventScroll: true });
				return;
			}
			navigate(`${current.path}${current.search}${raw.length > 1 ? raw : ''}`);
			return;
		}
		// a link marked so, or inside a part marked so (a published page's snapshot while it is shown:
		// src/main.tsx), is the browser's
		if (link.closest('[data-router-ignore]')) return;
		const url = new URL(link.href, win.document.baseURI);
		const path = toPath(url);
		if (path === null) return;
		// a link to an anchor of this same page: the browser scrolls (and keeps history) itself
		if (!hashMode && url.pathname === win.location.pathname && url.search === win.location.search && url.hash) return;
		event.preventDefault();
		// the query and the anchor: inside the fragment of a hash-mode address, else the URL's own
		const rest = hashMode && url.hash.startsWith('#/') ? url.hash.slice(1).replace(/^[^?#]*/, '') : url.search + url.hash;
		navigate(path + rest);
	}

	return {
		mode,
		href,
		toPath,
		navigate,
		/** The current location (the same object until it changes: for useSyncExternalStore). */
		location: (): Location => current,
		subscribe: (listener: () => void): (() => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		/**
		 * After a page has rendered: back/forward restore the entry's position, a new entry goes to its
		 * anchor or the top. Only once per navigation; the first page load leaves the browser alone.
		 */
		restoreScroll(location: Location): void {
			if (!pending || pending.key !== location.key) return;
			const { y } = pending;
			pending = null;
			const target = location.anchor ? win.document.getElementById(location.anchor) : null;
			if (y !== undefined) win.scrollTo(0, y);
			else if (target) target.scrollIntoView();
			else win.scrollTo(0, 0);
		},
		/** Listens to clicks, back/forward (and fragment changes in hash mode). Returns the stop function. */
		start(): () => void {
			win.history.scrollRestoration = 'manual';
			if (!(win.history.state as { key?: unknown } | null)?.key) win.history.replaceState({ ...(win.history.state as object), key: 'initial' }, '');
			current = read();
			win.document.addEventListener('click', onClick);
			win.addEventListener('popstate', onPop);
			if (hashMode) win.addEventListener('hashchange', onPop);
			return () => {
				win.document.removeEventListener('click', onClick);
				win.removeEventListener('popstate', onPop);
				win.removeEventListener('hashchange', onPop);
			};
		},
	};
}
