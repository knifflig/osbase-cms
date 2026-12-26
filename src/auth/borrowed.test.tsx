// The sign-in Obsidian's preview lends (config.accessToken): used for every request, never stored, the
// sign-in UI hidden, and a new token taken from the fragment without a reload.
import { API_2 } from '@/cms/naming';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Supabase } from '@/auth/supabase';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/app';
import { init } from '@/app/init';
import { start } from '@/boot/launch';
import { initCms } from '@/cms/client';
import type { Shell } from '@/cms/contract';
import { createPages } from '@/cms/pages';
import { readerToken, select } from '@/cms/rest';
import { loadMessages } from '@/i18n/messages';
import { connect, topics } from '@/live/realtime';
import { startPrefetch } from '@/router/prefetch';
import { createRouter } from '@/router/router';
import { cmsFetch, config, crumb, crumbShell, ok } from '@/test/cms';
import { borrowedToken, expiresAt, followHandoff, lendToken, returnToken } from './borrowed';
import { createSupabase } from './supabase';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const encode = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bearer = (call?: { headers: Record<string, string> }) => new Headers(call?.headers).get('authorization');
/** An unsigned JWT with this exp (seconds): only its payload is read. */
const jwt = (exp: number) => `e30.${encode({ exp, role: 'authenticated' })}.sig`;
const address = () => window.location.pathname + window.location.search + window.location.hash;

let root: Root | undefined;
const stops: (() => void)[] = [];
afterEach(() => {
	vi.unstubAllGlobals();
	act(() => root?.unmount());
	root = undefined;
	for (const stop of stops.splice(0)) stop();
	document.body.innerHTML = '';
	returnToken();
	localStorage.clear();
});

describe('the lent sign-in', () => {
	it('hides sign-in and stores nothing while the app reads with it', async () => {
		lendToken('lent-1');
		const { fetch, calls } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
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
		await vi.waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')).not.toBeNull());
		// the header's button chunk has loaded and rendered nothing
		await act(async () => new Promise((r) => setTimeout(r, 50)));
		expect(element.querySelector('[data-auth]')).toBeNull();
		await select(config, 'cms_entries', 'select=*');
		expect(bearer(calls.at(-1))).toBe('Bearer lent-1');
		expect(localStorage.length).toBe(0);
		expect(sessionStorage.length).toBe(0);
		expect(document.cookie).toBe('');
	});

	it('leaves the menus\' Sign in items out in the preview: no empty slot in the header or the footer (API 2.5)', async () => {
		lendToken('lent-1');
		const { fetch } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		window.history.replaceState(null, '', '/en/about');
		const answers = crumb.resolve as Record<string, unknown>;
		const pages = createPages(config, { request: async (p: string) => ok(answers[p] ?? { kind: 'not-found' }) });
		// the Sign in row as the CMS gives it (src/cms/fixtures/cms-menus-sign-in.json, a copy of the plugin
		// repository's supabase/fixtures/cms-menus-sign-in.json at b812e63), shown in both menus
		const row = JSON.parse(readFileSync(join(process.cwd(), 'src/cms/fixtures/cms-menus-sign-in.json'), 'utf8')) as Shell['menus'][number];
		const rows = crumb.cms_menus as Shell['menus'];
		const last = (menu: string) => Math.max(0, ...rows.filter((r) => r.lang === 'en' && r.menu === menu).map((r) => r.position)) + 1;
		const menus = [...rows, { ...row, position: last('header') }, { ...row, menu: 'footer', position: last('footer') }];
		const cms = initCms(config, crumbShell({ live: false, api_version: '2.5', menus }), pages);
		const router = createRouter(window);
		stops.push(router.start());
		const prefetcher = startPrefetch(window, router, { prefetch: (p) => pages.prefetch(p), viewport: false });
		stops.push(prefetcher.stop);
		await loadMessages('en');
		const element = document.createElement('div');
		document.body.append(element);
		root = createRoot(element);
		await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} />));
		await vi.waitFor(() => expect(element.querySelector('footer nav li')).not.toBeNull());
		await act(async () => new Promise((r) => setTimeout(r, 50)));
		expect(element.querySelector('[data-sign-in]')).toBeNull();
		expect(element.querySelector('[data-auth]')).toBeNull();
		// the same shell without a lent sign-in has the footer's slot
		returnToken();
		await act(async () => root?.render(<App cms={cms} router={router} prefetcher={prefetcher} />));
		await vi.waitFor(() => expect(element.querySelector('footer [data-sign-in]')).not.toBeNull());
	});

	it('is the bearer of the boot script first three requests, before a stored session', async () => {
		localStorage.setItem(`sb-${config.supabaseUrl}-auth-token`, JSON.stringify({ access_token: 'stored', expires_at: Date.now() / 1000 + 3600 }));
		const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/config.json') ? new Response(JSON.stringify({ ...config, accessToken: 'lent-1' })) : undefined)]);
		window.history.replaceState(null, '', '/en');
		const boot = start(window, fetch);
		await Promise.all([boot.shell, boot.resolve]);
		const rpcs = calls.filter((c) => c.url.includes('/rpc/'));
		expect(rpcs.map(bearer)).toEqual(['Bearer lent-1', 'Bearer lent-1', 'Bearer lent-1']);
	});

	it('wins over a stored session in every later CMS request', () => {
		localStorage.setItem(`sb-${config.supabaseUrl}-auth-token`, JSON.stringify({ access_token: 'stored', expires_at: Date.now() / 1000 + 3600 }));
		expect(readerToken(config)).toBe('stored');
		lendToken('lent-1');
		expect(readerToken(config)).toBe('lent-1');
	});

	it('is not sent once expired: reads go anonymously (no 401 on every request) until a new one arrives', async () => {
		localStorage.setItem(`sb-${config.supabaseUrl}-auth-token`, JSON.stringify({ access_token: 'stored', expires_at: Date.now() / 1000 + 3600 }));
		const now = Math.floor(Date.now() / 1000);
		const expired = jwt(now - 5);
		expect(expiresAt(expired)).toBe((now - 5) * 1000);
		lendToken(expired);
		expect(borrowedToken()).toBeNull();
		// anonymous: not the expired token, and not some other session stored on this device either
		expect(readerToken(config)).toBeNull();
		const { fetch, calls } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		await select(config, 'cms_entries', 'select=*');
		expect(bearer(calls.at(-1))).toBe(`Bearer ${config.key}`);
		// untyped (the site's Database types no view): a view is read only to see which token supabase-js sends
		const supabase: SupabaseClient = createSupabase(config);
		await supabase.from('cms_entries').select('*');
		expect(bearer(calls.at(-1))).toBe(`Bearer ${config.key}`);
		const fresh = jwt(now + 300);
		lendToken(fresh);
		expect(readerToken(config)).toBe(fresh);
		await supabase.from('cms_entries').select('*');
		expect(bearer(calls.at(-1))).toBe(`Bearer ${fresh}`);
	});

	it('gives supabase-js the token through its accessToken option: no auth client, Realtime follows a new one', async () => {
		lendToken('lent-1');
		const { fetch, calls } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		// untyped (the site's Database types no view): a view is read only to see which token supabase-js sends
		const supabase: SupabaseClient = createSupabase(config);
		expect(() => supabase.auth.getSession()).toThrow(/accessToken option/);
		await supabase.from('cms_entries').select('*');
		expect(bearer(calls.at(-1))).toBe('Bearer lent-1');
		const realtime = supabase.realtime as unknown as { accessTokenValue: string | null };
		await vi.waitFor(() => expect(realtime.accessTokenValue).toBe('lent-1'));
		lendToken('lent-2');
		await vi.waitFor(() => expect(realtime.accessTokenValue).toBe('lent-2'));
		await supabase.from('cms_entries').select('*');
		expect(bearer(calls.at(-1))).toBe('Bearer lent-2');
		expect(localStorage.length).toBe(0);
	});

	it('joins the editors\' topic at once, without asking supabase-js for auth events', async () => {
		lendToken('lent-1');
		const joined: string[] = [];
		const channel = { on: () => channel, subscribe: () => channel };
		const client = {
			channel: (topic: string) => (joined.push(topic), channel),
			removeChannel: async () => 'ok',
			get auth(): never {
				throw new Error('no auth client with the accessToken option');
			},
		} as unknown as Supabase;
		const cms = initCms(config, crumbShell());
		stops.push(connect(cms, window, async () => client));
		await vi.waitFor(() => expect(joined).toEqual([topics.public('crumb'), topics.editor('crumb')]));
	});
});

describe('a new token in the fragment', () => {
	const fragment = (value: unknown) => `&cms=${encode(value)}`;
	const follow = (route = () => '#/en/journal') => {
		const seen: string[] = [];
		stops.push(followHandoff(window, config, route));
		// the router listens after it, and sees the address without cms=
		const router = () => seen.push(address());
		window.addEventListener('hashchange', router);
		stops.push(() => window.removeEventListener('hashchange', router));
		return seen;
	};
	const arrive = (hash: string) => {
		window.history.replaceState(null, '', `/${hash}`);
		window.dispatchEvent(new Event('popstate'));
		window.dispatchEvent(new Event('hashchange'));
	};

	it('replaces the token and leaves the address, keeping the route, before the router reads it', () => {
		lendToken('lent-1');
		const seen = follow();
		arrive(`#/en/about${fragment({ ...config, accessToken: 'lent-2' })}`);
		expect(borrowedToken()).toBe('lent-2');
		expect(address()).toBe('/#/en/about');
		expect(seen).toEqual(['/#/en/about']);
	});

	it('keeps the route on screen when the fragment is #cms= alone', () => {
		lendToken('lent-1');
		follow(() => '#/en/journal');
		arrive(`#${fragment({ ...config, supabaseUrl: `${config.supabaseUrl}/`, accessToken: 'lent-2' }).slice(1)}`);
		expect(borrowedToken()).toBe('lent-2');
		expect(address()).toBe('/#/en/journal');
	});

	it('ignores (and removes) a config for another server or site, or while nothing was lent', () => {
		lendToken('lent-1');
		follow();
		arrive(`#/en${fragment({ ...config, supabaseUrl: 'https://evil.example', accessToken: 'x' })}`);
		arrive(`#/en${fragment({ ...config, vaultId: 'other', accessToken: 'x' })}`);
		expect(borrowedToken()).toBe('lent-1');
		expect(address()).toBe('/#/en');
		returnToken();
		arrive(`#/en${fragment({ ...config, accessToken: 'x' })}`);
		expect(borrowedToken()).toBeNull();
	});

	it('keeps the anchor on screen in history mode, and adds no history entry', async () => {
		vi.stubGlobal('fetch', cmsFetch().fetch);
		window.history.replaceState(null, '', '/en/journal#what-changed');
		const boot = {
			config: Promise.resolve({ ...config, accessToken: 'lent-1' }),
			naming: Promise.resolve(API_2),
			shell: Promise.resolve(ok(crumbShell())),
			resolve: Promise.resolve(ok({ kind: 'not-found' })),
			path: '/en/journal',
		};
		const app = await init(boot, window);
		const push = vi.spyOn(window.history, 'pushState');
		const length = window.history.length;
		window.history.replaceState(window.history.state, '', `/en/journal${fragment({ ...config, accessToken: 'lent-2' }).replace('&', '#')}`);
		window.dispatchEvent(new Event('popstate'));
		window.dispatchEvent(new Event('hashchange'));
		expect(borrowedToken()).toBe('lent-2');
		expect(address()).toBe('/en/journal#what-changed');
		expect(app.router.location().anchor).toBe('what-changed');
		expect(push).not.toHaveBeenCalled();
		expect(window.history.length).toBe(length);
	});

	it('is followed from boot: the router never sees cms=, and requests carry the new token', async () => {
		const { fetch, calls } = cmsFetch();
		vi.stubGlobal('fetch', fetch);
		window.history.replaceState(null, '', '/#/en/journal');
		const boot = {
			config: Promise.resolve({ ...config, router: 'hash', accessToken: 'lent-1' }),
			naming: Promise.resolve(API_2),
			shell: Promise.resolve(ok(crumbShell())),
			resolve: Promise.resolve(ok({ kind: 'not-found' })),
			path: '/en/journal',
		};
		const app = await init(boot, window);
		expect(borrowedToken()).toBe('lent-1');
		expect(app.cms.config).not.toHaveProperty('accessToken');
		const paths: string[] = [];
		stops.push(app.router.subscribe(() => paths.push(app.router.location().path)));
		arrive(`#/en/about${fragment({ ...config, accessToken: 'lent-2' })}`);
		expect(paths).toEqual(['/en/about']);
		expect(address()).toBe('/#/en/about');
		await select(app.cms.config, 'cms_entries', 'select=*');
		expect(bearer(calls.at(-1))).toBe('Bearer lent-2');
	});
});
