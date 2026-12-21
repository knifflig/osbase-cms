'use no memo';
// The site's languages (ported from the starter's components/language-switcher.tsx). The current language
// links to this page; another links to this page's translation when the CMS knows one, else to that
// language's home. A language is offered only when that target is in it. Hidden with fewer than two.
import { useTranslations } from 'use-intl';
import type { Shell } from '@/cms/contract';
import { homePath, langOf } from '@/cms/site';
import { languageName } from '@/i18n/names';
import { useRouter } from '@/router/context';
import { cx } from '@/lib/cx';

export function LanguageSwitcher({ shell, lang, path, translations = {} }: { shell: Shell; lang: string; path?: string; translations?: Record<string, string> | null }) {
	const t = useTranslations('Language');
	const router = useRouter();
	const items = shell.sites.flatMap((site) => {
		const home = homePath(shell, site.lang);
		const target = site.lang === lang ? (path ?? home) : (translations?.[site.lang] ?? home);
		return langOf(shell, target) === site.lang ? [{ site, target }] : [];
	});
	if (items.length < 2) return null;
	return (
		<nav aria-label={t('label')}>
			<ul className="flex flex-wrap gap-1 text-sm">
				{items.map(({ site, target }) => {
					const current = site.lang === lang;
					return (
						<li key={site.lang}>
							<a
								href={router.href(target)}
								hrefLang={site.lang}
								lang={site.lang}
								aria-current={current ? 'page' : undefined}
								className={cx('rounded-md px-2 py-1 transition-colors duration-(--duration-fast) hover:text-foreground', current ? 'font-medium text-foreground' : 'text-muted-foreground')}
							>
								{site.name || languageName(site.lang)}
							</a>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
