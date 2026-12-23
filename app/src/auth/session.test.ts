import type { Session } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKey } from '@/boot/start';
import { getSupabase, initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { config, crumbShell, json, ok } from '@/test/cms';
import { completeSignIn, isUnknownUser, oauthProviders, onAuthChange, sendMagicLink, signOut } from './session';
import { auth, storedReader } from './state';

const cleared = vi.hoisted(() => ({ media: 0, queries: 0 }));
vi.mock('@/media/signer', () => ({ clearSignedMedia: () => cleared.media++ }));
vi.mock('@/views/data', () => ({ clearQueries: () => cleared.queries++ }));

const session = (email: string) => ({ user: { email } }) as unknown as Session;

function setup() {
	const pages = createPages(config, { request: async () => ok({ kind: 'not-found' }) });
	const cms = initCms(config, crumbShell(), pages);
	const invalidate = vi.spyOn(pages, 'invalidate');
	const reloadShell = vi.spyOn(cms, 'reloadShell').mockResolvedValue(crumbShell());
	return { invalidate, reloadShell };
}

afterEach(() => {
	auth.set({ reader: null, recovery: false, error: null });
	vi.restoreAllMocks();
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
	it('asks every other read again and forgets the signed media URLs when the reader changes', () => {
		setup();
		const before = { ...cleared };
		onAuthChange('SIGNED_IN', session('mia@crumb.example'));
		onAuthChange('TOKEN_REFRESHED', session('mia@crumb.example'));
		onAuthChange('SIGNED_OUT', null);
		expect(cleared.media - before.media).toBe(2);
		expect(cleared.queries - before.queries).toBe(2);
	});
	it('opens the new-password form after a reset link', () => {
		setup();
		onAuthChange('PASSWORD_RECOVERY', session('mia@crumb.example'));
		expect(auth.get(() => null).recovery).toBe(true);
	});
	it('exchanges a returned PKCE code for the session (with its flow id)', async () => {
		const exchangeCodeForSession = vi.fn(async () => ({ error: null }));
		const supabase = { auth: { exchangeCodeForSession } } as unknown as Parameters<typeof completeSignIn>[0];
		await completeSignIn(supabase, new URLSearchParams('code=c&sb_flow_id=f'));
		expect(exchangeCodeForSession).toHaveBeenCalledWith('c', { flowId: 'f' });
		expect(auth.get(() => null).error).toBeNull();
		await completeSignIn(supabase, null);
		expect(exchangeCodeForSession).toHaveBeenCalledTimes(1);
	});
	it('shows a returned error and a failed exchange in the form', async () => {
		const exchangeCodeForSession = vi.fn(async () => ({ error: new Error('code verifier missing') }));
		const supabase = { auth: { exchangeCodeForSession } } as unknown as Parameters<typeof completeSignIn>[0];
		await completeSignIn(supabase, new URLSearchParams('error=access_denied&error_description=Email+link+is+invalid+or+has+expired'));
		expect(auth.get(() => null).error).toBe('Email link is invalid or has expired');
		expect(exchangeCodeForSession).not.toHaveBeenCalled();
		await completeSignIn(supabase, new URLSearchParams('code=c'));
		expect(auth.get(() => null).error).toBe('code verifier missing');
	});
	it('never tells whether an e-mail address belongs to a member', () => {
		const disabled = Object.assign(new Error('Signups not allowed for otp'), { code: 'otp_disabled' });
		expect(isUnknownUser(disabled)).toBe(true);
		expect(isUnknownUser(new Error('Signups not allowed for otp'))).toBe(true);
		expect(isUnknownUser(Object.assign(new Error('Too many requests'), { code: 'over_email_send_rate_limit' }))).toBe(false);
		expect(isUnknownUser(null)).toBe(false);
	});
	it('lists the OAuth providers the stack turned on', async () => {
		setup();
		const fetchFn = vi.fn(async () => json({ external: { github: true, google: false, email: true, phone: false, anonymous_users: true, apple: true } }));
		expect(await oauthProviders(fetchFn as unknown as typeof fetch)).toEqual(['apple', 'github']);
		expect(fetchFn).toHaveBeenCalledWith('https://cms.example/auth/v1/settings', { headers: { apikey: config.key } });
		expect(await oauthProviders((async () => json({}, 500)) as unknown as typeof fetch)).toEqual([]);
	});
	it('sends a magic link without revealing membership, and signs out on this device only', async () => {
		setup();
		const calls: { url: string; body: string }[] = [];
		vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
			const url = String(input);
			calls.push({ url, body: String(init?.body ?? '') });
			if (url.includes('/otp')) return json({ code: 'otp_disabled', msg: 'Signups not allowed for otp', error_code: 'otp_disabled' }, 422);
			return json({});
		});
		await expect(sendMagicLink('nobody@example.com')).resolves.toBeUndefined();
		const otp = calls.find((c) => c.url.includes('/otp'));
		expect(otp?.url).toMatch(/redirect_to=/);
		expect(JSON.parse(otp?.body ?? '{}')).toMatchObject({ code_challenge_method: 's256' });
		const out = vi.spyOn((await getSupabase()).auth, 'signOut');
		await signOut();
		expect(out).toHaveBeenCalledWith({ scope: 'local' });
	});
	it('reads the reader of a stored session (a refresh token, even with an expired access token)', () => {
		const key = sessionKey(config.supabaseUrl);
		localStorage.setItem(key, JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 1, user: { email: 'tom@crumb.example' } }));
		expect(storedReader(config.supabaseUrl)).toEqual({ email: 'tom@crumb.example' });
		localStorage.setItem(key, 'not json');
		expect(storedReader(config.supabaseUrl)).toBeNull();
	});
});
