// A sign-in link opened in a browser that did not ask for it: the account dialog opens by itself and says
// where to open it, in the page's language.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/app';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { loadMessages } from '@/i18n/messages';
import { startPrefetch } from '@/router/prefetch';
import { createRouter } from '@/router/router';
import { cmsFetch, config, crumbShell, ok } from '@/test/cms';
import { takeAuthReturn } from './storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
const stops: (() => void)[] = [];
afterEach(() => {
	vi.unstubAllGlobals();
	act(() => root?.unmount());
	for (const stop of stops.splice(0)) stop();
	document.body.innerHTML = '';
});

describe('a sign-in link from another browser', () => {
	it('opens the dialog with the message', async () => {
		vi.stubGlobal('fetch', cmsFetch().fetch);
		window.history.replaceState(null, '', '/de?code=0b7c4a1e-5d2f-4c3b-9a8e-1f2d3c4b5a69');
		takeAuthReturn(window, config.supabaseUrl);
		const pages = createPages(config, { request: async () => ok({ kind: 'not-found' }) });
		const cms = initCms(config, crumbShell({ live: false }), pages);
		const router = createRouter(window);
		stops.push(router.start());
		const prefetcher = startPrefetch(window, router, { prefetch: (p) => pages.prefetch(p), viewport: false });
		stops.push(prefetcher.stop);
		await Promise.all([loadMessages('en'), loadMessages('de')]);
		const element = document.createElement('div');
		document.body.append(element);
		root = createRoot(element);
		await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} />));
		await vi.waitFor(() => expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('Öffne den Anmeldelink in dem Browser'), { timeout: 5000 });
		expect(localStorage.length).toBe(0);
	});
});
