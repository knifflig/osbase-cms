// What the page shows when the site cannot start or a page cannot be shown: a message that says what to
// do (config, API version, unknown site, no connection), in the address's language.
import { IntlProvider, useTranslations } from 'use-intl';
import { ConfigError } from '@/boot/config';
import { CMS_API_MAJORS } from '@/cms/contract';
import { CmsRequestError } from '@/cms/rest';
import { ApiVersionError } from '@/cms/shell';
import { useMessages } from '@/i18n/messages';
import { buttonVariants } from '@/components/ui/button-variants';
import { RedirectLoopError, UnknownSiteError } from './init';

export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
	const t = useTranslations();
	const text =
		error instanceof ConfigError
			? t('App.configError', { detail: error.message.replace(/^config\.json is not valid: /, '') })
			: error instanceof ApiVersionError
				? t('App.apiVersion', { version: error.version, majors: CMS_API_MAJORS.map((m) => `${m}.x`).join(', ') })
				: error instanceof UnknownSiteError
					? t('App.unknownSite', { vaultId: error.vaultId })
					: error instanceof RedirectLoopError
						? t('App.redirectLoop')
						: error instanceof CmsRequestError && error.answer.status === 0
						? t('App.unreachable')
						: t('Error.text');
	return (
		<div role="alert" className="page-width py-(--space-section)">
			<h1 className="text-2xl">{t('Error.title')}</h1>
			<p className="mt-4 max-w-(--measure) text-muted-foreground">{text}</p>
			{retry && (
				<button type="button" className={buttonVariants({ variant: 'outline', className: 'mt-6' })} onClick={retry}>
					{t('Error.retry')}
				</button>
			)}
		</div>
	);
}

/** The whole page when boot failed (outside the app's own IntlProvider). */
export function Fatal({ error, lang }: { error: unknown; lang: string }) {
	const messages = useMessages(lang);
	return (
		<IntlProvider locale={lang} messages={messages}>
			<main id="main">
				<Problem error={error} retry={() => window.location.reload()} />
			</main>
		</IntlProvider>
	);
}
