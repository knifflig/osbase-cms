'use no memo';
// Sign-in, in its own chunk (the shell loads it lazily, after the first paint). Two parts:
// - AccountButton: "Sign in", or "Account" for a signed-in reader. It sits where the menus' Sign in item
//   is (cms_menus.kind 'sign-in', API 2.5), in the header, the footer or the mobile sheet; against an
//   older CMS the header has one at its end. Any number of them open the same dialog.
// - AccountHost: always mounted once (outside the menus, so a menu without a shown Sign in item, or a
//   closed mobile sheet, changes nothing): it connects a stored session or the answer of a sign-in link
//   after the first paint, so the session stays fresh, and shows the account dialog (its own chunk, with
//   supabase-js) when a button asks for it, after a reset link, or when a sign-in failed on its way back.
import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { useTranslations } from 'use-intl';
import { cms } from '@/cms/client';
import { borrowing } from './borrowed';
import { auth, storedReader } from './state';
import { hasAuthReturn } from './storage';

const AccountDialog = lazy(() => import('./account-dialog'));

export function useAuth() {
	// a lent sign-in (Obsidian's preview) is a signed-in reader without an e-mail to show
	const read = () => auth.get(() => (borrowing() ? { email: null } : storedReader(cms().config.supabaseUrl)));
	return useSyncExternalStore(auth.subscribe, read, read);
}

// whether a button asked for the dialog (the host shows it)
let asked = false;
const listeners = new Set<() => void>();
const dialog = {
	get: () => asked,
	set(open: boolean) {
		asked = open;
		for (const listener of listeners) listener();
	},
	subscribe(listener: () => void) {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
};

/** The button; `className` gives it the look of the place it sits in (a menu item, the footer's links). */
export default function AccountButton({ className }: { className: string }) {
	const t = useTranslations('Auth');
	const { reader } = useAuth();
	// the preview reads with the editor's sign-in from Obsidian: nothing to sign in to or out of here
	if (borrowing()) return null;
	return (
		<button type="button" className={className} onClick={() => dialog.set(true)} data-auth={reader ? 'signed-in' : 'signed-out'}>
			{reader ? t('account') : t('signIn')}
		</button>
	);
}

export function AccountHost() {
	const { reader, recovery, error } = useAuth();
	const open = useSyncExternalStore(dialog.subscribe, dialog.get, dialog.get);
	useEffect(() => {
		if (!borrowing() && (reader || hasAuthReturn())) import('./session').then((m) => m.connectAuth()).catch(() => undefined);
		// once, after the first paint; later sign-ins load it themselves
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	if (borrowing()) return null;
	// a reset link or a sign-in that failed on its way back opens the dialog by itself
	if (!open && !recovery && !(error && !reader)) return null;
	return (
		<Suspense>
			<AccountDialog onClose={() => dialog.set(false)} />
		</Suspense>
	);
}
