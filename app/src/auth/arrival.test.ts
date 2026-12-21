// At boot a sign-in link's answer (#access_token=…) leaves the address before the router reads it: in
// hash mode the fragment is the route, so it must never resolve as an address or scroll as an anchor.
import { afterEach, describe, expect, it } from 'vitest';
import { init } from '@/app/init';
import type { Boot } from '@/boot/start';
import { config, crumbShell, ok } from '@/test/cms';
import { disarm, hasAuthReturn, pendingAuthReturn } from './storage';

const boot = (router?: 'hash'): Boot => ({
	config: Promise.resolve({ ...config, ...(router && { router }) }),
	shell: Promise.resolve(ok(crumbShell())),
	resolve: Promise.resolve(ok({ kind: 'not-found' })),
	path: '',
});

afterEach(() => {
	disarm();
	window.history.replaceState(null, '', '/');
});

describe('a sign-in link coming back', () => {
	it('is consumed before the router reads the fragment (hash mode)', async () => {
		window.history.replaceState(null, '', '/#access_token=a&refresh_token=r&expires_in=3600&type=magiclink');
		const { router, prefetcher } = await init(boot('hash'), window);
		prefetcher.stop();
		expect(router.location().path).toBe('/');
		expect(router.location().anchor).toBe('');
		expect(window.location.hash).toBe('');
		expect(hasAuthReturn()).toBe(true);
		expect(pendingAuthReturn()?.get('refresh_token')).toBe('r');
	});
	it('keeps the address in history mode and leaves no anchor', async () => {
		window.history.replaceState(null, '', '/en/journal#access_token=a&refresh_token=r');
		const { router, prefetcher } = await init(boot(), window);
		prefetcher.stop();
		expect(router.location()).toMatchObject({ path: '/en/journal', anchor: '' });
		expect(hasAuthReturn()).toBe(true);
	});
	it('a share link and an ordinary fragment are left to their own handling', async () => {
		window.history.replaceState(null, '', '/#/en/journal');
		const { router, prefetcher } = await init(boot('hash'), window);
		prefetcher.stop();
		expect(router.location().path).toBe('/en/journal');
		expect(hasAuthReturn()).toBe(false);
	});
});
