// Sign-in with supabase-js (loaded after the first paint, src/cms/client.ts getSupabase): e-mail and
// password, magic link, password reset, OAuth with the providers the stack turned on, sign-out. A change
// of reader reloads every cached page, every other CMS read (src/views/data.ts) and the shell, and forgets
// the signed media URLs, so members-only pages, drafts, menus and files follow; the CMS requests carry the stored token from then on (src/cms/rest.ts readerToken).
// Uses supabase-js's own auth (auth-js) for every step; own code only wires its events to the app.
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import type { Supabase } from './supabase';
import { cms, getSupabase } from '@/cms/client';
import { clearSignedMedia } from '@/media/signer';
import { clearQueries } from '@/views/data';
import { auth, type Reader } from './state';
import { arm, pendingAuthReturn } from './storage';
import { http, type Fetch } from '@/lib/http';

let wired: Promise<Supabase> | undefined;

const readerOf = (session: Session | null): Reader | null => (session ? { email: session.user.email ?? null } : null);

/** What a change of the session means for the app (exported for tests). */
export function onAuthChange(event: AuthChangeEvent, session: Session | null): void {
	const before = auth.get(() => null).reader;
	const reader = readerOf(session);
	auth.set({ reader, ...(event === 'PASSWORD_RECOVERY' && { recovery: true }) });
	// a token refresh keeps the reader: nothing to reload
	if ((before?.email ?? null) !== (reader?.email ?? null) || !before !== !reader) {
		const app = cms();
		app.pages.invalidate('all');
		clearQueries();
		clearSignedMedia();
		app.reloadShell().catch(() => undefined);
	}
}

/** supabase-js with its auth events wired to the app (once). */
export function connectAuth(): Promise<Supabase> {
	wired ??= getSupabase().then(async (supabase) => {
		// the callback must not await supabase calls (auth-js holds its lock while it runs)
		supabase.auth.onAuthStateChange((event, session) => {
			if (event !== 'INITIAL_SESSION' || session) onAuthChange(event, session);
		});
		await completeSignIn(supabase, pendingAuthReturn());
		return supabase;
	});
	return wired;
}

/**
 * The answer of a sign-in, taken from the address at boot (src/auth/storage.ts takeAuthReturn, so the
 * router never sees it): a PKCE code becomes the session (auth-js emits PASSWORD_RECOVERY for a reset
 * link, which opens the new-password form); an error (an expired link, a refused OAuth sign-in, a failed
 * exchange) is shown in the sign-in form.
 */
export async function completeSignIn(supabase: Supabase, answer: URLSearchParams | null): Promise<void> {
	const failed = answer?.get('error_description') ?? answer?.get('error');
	if (failed) {
		auth.set({ error: failed });
		return;
	}
	const code = answer?.get('code');
	if (!code) return;
	const flowId = answer?.get('sb_flow_id');
	const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
	if (error) auth.set({ error: error.message });
}

/** The address a sign-in link or OAuth leads back to: this very address, the hash route included. */
const here = () => window.location.href;

async function client(): Promise<Supabase['auth']> {
	arm();
	auth.set({ error: null });
	return (await connectAuth()).auth;
}

const check = <T extends { error: Error | null }>(result: T): T => {
	if (result.error) throw result.error;
	return result;
};

/**
 * Whether a magic-link error only says there is no such user (sign-ups are off: shouldCreateUser false).
 * Treated as sent, so the form never tells who is a member.
 */
export const isUnknownUser = (error: Error | null): boolean =>
	!!error && ((error as { code?: unknown }).code === 'otp_disabled' || /signups not allowed for otp/i.test(error.message));

export async function signInWithPassword(email: string, password: string): Promise<void> {
	check(await (await client()).signInWithPassword({ email, password }));
}

export async function sendMagicLink(email: string): Promise<void> {
	const { error } = await (await client()).signInWithOtp({ email, options: { emailRedirectTo: here(), shouldCreateUser: false } });
	if (error && !isUnknownUser(error)) throw error;
}

export async function sendPasswordReset(email: string): Promise<void> {
	check(await (await client()).resetPasswordForEmail(email, { redirectTo: here() }));
}

export async function setNewPassword(password: string): Promise<void> {
	check(await (await client()).updateUser({ password }));
	auth.set({ recovery: false });
}

export async function signInWithProvider(provider: string): Promise<void> {
	check(await (await client()).signInWithOAuth({ provider: provider as never, options: { redirectTo: here() } }));
}

export async function signOut(): Promise<void> {
	// this device only: the reader's other devices stay signed in
	// auth-js emits SIGNED_OUT: onAuthChange reloads the reads and forgets the signed media URLs
	check(await (await connectAuth()).auth.signOut({ scope: 'local' }));
}

/**
 * The OAuth providers the stack has turned on, from Auth's public settings (GET /auth/v1/settings):
 * `external` has one flag per provider; email, phone and anonymous sign-ins are not providers.
 */
export async function oauthProviders(fetchFn: Fetch = http): Promise<string[]> {
	const { supabaseUrl, key } = cms().config;
	const response = await fetchFn(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: key } });
	if (!response.ok) return [];
	const settings = (await response.json()) as { external?: Record<string, unknown> };
	return Object.entries(settings.external ?? {})
		.filter(([name, on]) => on === true && !['email', 'phone', 'anonymous_users'].includes(name))
		.map(([name]) => name)
		.sort();
}
