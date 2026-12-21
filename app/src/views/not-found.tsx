// Not found (cms_resolve kind `not-found`): a message and a link to the language's home. Search engines
// must not index it: `noindex` says so to the head manager (src/seo, the SEO package reads it); until
// that lands, the view sets <meta name="robots" content="noindex"> itself while it is shown. A language's
// own address without any home page the reader may read shows the language home instead
// (docs/components/cms/language-home.tsx).
import { useEffect } from 'react';
import { useTranslations } from 'use-intl';
import { CmsLink } from '@/components/site/cms-link';
import { homePath } from '@/cms/site';
import { LanguageHome } from './language-home';
import type { ViewProps } from './types';

/** This view's page must not be indexed. */
export const noindex = true;

/** Sets <meta name="robots" content="noindex"> while the component is mounted. */
export function useNoindex(): void {
	useEffect(() => {
		const existing = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
		const meta = existing ?? document.createElement('meta');
		const before = existing?.content;
		meta.name = 'robots';
		meta.content = 'noindex';
		if (!existing) document.head.append(meta);
		return () => {
			if (existing) existing.content = before ?? '';
			else meta.remove();
		};
	}, []);
}

export default function NotFoundView({ shell, lang, location }: ViewProps<'not-found'>) {
	const site = shell.sites.find((s) => s.prefix === location.path || (s.prefix === '' && location.path === '/'));
	if (site && !site.home_path) return <LanguageHome shell={shell} lang={site.lang} />;
	return <NotFound home={homePath(shell, lang)} />;
}

function NotFound({ home }: { home: string }) {
	const t = useTranslations('NotFound');
	useNoindex();
	return (
		<div data-view="not-found" className="page-grid py-(--space-title)">
			<div className="lg:col-start-3 lg:col-end-10">
				<h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
				<p className="mt-4 text-lg text-muted-foreground">{t('text')}</p>
				<p className="mt-8">
					<CmsLink to={home} className="font-medium text-signal underline underline-offset-4 hover:text-foreground">
						{t('home')}
					</CmsLink>
				</p>
			</div>
		</div>
	);
}
