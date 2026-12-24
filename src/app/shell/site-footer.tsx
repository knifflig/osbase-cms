'use no memo';
// The footer (ported from the starter's components/site-footer.tsx, without its template and analytics
// parts): the site's title linking the home page, then the CMS's menu "footer" in the page's language
// (sub-items follow their item; its Sign in item, API 2.5, is the sign-in button, left out in the preview), placed by the menu's orientation (cms_shell.menu_orientation), and on
// the right the reference to osBase CMS: the version (the plugin's, from the config's pluginVersion, else
// the web app's own) and a link to star its repository. The link
// is a plain link: no request goes to GitHub until it is clicked (no live star count, privacy rule).
// The site hides the reference with the footer menu's "Hide plugin reference" (sites[].hide_reference).
// Below md everything stacks.
import { useTranslations } from 'use-intl';
import { MenuLabel, newTab } from '@/components/site/menu-label';
import { borrowing } from '@/auth/borrowed';
import type { Shell } from '@/cms/contract';
import { FOOTER_MENU, itemKey, menuOrientation, menuTree, signInInMenus, type Orientation } from '@/cms/menu';
import { homePath, siteFor } from '@/cms/site';
import { useRouter } from '@/router/context';
import { SignIn } from './sign-in';

const quiet = 'text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground';
export const REPOSITORY = 'https://github.com/knifflig/osbase-cms';
// the menu's place in the row between the title and the reference, from md up
const PLACE: Record<Orientation, string> = { left: 'md:justify-start', middle: 'md:justify-center', right: 'md:justify-end' };

export function SiteFooter({ shell, lang, version }: { shell: Shell; lang: string; version: string }) {
	const t = useTranslations('Shell');
	const router = useRouter();
	const site = siteFor(shell, lang);
	const items = menuTree(shell.menus, lang, FOOTER_MENU, router.href, signInInMenus(shell) && !borrowing()).flatMap((i) => [i, ...i.children]);
	const orientation = menuOrientation(shell, FOOTER_MENU);
	return (
		<footer className="mt-(--space-section) border-t text-sm">
			<div className="page-width flex flex-col gap-x-8 gap-y-4 py-6 md:flex-row md:items-center">
				<a href={router.href(homePath(shell, lang))} className="shrink-0 font-semibold tracking-tight">
					{site?.title}
				</a>
				<div className={`flex min-w-0 flex-1 ${PLACE[orientation]}`} data-orientation={orientation}>
					{items.length > 0 && (
						<nav aria-label={t('footerNav')}>
							<ul className="flex flex-wrap gap-x-6 gap-y-2">
								{items.map((i) => (
									<li key={itemKey(i)} data-sign-in={i.kind === 'sign-in' ? '' : undefined}>
										{i.kind === 'sign-in' ? (
											<SignIn className={quiet} />
										) : i.external ? (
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
				{!site?.hide_reference && <Reference version={version} />}
			</div>
		</footer>
	);
}

/** "Built with osBase CMS in Obsidian · v1.2.3 · ★ Star on GitHub". */
function Reference({ version }: { version: string }) {
	const t = useTranslations('Shell');
	return (
		<p data-reference="" role="group" aria-label={t('reference')} className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
			<span>{t('builtWith')}</span>
			<span aria-hidden="true">·</span>
			<span className="font-mono tabular-nums">{t('version', { version })}</span>
			<span aria-hidden="true">·</span>
			<a href={REPOSITORY} {...newTab} data-router-ignore className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 ${quiet}`}>
				<span aria-hidden="true">★</span>
				{t('starOnGitHub')}
				<span className="sr-only"> {t('externalLink')}</span>
			</a>
		</p>
	);
}
