'use no memo';
// The header bar (ported from the starter's components/site-header.tsx): the site's title (from the CMS,
// per language) linking the language's home, the header menu (with the sign-in button at its Sign in
// item; a CMS before API 2.5 gets the button at the bar's end), the languages and the colour
// scheme. From lg up everything sits in the bar; below, and whenever the menu does not fit the bar, a menu
// button opens the whole menu in a sheet. The logo (a URL or a cms_media key, signed like every CMS image)
// comes with the views' chunk (src/components/site/site-logo.tsx), and so does the favicon.
import { Suspense, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { DesktopNavLazy } from '@/components/site/desktop-nav-lazy';
import { HeaderBar } from '@/components/site/header-bar';
import { MobileNav } from '@/components/site/mobile-nav';
import { ThemeToggle } from '@/components/site/theme-toggle';
import { buttonVariants } from '@/components/ui/button-variants';
import { borrowing } from '@/auth/borrowed';
import type { Shell } from '@/cms/contract';
import { HEADER_MENU, menuOrientation, menuTree, signInInMenus, type Orientation } from '@/cms/menu';
import { homePath, siteFor } from '@/cms/site';
import { textDirection } from '@/i18n/direction';
import { useRouter } from '@/router/context';
import { ErrorBoundary } from '../error-boundary';
import { SiteFavicon, SiteLogo, ThemeFonts } from '@/views/registry';
import { ChunkPending } from '../skeletons';
import { SignIn, SignInHost, signInSlot } from './sign-in';

// the header's own sign-in button, against a CMS before API 2.5 (no Sign in item in the menus)
const OWN_BUTTON = buttonVariants({ variant: 'ghost', size: 'sm', className: 'shrink-0' });

// the menu's place in the room between the title and the controls (the settings' Orientation); "safe"
// keeps the start reachable when the items do not fit (the bar then collapses into the menu button)
const PLACE: Record<Orientation, string> = { left: 'justify-start', middle: 'justify-center-safe', right: 'justify-end-safe' };

export function SiteHeader({ shell, lang, path, languages }: { shell: Shell; lang: string; path: string; languages: ReactNode }) {
	const t = useTranslations('Shell');
	const router = useRouter();
	const site = siteFor(shell, lang);
	// API 2.5: the sign-in button sits at the menu's Sign in item (in the bar and in the sheet); the
	// preview (a lent sign-in) has no button, so its Sign in item is left out, slot and all
	const inMenus = signInInMenus(shell);
	const items = menuTree(shell.menus, lang, HEADER_MENU, router.href, inMenus && !borrowing());
	const wordmark = !!site?.logo && !!site.logo_wordmark;
	const title = site?.title ?? '';
	const orientation = menuOrientation(shell, HEADER_MENU);
	return (
		<header className="sticky top-0 z-40 border-b bg-background">
			<HeaderBar className="group/bar page-width flex h-(--header-height) items-center gap-6">
				<a href={router.href(homePath(shell, lang))} className="flex shrink-0 items-center gap-2.5 rounded-md text-base font-semibold tracking-tight whitespace-nowrap">
					{site?.logo && (
						// a logo that cannot load leaves its place empty, never the page
						<ErrorBoundary fallback={() => null}>
							<Suspense fallback={<ChunkPending />}>
								<SiteLogo site={site} />
							</Suspense>
						</ErrorBoundary>
					)}
					{!wordmark && <span>{title}</span>}
				</a>
				{/* the theme's fonts from the vault, signed (only a theme that has some) */}
				{shell.theme_css.includes('cms-media:') && (
					<ErrorBoundary fallback={() => null}>
						<Suspense fallback={<ChunkPending />}>
							<ThemeFonts css={shell.theme_css} />
						</Suspense>
					</ErrorBoundary>
				)}
				{/* always mounted: a favicon that goes away is taken out of the document again */}
				<ErrorBoundary fallback={() => null}>
					<Suspense fallback={<ChunkPending />}>
						<SiteFavicon site={site} />
					</Suspense>
				</ErrorBoundary>
				<div className="hidden min-w-0 flex-1 items-center justify-between gap-6 lg:flex">
					{/* room for the focus outline at the edges; hidden (and out of the tab order) when it overflows */}
					<div data-nav-slot data-orientation={orientation} className={`-mx-1 -my-1 flex min-w-0 flex-1 ${PLACE[orientation]} [scrollbar-width:none] overflow-x-auto px-1 py-1 group-data-collapsed/bar:invisible`}>
						<DesktopNavLazy items={items} path={path} label={t('mainNav')} external={t('externalLink')} signIn={signInSlot} />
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
						menu={{ items, path, signIn: signInSlot }}
					>
						<div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
							{languages}
							<ThemeToggle />
						</div>
					</MobileNav>
				</div>
				{/* a CMS before 2.5: the header's own button at its end */}
				{!inMenus && <SignIn className={OWN_BUTTON} />}
				<SignInHost />
			</HeaderBar>
		</header>
	);
}
