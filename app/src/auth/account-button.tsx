'use no memo';
'use no memo';
// The header's sign-in button (its own chunk: the header loads it lazily, after the first paint): "Sign in", or "Account" for a signed-in
// reader; it opens the account dialog (its own chunk, with supabase-js). A stored session or
// the answer of a sign-in link loads supabase-js after the first paint, so the session stays fresh.
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'use-intl';
import { cms } from '@/cms/client';
import { buttonVariants } from '@/components/ui/button-variants';
import { auth, storedReader } from './state';
import { hasAuthReturn } from './storage';

const AccountDialog = lazy(() => import('./account-dialog'));

export function useAuth() {
	const read = () => auth.get(() => storedReader(cms().config.supabaseUrl));
	return useSyncExternalStore(auth.subscribe, read, read);
}

export default function AccountButton() {
	const t = useTranslations('Auth');
	const { reader, recovery, error } = useAuth();
	const [open, setOpen] = useState(false);
	useEffect(() => {
		if (reader || hasAuthReturn()) import('./session').then((m) => m.connectAuth()).catch(() => undefined);
		// once, after the first paint; later sign-ins load it themselves
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	return (
		<>
			<button type="button" className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'shrink-0' })} onClick={() => setOpen(true)} data-auth={reader ? 'signed-in' : 'signed-out'}>
				{reader ? t('account') : t('signIn')}
			</button>
			{/* a reset link or a sign-in that failed on its way back opens the dialog by itself */}
			{(open || recovery || (!!error && !reader)) && (
				<Suspense>
					<AccountDialog onClose={() => setOpen(false)} />
				</Suspense>
			)}
		</>
	);
}
