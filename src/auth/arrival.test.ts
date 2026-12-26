// At boot a sign-in's answer (?code=, errors, old #access_token= links) leaves the address before the
// router reads it: in hash mode the fragment is the route, so the answer must never resolve as an address
// or scroll as an anchor, and the route the reader signed in from stays.
import { API_2 } from '@/cms/naming';
import { afterEach, describe, expect, it } from 'vitest';
import { init } from '@/app/init';
import type { Boot } from '@/boot/start';
import { config, crumbShell, ok } from '@/test/cms';
import { disarm, hasAuthReturn, pendingAuthReturn, verifierKey } from './storage';

const boot = (router?: 'hash'): Boot => ({
	config: Promise.resolve({ ...config, ...(router && { router }) }),
	naming: Promise.resolve(API_2),
	shell: Promise.resolve(ok(crumbShell())),
	resolve: Promise.resolve(ok({ kind: 'not-found' })),
	path: '',
});

afterEach(() => {
	disarm();
	localStorage.clear();
	window.history.replaceState(null, '', '/');
});

describe('a sign-in coming back', () => {
	it('returns to the hash route it started from, the code taken out (hash mode)', async () => {
		localStorage.setItem(verifierKey(config.supabaseUrl), 'v');
		window.history.replaceState(null, '', '/?code=c1#/en/journal');
		const { router, prefetcher } = await init(boot('hash'), window);
		prefetcher.stop();
		expect(router.location()).toMatchObject({ path: '/en/journal', search: '', anchor: '' });
		expect(window.location.search).toBe('');
		expect(pendingAuthReturn()?.get('code')).toBe('c1');
	});
	it('never reads an old #access_token link as a route (hash mode)', async () => {
		window.history.replaceState(null, '', '/#access_token=a&refresh_token=r&expires_in=3600&type=magiclink');
		const { router, prefetcher } = await init(boot('hash'), window);
		prefetcher.stop();
		expect(router.location()).toMatchObject({ path: '/', anchor: '' });
		expect(window.location.hash).toBe('');
		expect(pendingAuthReturn()?.has('error_description')).toBe(true);
	});
	it('keeps the address in history mode and leaves no query or anchor', async () => {
		localStorage.setItem(verifierKey(config.supabaseUrl), 'v');
		window.history.replaceState(null, '', '/en/journal?code=c2');
		const { router, prefetcher } = await init(boot(), window);
		prefetcher.stop();
		expect(router.location()).toMatchObject({ path: '/en/journal', search: '', anchor: '' });
		expect(hasAuthReturn()).toBe(true);
	});
	it('leaves an ordinary hash route alone', async () => {
		window.history.replaceState(null, '', '/#/en/journal');
		const { router, prefetcher } = await init(boot('hash'), window);
		prefetcher.stop();
		expect(router.location().path).toBe('/en/journal');
		expect(hasAuthReturn()).toBe(false);
	});
});
