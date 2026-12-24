'use no memo';
// The account dialog the header's button opens (shadcn's Dialog): the sign-in form, or for a signed-in
// reader their e-mail and Sign out, or the new-password form after a password reset link.
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from './account-button';
import { signOut } from './session';
import { NewPasswordForm, SignInForm } from './sign-in-form';
import { auth } from './state';

export default function AccountDialog({ onClose }: { onClose: () => void }) {
	const t = useTranslations('Auth');
	const { reader, recovery } = useAuth();
	const [failed, setFailed] = useState<string | null>(null);
	const close = () => {
		auth.set({ recovery: false, error: null });
		onClose();
	};
	return (
		<Dialog open onOpenChange={(open) => !open && close()}>
			<DialogContent closeLabel={t('close')}>
				<DialogHeader>
					<DialogTitle>{recovery ? t('recoveryTitle') : reader ? t('account') : t('dialogTitle')}</DialogTitle>
					{!recovery && <DialogDescription>{reader ? (reader.email ? t('signedInAs', { email: reader.email }) : t('signedIn')) : t('dialogText')}</DialogDescription>}
				</DialogHeader>
				{recovery ? (
					<NewPasswordForm />
				) : reader ? (
					<>
						{failed && (
							<p role="alert" className="text-sm text-destructive">
								{t('failed', { detail: failed })}
							</p>
						)}
						<Button
							variant="outline"
							onClick={() => {
								void signOut().then(close, (error: unknown) => setFailed(error instanceof Error ? error.message : String(error)));
							}}
						>
							{t('signOut')}
						</Button>
					</>
				) : (
					<SignInForm />
				)}
			</DialogContent>
		</Dialog>
	);
}
