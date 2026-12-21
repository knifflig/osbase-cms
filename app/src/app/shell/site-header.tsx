'use no memo';
// The header bar (ported from the starter's components/site-header.tsx): the site's title (from the CMS,
// per language) linking the language's home, the header menu at the end, the languages and the colour
// scheme. From lg up everything sits in the bar; below, and whenever the menu does not fit the bar, a menu
// button opens the whole menu in a sheet. The logo is a cms_media key: it needs media signing, which the
// views package adds (until then a logo given as a URL shows, a media key shows the title).
import { lazy, Suspense, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { DesktopNavLazy } from '@/components/site/desktop-nav-lazy';
import { HeaderBar } from '@/components/site/header-bar';
import { MobileNav } from '@/components/site/mobile-nav';
import { ThemeToggle } from '@/components/site/theme-toggle';
import type { Shell } from '@/cms/contract';
import { HEADER_MENU, menuTree } from '@/cms/menu';
import { homePath, siteFor } from '@/cms/site';
import { textDirection } from '@/i18n/direction';
import { useRouter } from '@/router/context';

// sign-in: its own chunk, so the first page's JavaScript stays within its budget
const AccountButton = lazy(() => import('@/auth/account-button'));

const isUrl = (value: string | null | undefined): value is string => !!value && /^https?:\/\//.test(value);

export function SiteHeader({ shell, lang, path, languages }: { shell: Shell; lang: string; path: string; languages: ReactNode }) {
	const t = useTranslations('Shell');
	const router = useRouter();
	const site = siteFor(shell, lang);
	const items = menuTree(shell.menus, lang, HEADER_MENU, router.href);
	const logo = isUrl(site?.logo) ? site.logo : null;
	const wordmark = !!logo && !!site?.logo_wordmark;
	const title = site?.title ?? '';
	return (
		<header className="sticky top-0 z-40 border-b bg-background">
			<HeaderBar className="group/bar page-width flex h-(--header-height) items-center gap-6">
				<a href={router.href(homePath(shell, lang))} className="flex shrink-0 items-center gap-2.5 rounded-md text-lg font-semibold whitespace-nowrap">
					{logo && <img src={logo} alt={wordmark ? (site?.logo_alt ?? site?.logo_name ?? title) : ''} className={wordmark ? 'h-[39px] w-auto' : 'h-7 w-auto'} />}
					{!wordmark && <span>{title}</span>}
				</a>
				<div className="hidden min-w-0 flex-1 items-center justify-end gap-6 self-stretch lg:flex">
					<div data-nav-slot className="-mx-1 flex min-w-0 flex-1 [scrollbar-width:none] items-center justify-end-safe self-stretch overflow-x-auto px-1 group-data-collapsed/bar:invisible">
						<DesktopNavLazy items={items} path={path} label={t('mainNav')} external={t('externalLink')} />
					</div>
					<div className="flex items-center gap-3">
						{languages}
						<ThemeToggle />
					</div>
				</div>
				<div className="ms-auto lg:hidden lg:group-data-collapsed/bar:block">
					<MobileNav
						dir={textDirection(lang)}
						labels={{ open: t('openMenu'), close: t('closeMenu'), title: t('menu'), nav: t('mainNav'), external: t('externalLink') }}
						menu={{ items, path }}
					>
						<div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
							{languages}
							<ThemeToggle />
						</div>
					</MobileNav>
				</div>
				<Suspense>
					<AccountButton />
				</Suspense>
			</HeaderBar>
		</header>
	);
}
