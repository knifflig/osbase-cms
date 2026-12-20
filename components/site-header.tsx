import { getLocale, getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { Suspense, type ReactNode } from "react";
import { MobileNav } from "@/components/mobile-nav";
import { HeaderBar } from "@/components/site/header-bar";
import { Nav } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { toUrl } from "@/lib/cms/paths";
import { mediaUrl } from "@/lib/cms/media-url";
import { homePath, mediaFor, siteFor } from "@/lib/cms/queries";
import { textDirection } from "@/lib/i18n/direction";

// The header bar, sticky on a hairline: the site's logo and title (from the CMS, per language) linking the
// language's home page, the main menu, the languages and the colour scheme. From lg up everything sits in
// the bar; below, and whenever the menu does not fit the bar (components/site/header-bar.tsx), a menu
// button opens the whole menu in a sheet.
export async function SiteHeader({ languages }: { languages: ReactNode }) {
  const [locale, t, tTheme] = await Promise.all([getLocale(), getTranslations(), getTranslations("Theme")]);
  const [site, home] = await Promise.all([siteFor(locale), homePath(locale)]);
  const [logo] = site.logo ? await mediaFor([site.logo]) : [];
  const logoSrc = logo?.kind === "image" ? mediaUrl(logo) : null;
  // a wordmark shows the name itself: no title next to it, and the logo's alternative text names the site
  const wordmark = !!logoSrc && !!site.logo_wordmark;
  const themeLabels = {
    label: tTheme("label"),
    toDark: tTheme("toDark"),
    toLight: tTheme("toLight"),
  };
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <HeaderBar className="group/bar page-width flex h-(--header-height) items-center gap-6">
        <NextLink
          href={toUrl(home)}
          className="flex shrink-0 items-center gap-2.5 rounded-md text-base font-semibold tracking-tight whitespace-nowrap"
        >
          {logoSrc && (
            // eslint-disable-next-line @next/next/no-img-element -- any format (SVG too), at its own ratio
            <img
              src={logoSrc}
              alt={wordmark ? (site.logo_alt ?? site.logo_name ?? site.title ?? "") : ""}
              width={logo.width ?? undefined}
              height={logo.height ?? undefined}
              className="h-7 w-auto"
            />
          )}
          {!wordmark && <span>{site.title}</span>}
        </NextLink>
        <div className="hidden min-w-0 flex-1 items-center justify-between gap-6 lg:flex">
          {/* room for the focus outline at the edges; hidden (and out of the tab order) when it overflows */}
          <div
            data-nav-slot
            className="-mx-1 -my-1 min-w-0 flex-1 [scrollbar-width:none] overflow-x-auto px-1 py-1 group-data-collapsed/bar:invisible"
          >
            {/* the menu is CMS data: it streams in its own Suspense boundary */}
            <Suspense>
              <Nav lang={locale} />
            </Suspense>
          </div>
          <div className="flex items-center gap-3">
            {languages}
            <ThemeToggle labels={themeLabels} />
          </div>
        </div>
        <div className="ms-auto lg:hidden lg:group-data-collapsed/bar:block">
          <MobileNav
            dir={textDirection(locale)}
            labels={{ open: t("Shell.openMenu"), close: t("Shell.closeMenu"), title: t("Shell.menu") }}
          >
            <Suspense>
              <Nav lang={locale} vertical />
            </Suspense>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
              {languages}
              <ThemeToggle labels={themeLabels} />
            </div>
          </MobileNav>
        </div>
      </HeaderBar>
    </header>
  );
}
