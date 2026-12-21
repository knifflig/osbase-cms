// The privacy rule on the whole app: an anonymous visit stores nothing (no localStorage, sessionStorage
// or cookies), also after the header's sign-in button has loaded and the head manager has run.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/app';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { loadMessages } from '@/i18n/messages';
import { startPrefetch } from '@/router/prefetch';
import { createRouter } from '@/router/router';
import { cmsFetch, config, crumb, crumbShell, ok } from '@/test/cms';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
const stops: (() => void)[] = [];
afterEach(() => {
	vi.unstubAllGlobals();
	act(() => root?.unmount());
	for (const stop of stops.splice(0)) stop();
	document.body.innerHTML = '';
});

describe('privacy', () => {
	it('stores nothing for an anonymous visitor', async () => {
		localStorage.clear();
		// the views' reads and media signing, answered from the snapshot
		vi.stubGlobal('fetch', cmsFetch().fetch);
		window.history.replaceState(null, '', '/en/journal/sourdough-course/mix-the-dough');
		const answers = crumb.resolve as Record<string, unknown>;
		const pages = createPages(config, { request: async (p: string) => ok(answers[p] ?? { kind: 'not-found' }) });
		const cms = initCms(config, crumbShell({ live: false }), pages);
		const router = createRouter(window);
		stops.push(router.start());
		const prefetcher = startPrefetch(window, router, { prefetch: (p) => pages.prefetch(p), viewport: false });
		stops.push(prefetcher.stop);
		await loadMessages('en');
		const element = document.createElement('div');
		document.body.append(element);
		root = createRoot(element);
		await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} />));
		await vi.waitFor(() => expect(element.querySelector('[data-auth="signed-out"]')).not.toBeNull());
		await vi.waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')).not.toBeNull());
		expect(localStorage.length).toBe(0);
		expect(sessionStorage.length).toBe(0);
		expect(document.cookie).toBe('');
	});
});
