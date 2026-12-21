// Sign-in with supabase-js (loaded after the first paint, src/cms/client.ts getSupabase): e-mail and
// password, magic link, password reset, OAuth with the providers the stack turned on, sign-out. A change
// of reader reloads every cached page and the shell, so members-only pages, drafts and menus follow; the
// CMS requests carry the stored token from then on (src/cms/rest.ts readerToken).
// Uses supabase-js's own auth (auth-js) for every step; own code only wires its events to the app.
import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import { cms, getSupabase } from '@/cms/client';
import { auth, type Reader } from './state';
import { arm, pendingAuthReturn } from './storage';

let wired: Promise<SupabaseClient> | undefined;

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
		app.reloadShell().catch(() => undefined);
	}
}

/** supabase-js with its auth events wired to the app (once). */
export function connectAuth(): Promise<SupabaseClient> {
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
 * The answer of a sign-in link, taken from the address at boot (src/auth/storage.ts takeAuthReturn, so
 * the router never sees it): its tokens become the session; a password reset link opens the new-password
 * form. An error answer (an expired link) leaves the reader signed out.
 */
export async function completeSignIn(supabase: SupabaseClient, answer: URLSearchParams | null): Promise<void> {
	const access_token = answer?.get('access_token');
	const refresh_token = answer?.get('refresh_token');
	if (!access_token || !refresh_token) return;
	const { error } = await supabase.auth.setSession({ access_token, refresh_token });
	if (!error && answer?.get('type') === 'recovery') auth.set({ recovery: true });
}

/** The address a sign-in link or OAuth leads back to: this page, without a fragment. */
const here = () => window.location.href.split('#')[0] ?? window.location.href;

async function client(): Promise<SupabaseClient['auth']> {
	arm();
	return (await connectAuth()).auth;
}

const check = <T extends { error: Error | null }>(result: T): T => {
	if (result.error) throw result.error;
	return result;
};

export async function signInWithPassword(email: string, password: string): Promise<void> {
	check(await (await client()).signInWithPassword({ email, password }));
}

export async function sendMagicLink(email: string): Promise<void> {
	check(await (await client()).signInWithOtp({ email, options: { emailRedirectTo: here(), shouldCreateUser: false } }));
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
	check(await (await connectAuth()).auth.signOut());
}

/**
 * The OAuth providers the stack has turned on, from Auth's public settings (GET /auth/v1/settings):
 * `external` has one flag per provider; email, phone and anonymous sign-ins are not providers.
 */
export async function oauthProviders(fetchFn: typeof fetch = fetch): Promise<string[]> {
	const { supabaseUrl, key } = cms().config;
	const response = await fetchFn(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: key } });
	if (!response.ok) return [];
	const settings = (await response.json()) as { external?: Record<string, unknown> };
	return Object.entries(settings.external ?? {})
		.filter(([name, on]) => on === true && !['email', 'phone', 'anonymous_users'].includes(name))
		.map(([name]) => name)
		.sort();
}
