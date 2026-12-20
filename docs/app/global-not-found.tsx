import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { localePath } from "@/lib/i18n/paths";
import { withBase } from "@/lib/site/base-path";
import { routing } from "@/i18n/routing";
import { JsScript } from "@/components/js-script";
import { ThemeProvider } from "@/components/theme-provider";
import { textDirection } from "@/lib/i18n/direction";
import "./globals.css";

// Addresses outside every root layout (e.g. /foo/ or /xx/): a whole document of its own, in the default
// language. A static export writes it to out/404.html.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("NotFound");
  return { title: t("title"), robots: { index: false } };
}

export default async function GlobalNotFound() {
  const locale = await getLocale();
  const t = await getTranslations("NotFound");
  return (
    <html lang={locale} dir={textDirection(locale)} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <JsScript />
      </head>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <main className="page-grid flex-1 content-start gap-y-6 py-(--space-section)">
            <h1 className="text-display font-semibold lg:col-span-8">{t("title")}</h1>
            <p className="text-lg text-muted-foreground lg:col-span-6">{t("text")}</p>
            <p className="lg:col-span-6 lg:col-start-1">
              <a href={withBase(localePath(routing.defaultLocale))} className="font-medium underline hover:text-signal">
                {t("home")}
              </a>
            </p>
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
