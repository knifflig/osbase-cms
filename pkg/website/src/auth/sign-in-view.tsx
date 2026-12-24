'use no memo';
// The view of a members-only address (cms_resolve answers login-required): says so and shows the sign-in
// form. Once the reader has signed in, every cached page is fetched again (src/auth/session.ts) and this
// address resolves to the page.
import { useTranslations } from 'use-intl';
import type { ViewProps } from '@/views/types';
import { useAuth } from './account-button';
import { SignInForm } from './sign-in-form';

export default function SignInView({ page }: ViewProps<'login-required'>) {
	const t = useTranslations('LoginRequired');
	const { reader } = useAuth();
	return (
		<article className="page-width py-(--space-title)" data-view={page.kind}>
			<h1 className="text-3xl">{t('title')}</h1>
			<p className="mt-4 max-w-(--measure) text-lg text-muted-foreground">{t('text')}</p>
			{/* a signed-in reader who is no member gets the same answer: nothing more to fill in */}
			{!reader && (
				<div className="mt-8 max-w-sm">
					<SignInForm />
				</div>
			)}
		</article>
	);
}
