// The privacy rule: nothing is stored for an anonymous visitor; the session only after a sign-in.
import { createClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionKey } from '@/boot/start';
import { config } from '@/test/cms';
import { authStorage, arm, disarm } from './storage';

afterEach(() => {
	localStorage.clear();
	disarm();
	window.history.replaceState(null, '', '/');
	vi.restoreAllMocks();
});

const win = { localStorage, location: window.location } as Window;

describe('the session storage', () => {
	it('writes nothing before a sign-in', () => {
		const storage = authStorage(config.supabaseUrl, win);
		void storage.setItem(sessionKey(config.supabaseUrl), '{}');
		void storage.setItem(`${sessionKey(config.supabaseUrl)}-code-verifier`, 'v');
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
	it('writes the session a sign-in link brings back', () => {
		window.history.replaceState(null, '', '/en/post#access_token=x&refresh_token=y&type=magiclink');
		void authStorage(config.supabaseUrl, win).setItem(sessionKey(config.supabaseUrl), '{}');
		expect(localStorage.length).toBe(1);
	});
	it('keeps supabase-js from storing anything for an anonymous visitor (auth, realtime)', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
		const supabase = createClient(config.supabaseUrl, config.key, { auth: { persistSession: true, autoRefreshToken: false, storage: authStorage(config.supabaseUrl, win) } });
		await supabase.auth.getSession();
		const channel = supabase.channel('cms:crumb', { config: { private: true } });
		await supabase.removeChannel(channel);
		expect(localStorage.length).toBe(0);
		expect(sessionStorage.length).toBe(0);
		expect(document.cookie).toBe('');
	});
});
