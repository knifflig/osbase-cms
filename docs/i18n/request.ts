import { getRequestConfig } from "next-intl/server";
import en from "../messages/en.json";
import { renderLocale } from "../lib/i18n/locale";

type Messages = Record<string, unknown>;

// UI strings for the catalogs this template ships. A site language without a catalog uses English.
const catalogs: Record<string, () => Promise<Messages>> = {
  en: async () => en,
  de: async () => (await import("../messages/de.json")).default,
};

function merge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const prev = out[key];
    out[key] =
      prev && typeof prev === "object" && value && typeof value === "object"
        ? merge(prev as Messages, value as Messages)
        : value;
  }
  return out;
}

export async function loadMessages(locale: string): Promise<Messages> {
  const language = new Intl.Locale(locale).language;
  const load = catalogs[locale] ?? catalogs[language];
  return load ? merge(en, await load()) : en;
}

// The language comes from the [locale] root param (next/root-params), never from the request, so pages
// stay static in both site modes. Outside app/[locale] (the (root) group: `/`, `/status`) and for an
// unknown first segment the default language applies; pages answer the latter with a 404
// (requireLocale in lib/i18n/locale.ts). Route handlers pass a locale explicitly.
export default getRequestConfig(async ({ locale: requested }) => {
  const locale = requested ?? (await renderLocale());
  return {
    locale,
    messages: await loadMessages(locale),
    // fixed, so output never depends on the machine that builds or serves the site
    timeZone: process.env.SITE_TIME_ZONE || "UTC",
  };
});
