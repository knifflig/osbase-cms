import type en from "./messages/en.json";
import type { routing } from "./i18n/routing";

// Typed message keys and ICU arguments for next-intl (getTranslations, useTranslations). English is
// the complete catalog; other catalogs may leave keys out and fall back to it (i18n/request.ts).
declare module "next-intl" {
  interface AppConfig {
    Messages: typeof en;
    Locale: (typeof routing.locales)[number];
  }
}
