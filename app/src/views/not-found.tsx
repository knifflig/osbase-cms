// Not found (cms_resolve kind `not-found`): a message and a link to the language's home. Its robots
// noindex comes from the head manager (src/seo/head.ts, by the answer's kind), not from this view. A language's
// own address without any home page the reader may read shows the language home instead
// (the starter's components/cms/language-home.tsx).
import { useTranslations } from 'use-intl';
import { CmsLink } from '@/components/site/cms-link';
import { homePath } from '@/cms/site';
import { LanguageHome } from './language-home';
import type { ViewProps } from './types';

export default function NotFoundView({ shell, lang, location }: ViewProps<'not-found'>) {
	const site = shell.sites.find((s) => s.prefix === location.path || (s.prefix === '' && location.path === '/'));
	if (site && !site.home_path) return <LanguageHome shell={shell} lang={site.lang} />;
	return <NotFound home={homePath(shell, lang)} />;
}

function NotFound({ home }: { home: string }) {
	const t = useTranslations('NotFound');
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
