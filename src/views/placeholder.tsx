// A stand-in view for every kind until the real views land: the kind and the title the CMS resolved.
import { useTranslations } from 'use-intl';
import type { AnyViewProps } from './types';

export default function Placeholder({ page }: AnyViewProps) {
	const t = useTranslations();
	const title =
		page.kind === 'entry'
			? page.entry.title
			: page.kind === 'listing'
				? (page.title ?? page.base)
				: page.kind === 'not-found'
					? t('NotFound.title')
					: t('LoginRequired.title');
	const text = page.kind === 'not-found' ? t('NotFound.text') : page.kind === 'login-required' ? t('LoginRequired.text') : page.kind === 'entry' ? page.entry.description : page.description;
	return (
		<article className="page-width py-(--space-title)" data-view={page.kind}>
			<p className="text-sm text-muted-foreground">{t('Placeholder.kind', { kind: page.kind })}</p>
			<h1 className="mt-2 text-3xl">{title}</h1>
			{text && <p className="mt-4 max-w-(--measure) text-lg text-muted-foreground">{text}</p>}
		</article>
	);
}
