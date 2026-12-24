// The app in a sandboxed frame without allow-same-origin (an opaque origin, such as the plugin's preview
// on mobile): every access to localStorage and sessionStorage throws a SecurityError there. The app must
// still boot, render the page (reading anonymously) and tell its parent the route.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { start } from '@/boot/launch';
import { authStorage, takeAuthReturn } from '@/auth/storage';
import { cmsFetch, config, json } from '@/test/cms';
import { resetQueries } from '@/views/data';
import { App } from './app';
import { init } from './init';
import { ROUTE_MESSAGE } from './route-report';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const blocked = () => {
	throw new DOMException('The operation is insecure.', 'SecurityError');
};

let root: Root | undefined;
const restore: (() => void)[] = [];
afterEach(() => {
	act(() => root?.unmount());
	for (const undo of restore.splice(0)) undo();
	vi.unstubAllGlobals();
	resetQueries();
	document.body.innerHTML = '';
});

/** Makes a property of window throw on access, as an opaque origin does, until the test ends. */
function block(name: 'localStorage' | 'sessionStorage' | 'parent', getter: () => unknown = blocked) {
	const own = Object.getOwnPropertyDescriptor(window, name);
	Object.defineProperty(window, name, { configurable: true, get: getter });
	restore.push(() => (own ? Object.defineProperty(window, name, own) : Reflect.deleteProperty(window, name)));
}

describe('in a sandboxed frame without storage (opaque origin)', () => {
	it('boots, renders the page and posts the route to its parent', async () => {
		block('localStorage');
		block('sessionStorage');
		const parent = { postMessage: vi.fn() };
		block('parent', () => parent);
		expect(() => window.localStorage).toThrow();
		const { fetch } = cmsFetch([(url) => (url.pathname.endsWith('/config.json') ? json({ ...config, preview: true }) : undefined)]);
		vi.stubGlobal('fetch', fetch);
		window.history.replaceState(null, '', '/en/journal/sourdough-course/mix-the-dough');
		const app = await init(start(window, fetch), window);
		const element = document.createElement('div');
		document.body.append(element);
		root = createRoot(element);
		await act(async () => root?.render(<App {...app} />));
		await vi.waitFor(() => expect(element.querySelector('h1')?.textContent).toBe('Mix the dough'), { timeout: 5000 });
		// anonymous: Sign in shows
		await vi.waitFor(() => expect(element.querySelector('[data-auth="signed-out"]')).not.toBeNull());
		expect(parent.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: ROUTE_MESSAGE, path: '/en/journal/sourdough-course/mix-the-dough' }), '*');
		app.prefetcher.stop();
	});

	it("supabase-js's storage and a sign-in's return read as empty and write nothing", () => {
		block('localStorage');
		const storage = authStorage(config.supabaseUrl);
		expect(storage.getItem('k')).toBeNull();
		expect(() => storage.setItem('k', 'v')).not.toThrow();
		expect(() => storage.removeItem('k')).not.toThrow();
		window.history.replaceState(null, '', '/en?code=123e4567-e89b-12d3-a456-426614174000');
		expect(() => takeAuthReturn(window, config.supabaseUrl)).not.toThrow();
	});
});
