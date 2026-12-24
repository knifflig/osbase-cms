'use no memo';
// The sign-in form (shadcn's Input and Button; the flow is supabase-js auth, src/auth/session.ts):
// e-mail with a password or with a magic link, a password reset link, and one button per OAuth provider
// the stack turned on. A new password after a reset link: NewPasswordForm.
import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from './account-button';
import { auth, OTHER_BROWSER } from './state';
import { oauthProviders, sendMagicLink, sendPasswordReset, setNewPassword, signInWithPassword, signInWithProvider } from './session';

type Mode = 'password' | 'link' | 'reset';
type Status = { kind: 'idle' | 'busy' | 'done' } | { kind: 'error'; detail: string };

const detailOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function useSubmit(run: () => Promise<void>) {
	const [status, setStatus] = useState<Status>({ kind: 'idle' });
	const submit = (event: SubmitEvent) => {
		event.preventDefault();
		setStatus({ kind: 'busy' });
		run().then(
			() => setStatus({ kind: 'done' }),
			(error: unknown) => setStatus({ kind: 'error', detail: detailOf(error) }),
		);
	};
	return [status, submit] as const;
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
	const id = useId();
	return (
		<div className="grid gap-2">
			{/* a plain label: shadcn's Label carries peer-* classes for controls this form does not have */}
			<label htmlFor={id} className="text-sm leading-none font-medium">
				{label}
			</label>
			{children(id)}
		</div>
	);
}

function Message({ status, done }: { status: Status; done?: string }) {
	const t = useTranslations('Auth');
	if (status.kind === 'error')
		return (
			<p role="alert" className="text-sm text-destructive">
				{status.detail === OTHER_BROWSER ? t('otherBrowser') : t('failed', { detail: status.detail })}
			</p>
		);
	if (status.kind === 'done' && done)
		return (
			<p role="status" className="text-sm text-muted-foreground">
				{done}
			</p>
		);
	return null;
}

export function SignInForm() {
	const t = useTranslations('Auth');
	const [mode, setMode] = useState<Mode>('password');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [providers, setProviders] = useState<string[]>([]);
	useEffect(() => {
		let on = true;
		oauthProviders().then(
			(list) => on && setProviders(list),
			() => undefined,
		);
		return () => {
			on = false;
		};
	}, []);
	const [status, submit] = useSubmit(() => (mode === 'password' ? signInWithPassword(email, password) : mode === 'link' ? sendMagicLink(email) : sendPasswordReset(email)));
	const busy = status.kind === 'busy';
	// a sign-in that failed on its way back (an expired link, a refused OAuth sign-in) shows here
	const returned = useAuth().error;
	const shown: Status = status.kind === 'idle' && returned ? { kind: 'error', detail: returned } : status;
	const done = mode === 'link' ? t('linkSent') : mode === 'reset' ? t('resetSent') : undefined;
	const switchTo = (next: Mode) => () => setMode(next);
	return (
		<div className="grid gap-4">
			<form className="grid gap-4" onSubmit={submit} data-auth-form={mode}>
				<Field label={t('email')}>{(id) => <Input id={id} type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
				{mode === 'password' && (
					<Field label={t('password')}>
						{(id) => <Input id={id} type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}
					</Field>
				)}
				<Message status={shown} done={done} />
				<Button type="submit" disabled={busy}>
					{mode === 'password' ? t('submit') : mode === 'link' ? t('sendLink') : t('sendReset')}
				</Button>
			</form>
			<div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
				{mode !== 'password' && (
					<Button variant="link" size="sm" className="px-0" onClick={switchTo('password')}>
						{t('withPassword')}
					</Button>
				)}
				{mode !== 'link' && (
					<Button variant="link" size="sm" className="px-0" onClick={switchTo('link')}>
						{t('withLink')}
					</Button>
				)}
				{mode !== 'reset' && (
					<Button variant="link" size="sm" className="px-0" onClick={switchTo('reset')}>
						{t('forgot')}
					</Button>
				)}
			</div>
			{providers.length > 0 && (
				<div className="grid gap-2 border-t pt-4">
					<p className="text-xs text-muted-foreground">{t('or')}</p>
					{providers.map((provider) => (
						<Button key={provider} variant="outline" onClick={() => {
							void signInWithProvider(provider).catch((error: unknown) => auth.set({ error: detailOf(error) }));
						}}>
							{t('provider', { provider: provider.charAt(0).toUpperCase() + provider.slice(1) })}
						</Button>
					))}
				</div>
			)}
		</div>
	);
}

export function NewPasswordForm() {
	const t = useTranslations('Auth');
	const [password, setPassword] = useState('');
	const [status, submit] = useSubmit(() => setNewPassword(password));
	return (
		<form className="grid gap-4" onSubmit={submit}>
			<Field label={t('newPassword')}>
				{(id) => <Input id={id} type="password" name="new-password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />}
			</Field>
			<Message status={status} done={t('passwordSet')} />
			<Button type="submit" disabled={status.kind === 'busy'}>
				{t('setPassword')}
			</Button>
		</form>
	);
}
