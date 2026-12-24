// The privacy rule: nothing is stored for an anonymous visitor; the session only after a sign-in.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKey } from '@/boot/start';
import { config } from '@/test/cms';
import { auth, OTHER_BROWSER } from './state';
import { createSupabase } from './supabase';
import { authStorage, arm, disarm, hasAuthReturn, pendingAuthReturn, takeAuthReturn, verifierKey } from './storage';

afterEach(() => {
	localStorage.clear();
	sessionStorage.clear();
	disarm();
	auth.set({ error: null });
	window.history.replaceState(null, '', '/');
	vi.restoreAllMocks();
});

const win = { localStorage } as Window;
const supabaseAnswers = () =>
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => new Response(String(input).includes('/otp') ? '{}' : '{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));

describe('the session storage', () => {
	it('writes nothing before a sign-in', () => {
		const storage = authStorage(config.supabaseUrl, win);
		void storage.setItem(sessionKey(config.supabaseUrl), '{}');
		void storage.setItem(verifierKey(config.supabaseUrl), 'v');
		expect(localStorage.length).toBe(0);
	});
	it('writes once the reader starts to sign in, or a session is already stored', () => {
		const storage = authStorage(config.supabaseUrl, win);
		arm();
		void storage.setItem(sessionKey(config.supabaseUrl), '{"a":1}');
		expect(localStorage.getItem(sessionKey(config.supabaseUrl))).toBe('{"a":1}');
		disarm();
		void storage.setItem(sessionKey(config.supabaseUrl), '{"a":2}');
		expect(localStorage.getItem(sessionKey(config.supabaseUrl))).toBe('{"a":2}');
		void storage.removeItem(sessionKey(config.supabaseUrl));
		expect(localStorage.length).toBe(0);
	});
	it('keeps supabase-js from storing the PKCE verifier of a sign-in the reader did not start', async () => {
		supabaseAnswers();
		const supabase = createSupabase(config);
		await supabase.auth.signInWithOtp({ email: 'a@example.com', options: { shouldCreateUser: false } });
		expect(localStorage.length).toBe(0);
		// started by the reader (src/auth/session.ts arms first): the verifier is kept for the way back
		arm();
		await supabase.auth.signInWithOtp({ email: 'a@example.com', options: { shouldCreateUser: false } });
		expect(localStorage.getItem(verifierKey(config.supabaseUrl))).not.toBeNull();
	});
	it('keeps Realtime notes in memory, not in sessionStorage, and stores nothing for an anonymous visitor', async () => {
		supabaseAnswers();
		const supabase = createSupabase(config);
		await supabase.auth.getSession();
		const adapter = (supabase.realtime as unknown as { socketAdapter?: { socket?: { sessionStore?: unknown } } }).socketAdapter;
		expect(adapter?.socket?.sessionStore).toBeDefined();
		expect(adapter?.socket?.sessionStore).not.toBe(window.sessionStorage);
		const channel = supabase.channel('cms:crumb', { config: { private: true } });
		await supabase.removeChannel(channel);
		expect(localStorage.length).toBe(0);
		expect(sessionStorage.length).toBe(0);
		expect(document.cookie).toBe('');
	});
});

describe('a sign-in coming back', () => {
	it('takes ?code= out of the address when this browser started the sign-in, keeping the hash route', () => {
		localStorage.setItem(verifierKey(config.supabaseUrl, 'f1'), 'v');
		window.history.replaceState(null, '', '/?x=1&sb_flow_id=f1&code=c1#/en/members');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.pathname + window.location.search + window.location.hash).toBe('/?x=1#/en/members');
		expect(hasAuthReturn()).toBe(true);
		expect(Object.fromEntries(pendingAuthReturn() ?? [])).toEqual({ code: 'c1', sb_flow_id: 'f1' });
		expect(pendingAuthReturn()).toBeNull();
		// the reader started it: the session it brings may be stored
		void authStorage(config.supabaseUrl, win).setItem(sessionKey(config.supabaseUrl), '{}');
		expect(localStorage.getItem(sessionKey(config.supabaseUrl))).toBe('{}');
	});
	it('leaves a page own ?code= alone when no sign-in was started here', () => {
		window.history.replaceState(null, '', '/en/recipes?code=42');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.search).toBe('?code=42');
		expect(hasAuthReturn()).toBe(false);
	});
	it('says to open a sign-in link in the browser that asked for it, when this one did not (no code verifier)', () => {
		window.history.replaceState(null, '', '/?code=0b7c4a1e-5d2f-4c3b-9a8e-1f2d3c4b5a69#/en/members');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.search + window.location.hash).toBe('#/en/members');
		expect(auth.get(() => null).error).toBe(OTHER_BROWSER);
		// nothing for supabase-js to do, and nothing stored
		expect(hasAuthReturn()).toBe(false);
		expect(localStorage.length).toBe(0);
		auth.set({ error: null });
		window.history.replaceState(null, '', '/en/members?sb_flow_id=f1abcdef&code=c1');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.search).toBe('');
		expect(auth.get(() => null).error).toBe(OTHER_BROWSER);
	});
	it('says nothing about a page own ?code= that is not Supabase\'s', () => {
		window.history.replaceState(null, '', '/en/recipes?code=SPRING-24');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.search).toBe('?code=SPRING-24');
		expect(auth.get(() => null).error).toBeNull();
	});
	it('takes an error out of the address, and answers an old #access_token link with an error', () => {
		window.history.replaceState(null, '', '/en/members?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.search).toBe('');
		expect(pendingAuthReturn()?.get('error_description')).toBe('Email link is invalid or has expired');
		window.history.replaceState(null, '', '/en/members#access_token=a&refresh_token=r');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.hash).toBe('');
		const old = pendingAuthReturn();
		expect(old?.get('error_description')).toBeTruthy();
		expect(old?.has('access_token')).toBe(false);
		expect(localStorage.length).toBe(0);
	});
	it('leaves any other fragment alone', () => {
		window.history.replaceState(null, '', '/#/en/post#top');
		takeAuthReturn(window, config.supabaseUrl);
		expect(window.location.hash).toBe('#/en/post#top');
		expect(hasAuthReturn()).toBe(false);
	});
});
