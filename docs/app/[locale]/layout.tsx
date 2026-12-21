import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { Banner } from "@/components/banner";
import { ConsentTexts } from "@/components/consent";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SkipLink } from "@/components/skip-link";
import { JsScript } from "@/components/js-script";
import { ThemeProvider } from "@/components/theme-provider";
import { DirectionProvider } from "@/components/ui/direction";
import { routing } from "@/i18n/routing";
import { mediaUrl } from "@/lib/cms/media-url";
import { mediaFor, siteFor } from "@/lib/cms/queries";
import { faviconHref } from "@/lib/site/favicon";
import { siteUrl } from "@/lib/i18n/alternates";
import { withBase } from "@/lib/site/base-path";
import { clientMessages } from "@/lib/i18n/client-messages";
import { textDirection } from "@/lib/i18n/direction";
import "../globals.css";

// Every language is prerendered, in both site modes. An unknown language is a 404: every page calls
// requireLocale() (dynamicParams is not allowed under Cache Components).
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// the site's title, description and favicon per language come from the CMS (cms_site); without a
// favicon there, public/favicon.ico
export async function generateMetadata(): Promise<Metadata> {
  const site = await siteFor(await getLocale());
  const name = site.title ?? "";
  const icon = await faviconHref(site.favicon, async (key) => {
    const [row] = await mediaFor([key]);
    return row ? mediaUrl(row) : null;
  });
  return {
    metadataBase: siteUrl(),
    title: { default: name, template: `%s · ${name}` },
    description: site.description ?? undefined,
    // relative URLs are joined onto metadataBase, which has the base path; without it, add it here
    icons: { icon: icon ?? (siteUrl() ? "/favicon.ico" : withBase("/favicon.ico")) },
  };
}

// The site shell: skip link, banner (flag), header, the page in <main>, footer. The look is DESIGN.md's;
// restyle through the tokens in app/globals.css first.
export default async function LocaleLayout({ children, languages }: LayoutProps<"/[locale]">) {
  // an unknown language renders in the default one; its page answers 404 (lib/i18n/locale.ts)
  const locale = await getLocale();
  const dir = textDirection(locale);
  return (
    // next-themes sets data-theme before hydration, hence suppressHydrationWarning
    <html lang={locale} dir={dir} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <JsScript />
      </head>
      <body className="flex min-h-full flex-col">
        {/* gives client components (next-intl's Link, error boundaries) the locale and only the
            "Error" messages; other client components get their strings as props */}
        <NextIntlClientProvider messages={await clientMessages()}>
          <ThemeProvider>
            <DirectionProvider direction={dir}>
              <SkipLink />
              {/* flags read the request in server mode: they render inside Suspense */}
              <Suspense>
                <Banner />
              </Suspense>
              <SiteHeader languages={languages} />
              {/* full width: each template places itself on the page grid (page-grid, app/globals.css) */}
              <main id="content" tabIndex={-1} className="flex-1 outline-none">
                {children}
              </main>
              <SiteFooter />
              <ConsentTexts />
            </DirectionProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
