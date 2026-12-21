import type { Session } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKey } from '@/boot/start';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { config, crumbShell, json, ok } from '@/test/cms';
import { completeSignIn, oauthProviders, onAuthChange } from './session';
import { auth, storedReader } from './state';

const session = (email: string) => ({ user: { email } }) as unknown as Session;

function setup() {
	const pages = createPages(config, { request: async () => ok({ kind: 'not-found' }) });
	const cms = initCms(config, crumbShell(), pages);
	const invalidate = vi.spyOn(pages, 'invalidate');
	const reloadShell = vi.spyOn(cms, 'reloadShell').mockResolvedValue(crumbShell());
	return { invalidate, reloadShell };
}

afterEach(() => {
	auth.set({ reader: null, recovery: false });
	localStorage.clear();
});

describe('the session', () => {
	it('reloads every page and the shell when the reader changes, not on a token refresh', () => {
		const { invalidate, reloadShell } = setup();
		onAuthChange('SIGNED_IN', session('mia@crumb.example'));
		expect(auth.get(() => null).reader).toEqual({ email: 'mia@crumb.example' });
		expect(invalidate).toHaveBeenCalledWith('all');
		expect(reloadShell).toHaveBeenCalledTimes(1);
		onAuthChange('TOKEN_REFRESHED', session('mia@crumb.example'));
		expect(invalidate).toHaveBeenCalledTimes(1);
		onAuthChange('SIGNED_OUT', null);
		expect(auth.get(() => null).reader).toBeNull();
		expect(invalidate).toHaveBeenCalledTimes(2);
	});
	it('opens the new-password form after a reset link', () => {
		setup();
		onAuthChange('PASSWORD_RECOVERY', session('mia@crumb.example'));
		expect(auth.get(() => null).recovery).toBe(true);
	});
	it('turns a sign-in link answer into the session; a reset link opens the new-password form', async () => {
		const setSession = vi.fn(async () => ({ error: null }));
		const supabase = { auth: { setSession } } as unknown as Parameters<typeof completeSignIn>[0];
		await completeSignIn(supabase, new URLSearchParams('access_token=a&refresh_token=r&type=recovery'));
		expect(setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
		expect(auth.get(() => null).recovery).toBe(true);
		await completeSignIn(supabase, new URLSearchParams('error_description=expired'));
		await completeSignIn(supabase, null);
		expect(setSession).toHaveBeenCalledTimes(1);
	});
	it('lists the OAuth providers the stack turned on', async () => {
		setup();
		const fetchFn = vi.fn(async () => json({ external: { github: true, google: false, email: true, phone: false, anonymous_users: true, apple: true } }));
		expect(await oauthProviders(fetchFn as unknown as typeof fetch)).toEqual(['apple', 'github']);
		expect(fetchFn).toHaveBeenCalledWith('https://cms.example/auth/v1/settings', { headers: { apikey: config.key } });
		expect(await oauthProviders((async () => json({}, 500)) as unknown as typeof fetch)).toEqual([]);
	});
	it('reads the reader of a stored session (a refresh token, even with an expired access token)', () => {
		const key = sessionKey(config.supabaseUrl);
		localStorage.setItem(key, JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 1, user: { email: 'tom@crumb.example' } }));
		expect(storedReader(config.supabaseUrl)).toEqual({ email: 'tom@crumb.example' });
		localStorage.setItem(key, 'not json');
		expect(storedReader(config.supabaseUrl)).toBeNull();
	});
});
