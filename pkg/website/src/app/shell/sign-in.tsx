'use no memo';
// The sign-in button where a menu has its Sign in item (and, against a CMS before API 2.5, at the
// header's end), and the one host of the account dialog. Both come from the sign-in chunk
// (src/auth/account-button.tsx), loaded lazily so the first page's JavaScript stays within its budget.
// While the chunk loads, an invisible copy of the label keeps the button's place, so nothing beside it
// moves. Obsidian's preview (a lent sign-in) shows neither.
import { lazy, Suspense } from 'react';
import { useTranslations } from 'use-intl';
import { borrowing } from '@/auth/borrowed';
import type { SignInProps, SignInSlot } from '@/cms/menu';
import { cx } from '@/lib/cx';

const AccountButton = lazy(() => import('@/auth/account-button'));
const AccountHost = lazy(() => import('@/auth/account-button').then((m) => ({ default: m.AccountHost })));

/** The button in the look of the place it sits in (`className`); `props` go on the button (see SignInSlot). */
export function SignIn({ className, props }: { className: string; props?: SignInProps }) {
	const t = useTranslations('Auth');
	if (borrowing()) return null;
	return (
		<Suspense
			fallback={
				<span aria-hidden="true" className={cx(className, 'invisible')}>
					{t('signIn')}
				</span>
			}
		>
			<AccountButton className={className} {...props} />
		</Suspense>
	);
}

/** Mounted once in the shell: keeps the session fresh and shows the account dialog. */
export function SignInHost() {
	if (borrowing()) return null;
	return (
		<Suspense>
			<AccountHost />
		</Suspense>
	);
}

/** The sign-in button for a menu's Sign in item, in the look the menu gives it. */
export const signInSlot: SignInSlot = (className, props) => <SignIn className={className} props={props} />;
