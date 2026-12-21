'use no memo';
// The footer (ported from the starter's components/site-footer.tsx, without its template and analytics
// parts): the site's title linking the home page, then the CMS's menu "footer" in the page's language
// (sub-items follow their item). It wraps on small screens.
import { useTranslations } from 'use-intl';
import { MenuLabel, newTab } from '@/components/site/menu-label';
import type { Shell } from '@/cms/contract';
import { FOOTER_MENU, menuTree } from '@/cms/menu';
import { homePath, siteFor } from '@/cms/site';
import { useRouter } from '@/router/context';

const quiet = 'text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground';

export function SiteFooter({ shell, lang }: { shell: Shell; lang: string }) {
	const t = useTranslations('Shell');
	const router = useRouter();
	const items = menuTree(shell.menus, lang, FOOTER_MENU, router.href).flatMap((i) => [i, ...i.children]);
	return (
		<footer className="mt-(--space-section) border-t text-sm">
			<div className="page-width flex flex-wrap items-center gap-x-8 gap-y-4 py-6">
				<a href={router.href(homePath(shell, lang))} className="transition-colors duration-(--duration-fast) hover:text-signal">
					{siteFor(shell, lang)?.title}
				</a>
				{items.length > 0 && (
					<nav aria-label={t('footerNav')}>
						<ul className="flex flex-wrap gap-x-6 gap-y-2">
							{items.map((i) => (
								<li key={i.href + i.label}>
									{i.external ? (
										<a href={i.href} {...newTab} className={quiet}>
											<MenuLabel item={i} external={t('externalLink')} />
										</a>
									) : (
										<a href={i.href} hrefLang={i.hrefLang} className={quiet}>
											{i.label}
										</a>
									)}
								</li>
							))}
						</ul>
					</nav>
				)}
			</div>
		</footer>
	);
}
