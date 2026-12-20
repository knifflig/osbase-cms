import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { clientMessages } from "@/lib/i18n/client-messages";
import { JsScript } from "@/components/js-script";
import { ThemeProvider } from "@/components/theme-provider";
import { textDirection } from "@/lib/i18n/direction";
import "../globals.css";

// Root layout for the pages outside the language tree: `/` (redirects to the default language) and
// /status (a developer page). Pages in app/[locale] have their own root layout with the site shell;
// moving between the two is a full page load.
export default async function UnlocalizedLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={textDirection(locale)} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <JsScript />
      </head>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider messages={await clientMessages()}>
          <ThemeProvider>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
