import { hasLocale } from "next-intl";
import * as rootParams from "next/root-params";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";

// The [locale] segment of the current route. An address whose first segment is not a site language
// (/no-such-page/) also lands in app/[locale]; the root layout cannot answer it with notFound() (that
// leaves the document without <html lang>), so every page calls this first and the 404 renders inside
// the layout, in the default language.
export async function requireLocale(): Promise<string> {
  const locale = await rootParams.locale();
  if (locale === undefined || !hasLocale(routing.locales, locale)) notFound();
  return locale;
}

/** The language for rendering: the route's, or the default one outside app/[locale] or for a 404. */
export async function renderLocale(): Promise<string> {
  const locale = await rootParams.locale();
  return locale !== undefined && hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
}
