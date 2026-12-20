import { GlobeIcon, MonitorActivityIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { Suspense } from "react";
import { PrivacySettings } from "@/components/consent";
import { GitHubIcon } from "@/components/site/github-icon";
import { MenuLabel, newTab } from "@/components/site/menu-label";
import { StarButton } from "@/components/site/star-button";
import { dev, templateLink } from "@/flags";
import { consentManaged } from "@/lib/analytics/config";
import { FOOTER_MENU, menuTree, type MenuItem } from "@/lib/cms/menu";
import { toUrl } from "@/lib/cms/paths";
import { homePath, menu, siteFor } from "@/lib/cms/queries";
import { getFlag } from "@/lib/flags/get";
import { releaseVersion } from "@/lib/site/release-version";

const quiet = "text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground";
const iconLink = `${quiet} inline-flex size-8 items-center justify-center rounded-md`;

// One quiet bar on an oat hairline (the brand kit's sketch): the site's claim, which links the home page;
// the CMS's menu "footer" in the page's language (contact, imprint, privacy policy; sub-items follow their
// item); then the plugin's version, the site's links elsewhere as icons (GitHub ones only without the
// template's star button), the developer aids (flag `dev`), the template's link (flag `template-link`)
// and, when analytics needs consent, the privacy settings. It wraps on small screens.
export async function SiteFooter() {
  const locale = await getLocale();
  const [t, site, rows, home] = await Promise.all([
    getTranslations("Shell"),
    siteFor(locale),
    menu(locale, FOOTER_MENU),
    homePath(locale),
  ]);
  const items = menuTree(rows, toUrl).flatMap((i) => [i, ...i.children]);
  const links = site.links ?? [];
  const version = releaseVersion();
  return (
    <footer className="mt-(--space-section) border-t text-sm">
      <div className="page-width flex flex-wrap items-center gap-x-8 gap-y-4 py-6">
        <NextLink
          href={toUrl(home)}
          className="transition-colors duration-(--duration-fast) hover:text-signal"
        >
          {t("claim")}
        </NextLink>
        {items.length > 0 && (
          <nav aria-label={t("footerNav")}>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {items.map((i) => (
                <li key={i.href + i.label}>
                  <FooterLink item={i} external={t("externalLink")} />
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {version && <span className="pe-2 text-muted-foreground tabular-nums">{version}</span>}
          {/* flags read the request in server mode: they render inside Suspense */}
          <Suspense>
            <Flagged links={links} statusLabel={t("status")} />
          </Suspense>
          {consentManaged && <PrivacySettings />}
        </div>
      </div>
    </footer>
  );
}

async function Flagged({ links, statusLabel }: { links: string[]; statusLabel: string }) {
  const [showDev, showTemplate] = await Promise.all([getFlag(dev), getFlag(templateLink)]);
  // the template's star button already carries the GitHub mark: a GitHub link beside it would repeat it
  const shown = showTemplate ? links.filter((href) => !isGitHub(href)) : links;
  return (
    <>
      {shown.length > 0 && (
        <ul className="flex items-center gap-1">
          {shown.map((href) => (
            <li key={href}>
              <a href={href} aria-label={hostOf(href)} title={hostOf(href)} className={iconLink}>
                {isGitHub(href) ? (
                  <GitHubIcon className="size-4" />
                ) : (
                  <GlobeIcon aria-hidden="true" className="size-4" />
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
      {/* /status/ is outside the language tree (its own root layout: a full page load) */}
      {showDev && (
        <NextLink href="/status/" aria-label={statusLabel} title={statusLabel} className={iconLink}>
          <MonitorActivityIcon aria-hidden="true" className="size-4" />
        </NextLink>
      )}
      {showTemplate && <StarButton />}
    </>
  );
}

function FooterLink({ item, external }: { item: MenuItem; external: string }) {
  if (item.external)
    return (
      <a href={item.href} {...newTab} className={quiet}>
        <MenuLabel item={item} external={external} />
      </a>
    );
  return (
    <NextLink href={item.href} hrefLang={item.hrefLang} className={quiet}>
      {item.label}
    </NextLink>
  );
}

/** `https://www.github.com/org/repo` → `github.com`: the link's name. */
function hostOf(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function isGitHub(href: string) {
  return /(^|\.)github\.com$/.test(hostOf(href));
}
